using System.Data;
using System.Net.Mail;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Application.Features.Communications.Commands;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Entities.Notifications;
using NovaResidence.Domain.Enums;
using NovaResidence.Infrastructure.Persistence;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public sealed class CommunicationDispatcher : ICommunicationDispatcher
{
    private readonly ApplicationDbContext _context;
    private readonly IMetaCloudWhatsAppSender _sender;
    private readonly ISecretProtector _protector;
    private readonly IPushNotificationSender _push;
    private readonly IEmailService _email;
    private readonly IConfiguration _configuration;
    private readonly ChannelCircuitBreaker _circuit;
    private readonly ILogger<CommunicationDispatcher> _logger;

    public CommunicationDispatcher(
        ApplicationDbContext context,
        IMetaCloudWhatsAppSender sender,
        ISecretProtector protector,
        IPushNotificationSender push,
        IEmailService email,
        IConfiguration configuration,
        ChannelCircuitBreaker circuit,
        ILogger<CommunicationDispatcher> logger)
    {
        _context = context;
        _sender = sender;
        _protector = protector;
        _push = push;
        _email = email;
        _configuration = configuration;
        _circuit = circuit;
        _logger = logger;
    }

    public async Task<int> DispatchBatchAsync(bool includeDeferred = false, CancellationToken cancellationToken = default)
    {
        var ids = await LockBatchAsync(includeDeferred, cancellationToken);
        var processed = 0;
        foreach (var id in ids)
        {
            if (await DispatchOneAsync(id, cancellationToken))
                processed++;
        }
        return processed;
    }

    private async Task<List<Guid>> LockBatchAsync(bool includeDeferred, CancellationToken cancellationToken)
    {
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
            List<Guid> ids;
            if (_context.Database.ProviderName?.Contains("Npgsql", StringComparison.OrdinalIgnoreCase) == true)
            {
                ids = await LockPostgresAsync(includeDeferred, cancellationToken);
            }
            else
            {
                var now = DateTime.UtcNow;
                ids = await _context.CommunicationOutbox
                    .Where(row => (includeDeferred || row.ScheduledAt <= now)
                        && (row.Status == OutboxStatuses.Pending
                            || (row.Status == OutboxStatuses.Processing && row.LockedUntil != null && row.LockedUntil <= now)))
                    .OrderBy(row => row.ScheduledAt)
                    .Take(20)
                    .Select(row => row.Id)
                    .ToListAsync(cancellationToken);
                var rows = await _context.CommunicationOutbox
                    .Where(row => ids.Contains(row.Id))
                    .ToListAsync(cancellationToken);
                foreach (var row in rows)
                    row.Release(now);
                await _context.SaveChangesAsync(cancellationToken);
                ids = rows.Select(row => row.Id).ToList();
            }

            await transaction.CommitAsync(cancellationToken);
            _context.ChangeTracker.Clear();
            return ids;
        });
    }

    private async Task<List<Guid>> LockPostgresAsync(bool includeDeferred, CancellationToken cancellationToken)
    {
        var connection = _context.Database.GetDbConnection();
        if (connection.State != ConnectionState.Open)
            await connection.OpenAsync(cancellationToken);
        await using var command = connection.CreateCommand();
        command.Transaction = _context.Database.CurrentTransaction!.GetDbTransaction();
        command.CommandText = includeDeferred
            ? """
            WITH picked AS (
                SELECT "Id"
                FROM ops."CommunicationOutbox"
                WHERE "Status" = 'Pending'
                  OR ("Status" = 'Processing' AND "LockedUntil" IS NOT NULL AND "LockedUntil" <= now())
                ORDER BY "ScheduledAt"
                LIMIT 20
                FOR UPDATE SKIP LOCKED
            )
            UPDATE ops."CommunicationOutbox" AS outgoing
            SET "Status" = 'Processing',
                "LockedUntil" = now() + interval '2 minutes'
            FROM picked
            WHERE outgoing."Id" = picked."Id"
            RETURNING outgoing."Id";
            """
            : """
            WITH picked AS (
                SELECT "Id"
                FROM ops."CommunicationOutbox"
                WHERE "ScheduledAt" <= now()
                  AND ("Status" = 'Pending'
                    OR ("Status" = 'Processing' AND "LockedUntil" IS NOT NULL AND "LockedUntil" <= now()))
                ORDER BY "ScheduledAt"
                LIMIT 20
                FOR UPDATE SKIP LOCKED
            )
            UPDATE ops."CommunicationOutbox" AS outgoing
            SET "Status" = 'Processing',
                "LockedUntil" = now() + interval '2 minutes'
            FROM picked
            WHERE outgoing."Id" = picked."Id"
            RETURNING outgoing."Id";
            """;
        var ids = new List<Guid>();
        await using var reader = await command.ExecuteReaderAsync(cancellationToken);
        while (await reader.ReadAsync(cancellationToken))
            ids.Add(reader.GetGuid(0));
        return ids;
    }

    private async Task<bool> DispatchOneAsync(Guid id, CancellationToken cancellationToken)
    {
        var row = await _context.CommunicationOutbox.FirstOrDefaultAsync(item => item.Id == id, cancellationToken);
        if (row == null || row.Status is OutboxStatuses.Sent or OutboxStatuses.Dead or OutboxStatuses.Rerouted)
            return false;

        if (_circuit.IsOpen(row.Channel))
        {
            row.Release(DateTime.UtcNow.AddSeconds(30));
            await _context.SaveChangesAsync(cancellationToken);
            return false;
        }

        try
        {
            var providerId = await DeliverAsync(row, cancellationToken);
            row.MarkSent(providerId);
            _circuit.RecordSuccess(row.Channel);
            await _context.SaveChangesAsync(cancellationToken);
            _logger.LogInformation(
                "Outbox {OutboxId} enviado por {Channel} con plantilla {Template}",
                row.Id,
                row.Channel,
                row.TemplateName);
            return true;
        }
        catch (Exception ex) when (ex is WhatsappDeliveryException or HttpRequestException or InvalidOperationException or TimeoutException)
        {
            _circuit.RecordFailure(row.Channel);
            _logger.LogWarning("Outbox {OutboxId} no se pudo enviar por {Channel}", row.Id, row.Channel);
            await FailAsync(row, cancellationToken);
            return false;
        }
    }

    private async Task<string> DeliverAsync(CommunicationOutbox row, CancellationToken cancellationToken)
    {
        var payload = WhatsappPayload.Read(row.PayloadJson);
        if (row.Channel == OutboxChannels.Push)
        {
            if (row.UserId != null && !string.IsNullOrWhiteSpace(payload.Title))
            {
                await _push.SendAsync(
                    [row.UserId.Value],
                    payload.Title,
                    payload.Message ?? payload.Title,
                    payload.ActionUrl,
                    cancellationToken);
            }
            return "push-" + row.Id.ToString("N");
        }

        if (row.Channel == OutboxChannels.Email)
        {
            if (string.IsNullOrWhiteSpace(payload.Email) || !MailAddress.TryCreate(payload.Email, out _))
                throw new InvalidOperationException("El correo de respaldo no es válido.");
            await _email.SendEmailAsync(payload.Email, payload.Title ?? "Aviso DomusCond", payload.Message ?? string.Empty, cancellationToken);
            return "email-" + row.Id.ToString("N");
        }

        var (phoneNumberId, token) = await ResolveLineAsync(row, cancellationToken);
        return await _sender.SendAsync(new WhatsappSendRequest(
            row.Id,
            row.LineKind,
            phoneNumberId,
            token,
            row.TemplateName ?? string.Empty,
            payload.ToE164,
            payload.Parameters), cancellationToken);
    }

    private async Task<(string PhoneNumberId, string Token)> ResolveLineAsync(
        CommunicationOutbox row,
        CancellationToken cancellationToken)
    {
        if (row.LineKind == WhatsappLineKinds.Platform)
        {
            return (
                _configuration["WhatsApp:Platform:PhoneNumberId"] ?? string.Empty,
                _configuration["WhatsApp:Platform:AccessToken"] ?? string.Empty);
        }

        var session = await _context.WhatsappSessions
            .FirstOrDefaultAsync(item => item.CondominiumId == row.CondominiumId && item.Status == WhatsappSessionStatuses.Connected, cancellationToken);
        if (session == null || session.Provider != WhatsappProviders.MetaCloud)
            throw new WhatsappDeliveryException();
        if (!_protector.TryUnprotect(session.EncryptedAccessToken, out var token))
            throw new WhatsappDeliveryException();
        return (session.PhoneNumberId, token);
    }

    private async Task FailAsync(CommunicationOutbox row, CancellationToken cancellationToken)
    {
        if (row.RetryCount >= 2)
        {
            row.MarkDead();
            if (row.Channel == OutboxChannels.Whatsapp && row.ParentOutboxId == null)
                AddFallback(row);
        }
        else
        {
            var delay = row.RetryCount == 0 ? 2 : 4;
            row.ScheduleRetry(DateTime.UtcNow.AddSeconds(delay));
        }

        await _context.SaveChangesAsync(cancellationToken);
    }

    private void AddFallback(CommunicationOutbox row)
    {
        var payload = WhatsappPayload.Read(row.PayloadJson);
        var child = WhatsappPayload.Write(payload);
        _context.CommunicationOutbox.Add(CommunicationOutbox.Queue(
            row.CondominiumId, row.UserId, OutboxChannels.Push, null, child, DateTime.UtcNow, row.LineKind, null, row.Id));
        if (!string.IsNullOrWhiteSpace(payload.Email))
        {
            _context.CommunicationOutbox.Add(CommunicationOutbox.Queue(
                row.CondominiumId, row.UserId, OutboxChannels.Email, null, child, DateTime.UtcNow, row.LineKind, null, row.Id));
        }
        if (row.UserId != null && !string.IsNullOrWhiteSpace(payload.Title))
        {
            _context.Notifications.Add(Notification.Create(
                row.CondominiumId,
                row.UserId.Value,
                NotificationType.General,
                payload.Title,
                payload.Message ?? payload.Title,
                actionUrl: payload.ActionUrl));
        }
    }
}

public sealed class WhatsappReceiptService : IWhatsappReceiptService
{
    private readonly ApplicationDbContext _context;

    public WhatsappReceiptService(ApplicationDbContext context)
    {
        _context = context;
    }

    public async Task ApplyStatusAsync(string providerMessageId, string status, CancellationToken cancellationToken = default)
    {
        if (string.IsNullOrWhiteSpace(providerMessageId) || providerMessageId.Length > 128)
            return;
        if (status is not ("sent" or "delivered" or "read" or "failed"))
            return;

        var row = await _context.CommunicationOutbox
            .FirstOrDefaultAsync(item => item.ProviderMessageId == providerMessageId, cancellationToken);
        if (row == null)
            return;

        if (status == "failed")
        {
            if (row.ProviderStatus is "delivered" or "read" || row.Status == OutboxStatuses.Dead)
                return;
            row.ScheduleRetry(DateTime.UtcNow.AddSeconds(2));
        }
        else
        {
            row.RecordProviderStatus(status);
        }

        await _context.SaveChangesAsync(cancellationToken);
    }
}
