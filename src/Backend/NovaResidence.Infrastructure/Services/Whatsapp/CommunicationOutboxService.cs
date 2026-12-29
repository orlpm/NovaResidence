using System.Data;
using System.Globalization;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Storage;
using Microsoft.Extensions.Configuration;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Application.Features.Communications.Commands;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Entities.Notifications;
using NovaResidence.Domain.Enums;
using NovaResidence.Infrastructure.Persistence;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public class CommunicationOutboxService : ICommunicationOutboxService
{
    private readonly ApplicationDbContext _context;
    private readonly IConfiguration _configuration;

    public CommunicationOutboxService(ApplicationDbContext context, IConfiguration configuration)
    {
        _context = context;
        _configuration = configuration;
    }

    public Task<OutboxEnqueueResult> EnqueueCondoNoticeAsync(
        Guid condominiumId,
        Guid chargeId,
        string templateName,
        CancellationToken cancellationToken = default)
        => EnqueueCondoNoticeAsync(condominiumId, chargeId, templateName, true, cancellationToken);

    public Task<OutboxEnqueueResult> EnqueueCondoNoticeAsync(
        Guid condominiumId,
        Guid chargeId,
        string templateName,
        bool allowFallback,
        CancellationToken cancellationToken = default)
    {
        if (!WhatsappTemplates.IsCondoTemplate(templateName))
            return Task.FromResult(new OutboxEnqueueResult(null, "refused", "plantilla_no_permitida"));

        return InTransactionAsync(() => EnqueueCondoAsync(condominiumId, chargeId, templateName, allowFallback, cancellationToken), cancellationToken);
    }

    public Task<OutboxEnqueueResult> EnqueuePlatformNoticeAsync(
        Guid condominiumId,
        string noticeCode,
        CancellationToken cancellationToken = default)
        => EnqueuePlatformNoticeAsync(condominiumId, noticeCode, true, cancellationToken);

    public Task<OutboxEnqueueResult> EnqueuePlatformNoticeAsync(
        Guid condominiumId,
        string noticeCode,
        bool allowFallback,
        CancellationToken cancellationToken = default)
    {
        if (!WhatsappNoticeCodes.TryPhrase(noticeCode, out _))
            return Task.FromResult(new OutboxEnqueueResult(null, "refused", "aviso_no_permitido"));

        return InTransactionAsync(() => EnqueuePlatformAsync(condominiumId, noticeCode, allowFallback, cancellationToken), cancellationToken);
    }

    private async Task<OutboxEnqueueResult> EnqueueCondoAsync(
        Guid condominiumId,
        Guid chargeId,
        string templateName,
        bool allowFallback,
        CancellationToken cancellationToken)
    {
        var charge = await _context.Charges
            .Include(item => item.Unit)
            .FirstOrDefaultAsync(item => item.Id == chargeId && item.CondominiumId == condominiumId, cancellationToken);
        if (charge == null)
            return new OutboxEnqueueResult(null, "refused", "cargo_no_encontrado");

        var balance = charge.Amount - charge.PaidAmount;
        var overdue = balance > 0
            && charge.Status is not (ChargeStatus.Paid or ChargeStatus.Cancelled or ChargeStatus.Forgiven)
            && (charge.Status == ChargeStatus.Overdue || charge.DueDate < DateTime.UtcNow);
        if (templateName == WhatsappTemplates.CobranzaVencida && !overdue)
            return new OutboxEnqueueResult(null, "refused", "cargo_no_vencido");
        if (balance <= 0)
            return new OutboxEnqueueResult(null, "refused", "cargo_sin_saldo");

        var resident = charge.ResidentId == null
            ? null
            : await _context.Residents.FirstOrDefaultAsync(item => item.Id == charge.ResidentId, cancellationToken)
                ?? await _context.Residents.FirstOrDefaultAsync(item => item.UserId == charge.ResidentId && item.UnitId == charge.UnitId, cancellationToken);
        if (resident?.UserId == null || !PhoneNumbers.TryNormalizeE164(resident.PhoneNumber, out var phone))
            return await MissAsync(allowFallback, condominiumId, resident?.UserId, templateName, resident?.Email, "telefono_invalido", null, WhatsappLineKinds.Condo, cancellationToken);

        var consent = await ActiveConsentAsync(condominiumId, resident.UserId.Value, WhatsappConsentScopes.Resident, cancellationToken);
        var session = await _context.WhatsappSessions
            .FirstOrDefaultAsync(item => item.CondominiumId == condominiumId && item.Status == WhatsappSessionStatuses.Connected && item.Provider == WhatsappProviders.MetaCloud, cancellationToken);
        var dedupKey = templateName + ":" + charge.Id;
        var existing = await RecentAsync(condominiumId, dedupKey, cancellationToken);
        if (existing != null)
            return new OutboxEnqueueResult(existing.Id, "deduped", null);

        var copy = FallbackCopy(templateName);
        var payload = new WhatsappPayloadBody
        {
            ToE164 = phone,
            Parameters =
            [
                resident.FirstName,
                charge.Unit.UnitNumber,
                balance.ToString("0.##", CultureInfo.InvariantCulture),
                charge.DueDate.ToString("d MMM", new CultureInfo("es-MX"))
            ],
            Title = copy.Title,
            Message = copy.Message,
            Email = resident.Email,
            ActionUrl = "/resident/payments",
            ChargeId = charge.Id
        };

        if (consent == null || session == null)
        {
            var reason = consent == null ? "sin_consentimiento" : "sin_linea";
            return await MissAsync(allowFallback, condominiumId, resident.UserId, templateName, resident.Email, reason, payload, WhatsappLineKinds.Condo, cancellationToken);
        }

        if (!await TryReserveQuotaAsync(condominiumId, cancellationToken))
            return await MissAsync(allowFallback, condominiumId, resident.UserId, templateName, resident.Email, "sin_cuota", payload, WhatsappLineKinds.Condo, cancellationToken);

        var row = CommunicationOutbox.Queue(
            condominiumId,
            resident.UserId,
            OutboxChannels.Whatsapp,
            templateName,
            WhatsappPayload.Write(payload),
            WhatsappQuietHours.NextSendUtc(DateTime.UtcNow),
            WhatsappLineKinds.Condo,
            dedupKey);
        _context.CommunicationOutbox.Add(row);
        await _context.SaveChangesAsync(cancellationToken);
        return new OutboxEnqueueResult(row.Id, "queued", null);
    }

    private async Task<OutboxEnqueueResult> EnqueuePlatformAsync(
        Guid condominiumId,
        string noticeCode,
        bool allowFallback,
        CancellationToken cancellationToken)
    {
        WhatsappNoticeCodes.TryPhrase(noticeCode, out var phrase);
        var condo = await _context.Condominiums.FirstOrDefaultAsync(item => item.Id == condominiumId, cancellationToken);
        if (condo == null)
            return new OutboxEnqueueResult(null, "refused", "condominio_no_encontrado");

        var admins = await _context.Users
            .Where(user => user.CondominiumRoles.Any(role =>
                role.CondominiumId == condominiumId && role.Role == UserRole.CondominiumAdmin))
            .Select(user => new AdminRow(user.Id, user.FirstName, user.Email, user.PhoneNumber))
            .ToListAsync(cancellationToken);
        if (admins.Count == 0)
            return new OutboxEnqueueResult(null, "refused", "sin_administrador");

        Guid? firstQueued = null;
        Guid? firstOther = null;
        string? firstReason = null;
        var deduped = false;
        foreach (var admin in admins)
        {
            if (!PhoneNumbers.TryNormalizeE164(admin.PhoneNumber, out var phone))
            {
                var missing = await MissAsync(allowFallback, condominiumId, admin.Id, WhatsappTemplates.AvisoPlataforma, admin.Email, "telefono_invalido", null, WhatsappLineKinds.Platform, cancellationToken);
                firstOther ??= missing.OutboxId;
                firstReason ??= missing.Reason;
                continue;
            }

            var consent = await ActiveConsentAsync(condominiumId, admin.Id, WhatsappConsentScopes.Platform, cancellationToken);
            var dedupKey = "platform:" + noticeCode + ":" + admin.Id;
            var existing = await RecentAsync(condominiumId, dedupKey, cancellationToken);
            if (existing != null)
            {
                deduped = true;
                continue;
            }

            var payload = new WhatsappPayloadBody
            {
                ToE164 = phone,
                Parameters = [admin.FirstName, condo.Name, phrase],
                Title = "Aviso de DomusCond",
                Message = phrase,
                Email = admin.Email,
                ActionUrl = "/admin"
            };
            var platformReady = !string.IsNullOrWhiteSpace(_configuration["WhatsApp:Platform:PhoneNumberId"]);
            if (consent == null || !platformReady)
            {
                var reason = consent == null ? "sin_consentimiento" : "sin_linea";
                var missed = await MissAsync(allowFallback, condominiumId, admin.Id, WhatsappTemplates.AvisoPlataforma, admin.Email, reason, payload, WhatsappLineKinds.Platform, cancellationToken);
                firstOther ??= missed.OutboxId;
                firstReason ??= reason;
                continue;
            }

            if (await PlatformCountAsync(condominiumId, admin.Id, cancellationToken) >= MonthlyLimit())
            {
                var missed = await MissAsync(allowFallback, condominiumId, admin.Id, WhatsappTemplates.AvisoPlataforma, admin.Email, "sin_cuota", payload, WhatsappLineKinds.Platform, cancellationToken);
                firstOther ??= missed.OutboxId;
                firstReason ??= "sin_cuota";
                continue;
            }

            var row = CommunicationOutbox.Queue(
                condominiumId,
                admin.Id,
                OutboxChannels.Whatsapp,
                WhatsappTemplates.AvisoPlataforma,
                WhatsappPayload.Write(payload),
                WhatsappQuietHours.NextSendUtc(DateTime.UtcNow),
                WhatsappLineKinds.Platform,
                dedupKey);
            _context.CommunicationOutbox.Add(row);
            await _context.SaveChangesAsync(cancellationToken);
            firstQueued ??= row.Id;
        }

        if (firstQueued != null)
            return new OutboxEnqueueResult(firstQueued, "queued", null);
        if (deduped && firstOther == null)
            return new OutboxEnqueueResult(null, "deduped", null);
        if (!allowFallback && firstOther == null)
            return new OutboxEnqueueResult(null, "skipped", firstReason);
        return new OutboxEnqueueResult(firstOther, firstOther == null ? "refused" : "rerouted", firstReason);
    }

    private Task<OutboxEnqueueResult> MissAsync(
        bool allowFallback,
        Guid condominiumId,
        Guid? userId,
        string templateName,
        string? email,
        string reason,
        WhatsappPayloadBody? payload,
        string lineKind,
        CancellationToken cancellationToken)
    {
        if (!allowFallback)
            return Task.FromResult(new OutboxEnqueueResult(null, "skipped", reason));
        return RerouteAsync(condominiumId, userId, templateName, email, reason, payload, lineKind, cancellationToken);
    }

    private async Task<OutboxEnqueueResult> RerouteAsync(
        Guid condominiumId,
        Guid? userId,
        string templateName,
        string? email,
        string reason,
        WhatsappPayloadBody? payload,
        string lineKind,
        CancellationToken cancellationToken)
    {
        var copy = payload ?? new WhatsappPayloadBody
        {
            Title = FallbackCopy(templateName).Title,
            Message = FallbackCopy(templateName).Message,
            Email = email,
            ActionUrl = lineKind == WhatsappLineKinds.Platform ? "/admin" : "/resident/payments"
        };
        var parent = CommunicationOutbox.Queue(
            condominiumId,
            userId,
            OutboxChannels.Whatsapp,
            templateName,
            WhatsappPayload.Write(copy),
            DateTime.UtcNow,
            lineKind,
            null,
            status: OutboxStatuses.Rerouted);
        _context.CommunicationOutbox.Add(parent);
        AddChildren(parent, copy, userId);
        if (userId != null && !string.IsNullOrWhiteSpace(copy.Title) && !string.IsNullOrWhiteSpace(copy.Message))
        {
            _context.Notifications.Add(Notification.Create(
                condominiumId,
                userId.Value,
                NotificationType.General,
                copy.Title,
                copy.Message,
                actionUrl: copy.ActionUrl));
        }
        await _context.SaveChangesAsync(cancellationToken);
        return new OutboxEnqueueResult(parent.Id, "rerouted", reason);
    }

    private void AddChildren(CommunicationOutbox parent, WhatsappPayloadBody payload, Guid? userId)
    {
        var childPayload = WhatsappPayload.Write(payload);
        _context.CommunicationOutbox.Add(CommunicationOutbox.Queue(
            parent.CondominiumId,
            userId,
            OutboxChannels.Push,
            null,
            childPayload,
            DateTime.UtcNow,
            parent.LineKind,
            null,
            parent.Id));
        if (!string.IsNullOrWhiteSpace(payload.Email))
        {
            _context.CommunicationOutbox.Add(CommunicationOutbox.Queue(
                parent.CondominiumId,
                userId,
                OutboxChannels.Email,
                null,
                childPayload,
                DateTime.UtcNow,
                parent.LineKind,
                null,
                parent.Id));
        }
    }

    private async Task<bool> TryReserveQuotaAsync(Guid condominiumId, CancellationToken cancellationToken)
    {
        var month = WhatsappQuietHours.YearMonth(DateTime.UtcNow);
        var limit = MonthlyLimit();
        if (_context.Database.ProviderName?.Contains("Npgsql", StringComparison.OrdinalIgnoreCase) == true)
        {
            var connection = _context.Database.GetDbConnection();
            if (connection.State != ConnectionState.Open)
                await connection.OpenAsync(cancellationToken);
            await using var command = connection.CreateCommand();
            command.Transaction = _context.Database.CurrentTransaction!.GetDbTransaction();
            command.CommandText = """
                INSERT INTO ops."WhatsappMonthlyQuotas" ("CondominiumId", "YearMonth", "UsedCount", "MaxLimit")
                VALUES (@condo, @month, 1, @limit)
                ON CONFLICT ("CondominiumId", "YearMonth")
                DO UPDATE SET "UsedCount" = ops."WhatsappMonthlyQuotas"."UsedCount" + 1
                WHERE ops."WhatsappMonthlyQuotas"."UsedCount" < ops."WhatsappMonthlyQuotas"."MaxLimit"
                RETURNING "UsedCount";
                """;
            AddParameter(command, "condo", condominiumId);
            AddParameter(command, "month", month);
            AddParameter(command, "limit", limit);
            var reserved = await command.ExecuteScalarAsync(cancellationToken);
            return reserved != null && reserved != DBNull.Value;
        }

        var quota = await _context.WhatsappMonthlyQuotas
            .FirstOrDefaultAsync(item => item.CondominiumId == condominiumId && item.YearMonth == month, cancellationToken);
        if (quota == null)
        {
            _context.WhatsappMonthlyQuotas.Add(WhatsappMonthlyQuota.Open(condominiumId, month, limit));
            return true;
        }
        return quota.TryReserve();
    }

    private async Task<int> PlatformCountAsync(Guid condominiumId, Guid userId, CancellationToken cancellationToken)
    {
        var month = WhatsappQuietHours.YearMonth(DateTime.UtcNow);
        var start = DateTime.ParseExact(month + "-01", "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.AssumeUniversal);
        return await _context.CommunicationOutbox.CountAsync(row =>
            row.CondominiumId == condominiumId
            && row.UserId == userId
            && row.LineKind == WhatsappLineKinds.Platform
            && row.Channel == OutboxChannels.Whatsapp
            && row.Status != OutboxStatuses.Rerouted
            && row.CreatedAt >= start, cancellationToken);
    }

    private async Task<CommunicationOutbox?> RecentAsync(Guid condominiumId, string dedupKey, CancellationToken cancellationToken)
    {
        var since = DateTime.UtcNow.AddDays(-7);
        return await _context.CommunicationOutbox
            .Where(row => row.CondominiumId == condominiumId
                && row.DedupKey == dedupKey
                && row.CreatedAt >= since
                && row.Status != OutboxStatuses.Dead
                && row.Status != OutboxStatuses.Rerouted)
            .OrderByDescending(row => row.CreatedAt)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private async Task<WhatsappConsent?> ActiveConsentAsync(
        Guid condominiumId,
        Guid userId,
        string scope,
        CancellationToken cancellationToken)
    {
        return await _context.WhatsappConsents
            .Where(item => item.CondominiumId == condominiumId
                && item.UserId == userId
                && item.Scope == scope
                && item.RevokedAt == null)
            .OrderByDescending(item => item.AcceptedAt)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private int MonthlyLimit()
    {
        var configured = _configuration.GetValue("WhatsApp:MonthlyLimit", 3);
        return Math.Clamp(configured, 3, 6);
    }

    private async Task<OutboxEnqueueResult> InTransactionAsync(
        Func<Task<OutboxEnqueueResult>> action,
        CancellationToken cancellationToken)
    {
        var strategy = _context.Database.CreateExecutionStrategy();
        return await strategy.ExecuteAsync(async () =>
        {
            await using var transaction = await _context.Database.BeginTransactionAsync(cancellationToken);
            var result = await action();
            await transaction.CommitAsync(cancellationToken);
            CommunicationDispatchSignal.Notify();
            return result;
        });
    }

    private static void AddParameter(IDbCommand command, string name, object value)
    {
        var parameter = command.CreateParameter();
        parameter.ParameterName = name;
        parameter.Value = value;
        command.Parameters.Add(parameter);
    }

    private static (string Title, string Message) FallbackCopy(string templateName) => templateName switch
    {
        WhatsappTemplates.BloqueoAmenidades => ("Amenidades bloqueadas", "Las amenidades están bloqueadas por un adeudo."),
        WhatsappTemplates.CorteServicio => ("Corte de servicio", "Hay un corte de servicio ligado a tu unidad."),
        WhatsappTemplates.AvisoPlataforma => ("Aviso de DomusCond", "Tienes un aviso de la plataforma."),
        _ => ("Aviso de cobranza", "Revisa tu estado de cuenta. El cargo sigue pendiente.")
    };

    private sealed record AdminRow(Guid Id, string FirstName, string Email, string? PhoneNumber);
}
