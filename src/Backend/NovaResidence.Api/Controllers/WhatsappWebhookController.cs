using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using Mediator;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Application.Features.Communications.Commands;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Enums;
using NovaResidence.Infrastructure.Persistence;
using NovaResidence.Infrastructure.Services.Whatsapp;

namespace NovaResidence.Api.Controllers;

[ApiController]
[AllowAnonymous]
[Route("api/webhooks/whatsapp")]
public class WhatsappWebhookController : ControllerBase
{
    private static readonly ConcurrentDictionary<string, RateWindow> Rates = new();
    private static readonly Regex MessageIdPattern = new("^[A-Za-z0-9._:=+/-]{1,128}$", RegexOptions.Compiled);
    private const int MaxBodyBytes = 65_536;

    private readonly ApplicationDbContext _context;
    private readonly IMediator _mediator;
    private readonly IWhatsappReceiptService _receipts;
    private readonly IConfiguration _configuration;
    private readonly ILogger<WhatsappWebhookController> _logger;

    public WhatsappWebhookController(
        ApplicationDbContext context,
        IMediator mediator,
        IWhatsappReceiptService receipts,
        IConfiguration configuration,
        ILogger<WhatsappWebhookController> logger)
    {
        _context = context;
        _mediator = mediator;
        _receipts = receipts;
        _configuration = configuration;
        _logger = logger;
    }

    [HttpGet]
    public IActionResult Verify([FromQuery(Name = "hub.mode")] string? mode, [FromQuery(Name = "hub.verify_token")] string? token, [FromQuery(Name = "hub.challenge")] string? challenge)
    {
        var expected = _configuration["WhatsApp:VerifyToken"] ?? string.Empty;
        if (mode != "subscribe"
            || string.IsNullOrEmpty(expected)
            || !SecretCompare.Equals(expected, token ?? string.Empty)
            || string.IsNullOrEmpty(challenge)
            || !Regex.IsMatch(challenge, "^[A-Za-z0-9]{1,64}$"))
            return Unauthorized();

        return Content(challenge, "text/plain");
    }

    [HttpPost]
    [RequestSizeLimit(MaxBodyBytes)]
    public async Task<IActionResult> Receive(CancellationToken cancellationToken)
    {
        if (!AllowRequest())
            return StatusCode(StatusCodes.Status429TooManyRequests);
        if (Request.ContentLength > MaxBodyBytes)
            return StatusCode(StatusCodes.Status413PayloadTooLarge);

        Request.EnableBuffering();
        using var buffer = new MemoryStream();
        await Request.Body.CopyToAsync(buffer, cancellationToken);
        if (buffer.Length > MaxBodyBytes)
            return StatusCode(StatusCodes.Status413PayloadTooLarge);

        var bytes = buffer.ToArray();
        var secret = _configuration["WhatsApp:AppSecret"] ?? string.Empty;
        var signature = Request.Headers["X-Hub-Signature-256"].ToString();
        if (!SignatureMatches(secret, bytes, signature))
            return Unauthorized();

        JsonDocument document;
        try
        {
            document = JsonDocument.Parse(bytes);
        }
        catch (JsonException)
        {
            return Ok();
        }

        using (document)
        {
            if (!document.RootElement.TryGetProperty("object", out var owner)
                || owner.GetString() != "whatsapp_business_account"
                || !document.RootElement.TryGetProperty("entry", out var entries))
                return Ok();

            foreach (var entry in entries.EnumerateArray().Take(5))
            {
                if (!entry.TryGetProperty("changes", out var changes))
                    continue;
                foreach (var change in changes.EnumerateArray().Take(5))
                {
                    if (!change.TryGetProperty("value", out var value))
                        continue;
                    var phoneNumberId = value.TryGetProperty("metadata", out var metadata)
                        && metadata.TryGetProperty("phone_number_id", out var idNode)
                        ? idNode.GetString()
                        : null;
                    if (value.TryGetProperty("statuses", out var statuses))
                        await ApplyStatusesAsync(statuses, cancellationToken);
                    if (value.TryGetProperty("messages", out var messages))
                        await ApplyMessagesAsync(phoneNumberId, messages, cancellationToken);
                }
            }
        }

        return Ok();
    }

    private async Task ApplyStatusesAsync(JsonElement statuses, CancellationToken cancellationToken)
    {
        foreach (var status in statuses.EnumerateArray().Take(20))
        {
            var id = status.TryGetProperty("id", out var idNode) ? idNode.GetString() : null;
            var name = status.TryGetProperty("status", out var nameNode) ? nameNode.GetString() : null;
            if (string.IsNullOrWhiteSpace(id) || string.IsNullOrWhiteSpace(name))
                continue;
            await _receipts.ApplyStatusAsync(id, name, cancellationToken);
        }
    }

    private async Task ApplyMessagesAsync(string? phoneNumberId, JsonElement messages, CancellationToken cancellationToken)
    {
        var condoId = await ResolveCondominiumAsync(phoneNumberId, cancellationToken);
        if (condoId == null)
        {
            _logger.LogInformation("Webhook de WhatsApp con una línea desconocida");
            return;
        }

        foreach (var message in messages.EnumerateArray().Take(20))
        {
            var externalId = message.TryGetProperty("id", out var idNode) ? idNode.GetString() : null;
            var from = message.TryGetProperty("from", out var fromNode) ? fromNode.GetString() : null;
            if (string.IsNullOrWhiteSpace(externalId) || !MessageIdPattern.IsMatch(externalId))
                continue;
            if (!PhoneNumbers.TryNormalizeE164(from, out var fromE164))
                continue;
            var body = ReadBody(message);
            if (body.Length == 0)
                continue;

            var routedCondo = await RouteCondoAsync(condoId.Value, fromE164, cancellationToken);
            if (routedCondo == Guid.Empty)
                continue;
            var resident = await MatchResidentAsync(routedCondo, fromE164, cancellationToken);
            var incoming = WhatsappIncomingMessage.Receive(
                externalId,
                fromE164,
                routedCondo,
                resident?.Id,
                resident?.UserId,
                body);
            _context.WhatsappIncomingMessages.Add(incoming);
            try
            {
                await _context.SaveChangesAsync(cancellationToken);
            }
            catch (DbUpdateException ex) when (IsUniqueViolation(ex))
            {
                _context.Entry(incoming).State = EntityState.Detached;
                continue;
            }

            try
            {
                await _mediator.Send(new ProcessIncomingWhatsappMessageCommand(incoming.Id), cancellationToken);
            }
            catch (Exception)
            {
                _logger.LogWarning("No se procesó el mensaje entrante {IncomingId}", incoming.Id);
            }
        }
    }

    private async Task<Guid?> ResolveCondominiumAsync(string? phoneNumberId, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(phoneNumberId))
            return null;
        var platformId = _configuration["WhatsApp:Platform:PhoneNumberId"];
        if (!string.IsNullOrWhiteSpace(platformId) && platformId == phoneNumberId)
            return Guid.Empty;
        var session = await _context.WhatsappSessions.AsNoTracking()
            .FirstOrDefaultAsync(item => item.PhoneNumberId == phoneNumberId && item.Status == WhatsappSessionStatuses.Connected, cancellationToken);
        return session?.CondominiumId;
    }

    private async Task<Guid> RouteCondoAsync(Guid resolved, string fromE164, CancellationToken cancellationToken)
    {
        if (resolved != Guid.Empty)
            return resolved;

        var last10 = fromE164.Length >= 10 ? fromE164[^10..] : fromE164;
        var users = await _context.Users.AsNoTracking()
            .Where(user => user.PhoneNumber != null && user.PhoneNumber.EndsWith(last10))
            .Select(user => new { user.Id, user.PhoneNumber })
            .ToListAsync(cancellationToken);
        var matches = new List<Guid>();
        foreach (var user in users)
        {
            if (!PhoneNumbers.TryNormalizeE164(user.PhoneNumber, out var phone) || phone != fromE164)
                continue;
            var condos = await _context.Users
                .Where(item => item.Id == user.Id)
                .SelectMany(item => item.CondominiumRoles)
                .Where(role => role.Role == UserRole.CondominiumAdmin)
                .Select(role => role.CondominiumId)
                .ToListAsync(cancellationToken);
            matches.AddRange(condos);
        }

        matches = matches.Distinct().ToList();
        if (matches.Count == 0)
            return Guid.Empty;
        if (matches.Count == 1)
            return matches[0];

        var latest = await _context.CommunicationOutbox.AsNoTracking()
            .Where(row => matches.Contains(row.CondominiumId)
                && row.LineKind == WhatsappLineKinds.Platform
                && row.Status != OutboxStatuses.Dead)
            .OrderByDescending(row => row.CreatedAt)
            .Select(row => row.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        return latest == Guid.Empty ? matches[0] : latest;
    }

    private async Task<Domain.Entities.Condominiums.Resident?> MatchResidentAsync(Guid condominiumId, string fromE164, CancellationToken cancellationToken)
    {
        if (condominiumId == Guid.Empty)
            return null;
        var residents = await (
            from resident in _context.Residents
            join unit in _context.Units on resident.UnitId equals unit.Id
            join building in _context.Buildings on unit.BuildingId equals building.Id
            where resident.IsActive && building.CondominiumId == condominiumId
            select resident).ToListAsync(cancellationToken);
        return residents.FirstOrDefault(resident =>
            PhoneNumbers.TryNormalizeE164(resident.PhoneNumber, out var phone) && phone == fromE164 && resident.UserId != null)
            ?? residents.FirstOrDefault(resident =>
                PhoneNumbers.TryNormalizeE164(resident.PhoneNumber, out var phone) && phone == fromE164);
    }

    private static string ReadBody(JsonElement message)
    {
        string? text = null;
        if (message.TryGetProperty("text", out var textNode) && textNode.TryGetProperty("body", out var bodyNode))
            text = bodyNode.GetString();
        else if (message.TryGetProperty("button", out var buttonNode) && buttonNode.TryGetProperty("text", out var buttonText))
            text = buttonText.GetString();
        text = (text ?? string.Empty).Trim();
        return text.Length <= 1000 ? text : text[..1000];
    }

    private bool AllowRequest()
    {
        var key = HttpContext.Connection.RemoteIpAddress?.ToString() ?? "unknown";
        var now = DateTime.UtcNow;
        var window = Rates.AddOrUpdate(
            key,
            _ => new RateWindow(now, 1),
            (_, current) => current.Started < now.AddMinutes(-1) ? new RateWindow(now, 1) : current with { Count = current.Count + 1 });
        return window.Count <= 60;
    }

    private static bool SignatureMatches(string secret, byte[] body, string signature)
    {
        if (string.IsNullOrWhiteSpace(secret) || string.IsNullOrWhiteSpace(signature))
            return false;
        var hash = HMACSHA256.HashData(Encoding.UTF8.GetBytes(secret), body);
        var expected = "sha256=" + Convert.ToHexString(hash).ToLowerInvariant();
        return SecretCompare.Equals(expected, signature.Trim());
    }

    private static bool IsUniqueViolation(DbUpdateException exception)
    {
        var message = exception.InnerException?.Message ?? string.Empty;
        return message.Contains("23505", StringComparison.Ordinal)
            || message.Contains("UNIQUE", StringComparison.OrdinalIgnoreCase);
    }

    private sealed record RateWindow(DateTime Started, int Count);
}
