using System.Security.Claims;
using System.Text.RegularExpressions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NovaResidence.Api.Security;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Enums;
using NovaResidence.Infrastructure.Persistence;
using NovaResidence.Infrastructure.Services.Whatsapp;

namespace NovaResidence.Api.Controllers;

[ApiController]
[Authorize]
public class WhatsappController : ControllerBase
{
    private static readonly Regex GraphIdPattern = new("^[0-9]{1,32}$", RegexOptions.Compiled);
    private static readonly HashSet<string> ConsentSources = new(StringComparer.Ordinal) { "panel", "app", "whatsapp" };

    private readonly ApplicationDbContext _context;
    private readonly ISecretProtector _protector;
    private readonly ICommunicationOutboxService _outbox;
    private readonly ICommunicationDispatcher _dispatcher;
    private readonly ICommunicationSweep _sweep;
    private readonly IMetaCloudWhatsAppSender _meta;
    private readonly ITenantAccessService _tenant;
    private readonly IWebHostEnvironment _environment;
    private readonly IConfiguration _configuration;

    public WhatsappController(
        ApplicationDbContext context,
        ISecretProtector protector,
        ICommunicationOutboxService outbox,
        ICommunicationDispatcher dispatcher,
        ICommunicationSweep sweep,
        IMetaCloudWhatsAppSender meta,
        ITenantAccessService tenant,
        IWebHostEnvironment environment,
        IConfiguration configuration)
    {
        _context = context;
        _protector = protector;
        _outbox = outbox;
        _dispatcher = dispatcher;
        _sweep = sweep;
        _meta = meta;
        _tenant = tenant;
        _environment = environment;
        _configuration = configuration;
    }

    [HttpPost("api/condominiums/{condominiumId:guid}/whatsapp/session")]
    public async Task<IActionResult> Connect(Guid condominiumId, [FromBody] ConnectWhatsappSessionRequest request, CancellationToken cancellationToken)
    {
        if (!IsCondoAdmin() || !await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken))
            return Forbid();
        if (request == null
            || !GraphIdPattern.IsMatch(request.WabaId ?? string.Empty)
            || !GraphIdPattern.IsMatch(request.PhoneNumberId ?? string.Empty)
            || !PhoneNumbers.TryNormalizeE164(request.DisplayPhone, out var displayPhone))
            return BadRequest(new { message = "La línea de WhatsApp no es válida." });

        var token = request.AccessToken?.Trim() ?? string.Empty;
        if (token.Length is < 20 or > 2000 || token.Contains(' ', StringComparison.Ordinal))
            return BadRequest(new { message = "El token de la línea no es válido." });

        var taken = await _context.WhatsappSessions.AnyAsync(item =>
            item.PhoneNumberId == request.PhoneNumberId && item.CondominiumId != condominiumId, cancellationToken);
        if (taken)
            return Conflict(new { message = "Ese número ya está conectado a otro condominio." });

        var encrypted = _protector.Protect(token);
        var session = await _context.WhatsappSessions.FirstOrDefaultAsync(item => item.CondominiumId == condominiumId, cancellationToken);
        if (session == null)
            _context.WhatsappSessions.Add(WhatsappSession.Connect(condominiumId, request.WabaId!, request.PhoneNumberId!, displayPhone, encrypted));
        else
            session.Replace(request.WabaId!, request.PhoneNumberId!, displayPhone, encrypted);

        await _context.SaveChangesAsync(cancellationToken);
        return Ok(new { status = WhatsappSessionStatuses.Connected, phoneNumberId = request.PhoneNumberId, displayPhoneLast4 = PhoneNumbers.Last4(displayPhone) });
    }

    [HttpDelete("api/condominiums/{condominiumId:guid}/whatsapp/session")]
    public async Task<IActionResult> Revoke(Guid condominiumId, CancellationToken cancellationToken)
    {
        if (!IsCondoAdmin() || !await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken))
            return Forbid();
        var session = await _context.WhatsappSessions.FirstOrDefaultAsync(item => item.CondominiumId == condominiumId, cancellationToken);
        if (session == null)
            return NotFound(new { message = "Este condominio no tiene una línea conectada." });
        session.Revoke();
        await _context.SaveChangesAsync(cancellationToken);
        return Ok(new { status = WhatsappSessionStatuses.Revoked });
    }

    [HttpGet("api/condominiums/{condominiumId:guid}/whatsapp/session")]
    public async Task<IActionResult> GetSession(Guid condominiumId, CancellationToken cancellationToken)
    {
        if (!IsCondoAdmin() || !await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken))
            return Forbid();
        var session = await _context.WhatsappSessions.AsNoTracking().FirstOrDefaultAsync(item => item.CondominiumId == condominiumId, cancellationToken);
        if (session == null)
            return Ok(new { status = "Missing" });
        return Ok(new
        {
            provider = session.Provider,
            status = session.Status,
            phoneNumberId = session.PhoneNumberId,
            displayPhoneLast4 = PhoneNumbers.Last4(session.DisplayPhone)
        });
    }

    [HttpGet("api/condominiums/{condominiumId:guid}/whatsapp/inbox")]
    public async Task<IActionResult> Inbox(Guid condominiumId, CancellationToken cancellationToken)
    {
        if (!IsCondoAdmin() || !await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken))
            return Forbid();

        var messages = await _context.WhatsappIncomingMessages
            .AsNoTracking()
            .Where(item => item.CondominiumId == condominiumId)
            .OrderByDescending(item => item.ReceivedAt)
            .Take(50)
            .Select(item => new { item.Id, item.FromE164, item.Body, item.Effect, item.ReceivedAt, item.ResidentId })
            .ToListAsync(cancellationToken);
        var residentIds = messages.Where(item => item.ResidentId.HasValue).Select(item => item.ResidentId!.Value).Distinct().ToList();
        var names = await _context.Residents
            .AsNoTracking()
            .Where(item => residentIds.Contains(item.Id))
            .Select(item => new { item.Id, item.FirstName, item.LastName })
            .ToListAsync(cancellationToken);

        return Ok(messages.Select(item =>
        {
            var person = names.FirstOrDefault(name => name.Id == item.ResidentId);
            var body = item.Body.Length <= 500 ? item.Body : item.Body[..500];
            return new
            {
                id = item.Id,
                receivedAt = item.ReceivedAt,
                fromLast4 = PhoneNumbers.Last4(item.FromE164),
                residentName = person == null ? null : (person.FirstName + " " + person.LastName).Trim(),
                body,
                effect = item.Effect
            };
        }));
    }

    [HttpPost("api/condominiums/{condominiumId:guid}/whatsapp/notices")]
    public async Task<IActionResult> SendCondoNotice(Guid condominiumId, [FromBody] CondoWhatsappNoticeRequest request, CancellationToken cancellationToken)
    {
        if (!IsCondoAdmin() || !await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken))
            return Forbid();
        if (request == null || request.ChargeId == Guid.Empty || !WhatsappTemplates.IsCondoTemplate(request.Template))
            return BadRequest(new { message = "El aviso no es válido." });

        var result = await _outbox.EnqueueCondoNoticeAsync(condominiumId, request.ChargeId, request.Template!, cancellationToken);
        if (result.Reason is "cargo_no_encontrado")
            return NotFound(new { message = "No se encontró el cargo." });
        if (result.Status == "refused")
            return BadRequest(new { message = "No se puede enviar ese aviso.", reason = result.Reason });
        return Ok(new { outboxId = result.OutboxId, status = result.Status, reason = result.Reason });
    }

    [HttpGet("api/condominiums/{condominiumId:guid}/whatsapp/outbox/{outboxId:guid}")]
    public async Task<IActionResult> GetCondoOutbox(Guid condominiumId, Guid outboxId, CancellationToken cancellationToken)
    {
        if (!IsCondoAdmin() || !await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken))
            return Forbid();
        return await OutboxViewAsync(condominiumId, outboxId, cancellationToken);
    }

    [HttpPost("api/account/whatsapp/consent")]
    public async Task<IActionResult> Consent([FromBody] WhatsappConsentRequest request, CancellationToken cancellationToken)
    {
        var userId = CurrentUserId();
        if (userId == null)
            return Unauthorized();
        if (request == null || request.CondominiumId == Guid.Empty || request.Scope is not (WhatsappConsentScopes.Resident or WhatsappConsentScopes.Platform))
            return BadRequest(new { message = "El consentimiento no es válido." });
        if (!await _tenant.CanAccessCondominiumAsync(User, request.CondominiumId, cancellationToken))
            return Forbid();

        var source = ConsentSources.Contains(request.Source ?? string.Empty) ? request.Source! : "panel";
        string phone;
        Guid? residentId = null;
        if (request.Scope == WhatsappConsentScopes.Resident)
        {
            var resident = await (
                from person in _context.Residents
                join unit in _context.Units on person.UnitId equals unit.Id
                join building in _context.Buildings on unit.BuildingId equals building.Id
                where person.UserId == userId && person.IsActive && building.CondominiumId == request.CondominiumId
                select person).FirstOrDefaultAsync(cancellationToken);
            if (resident == null || !PhoneNumbers.TryNormalizeE164(resident.PhoneNumber, out phone))
                return BadRequest(new { message = "Tu ficha no tiene un teléfono válido." });
            residentId = resident.Id;
        }
        else
        {
            var isAdmin = await _context.Users.AnyAsync(user =>
                user.Id == userId && user.CondominiumRoles.Any(role =>
                    role.CondominiumId == request.CondominiumId && role.Role == UserRole.CondominiumAdmin), cancellationToken);
            var admin = await _context.Users.FirstOrDefaultAsync(user => user.Id == userId, cancellationToken);
            if (!isAdmin || admin == null || !PhoneNumbers.TryNormalizeE164(admin.PhoneNumber, out phone))
                return Forbid();
        }

        var current = await _context.WhatsappConsents
            .Where(item => item.CondominiumId == request.CondominiumId && item.UserId == userId && item.Scope == request.Scope && item.RevokedAt == null)
            .ToListAsync(cancellationToken);
        if (request.Accepted)
        {
            if (current.Count == 0)
                _context.WhatsappConsents.Add(WhatsappConsent.Accept(request.CondominiumId, userId.Value, residentId, phone, request.Scope, source));
        }
        else
        {
            foreach (var consent in current)
                consent.Revoke();
        }

        await _context.SaveChangesAsync(cancellationToken);
        return Ok(new { accepted = request.Accepted, scope = request.Scope });
    }

    [HttpPost("api/platform/whatsapp/notices")]
    [Authorize(Roles = "superadmin")]
    public async Task<IActionResult> SendPlatformNotice([FromBody] PlatformWhatsappNoticeRequest request, CancellationToken cancellationToken)
    {
        if (request == null || request.CondominiumId == Guid.Empty || !WhatsappNoticeCodes.TryPhrase(request.NoticeCode, out _))
            return BadRequest(new { message = "El aviso de plataforma no es válido." });
        var result = await _outbox.EnqueuePlatformNoticeAsync(request.CondominiumId, request.NoticeCode!, cancellationToken);
        if (result.Status == "refused")
            return BadRequest(new { message = "No se puede enviar el aviso.", reason = result.Reason });
        return Ok(new { outboxId = result.OutboxId, status = result.Status, reason = result.Reason });
    }

    [HttpGet("api/platform/whatsapp/outbox/{outboxId:guid}")]
    [Authorize(Roles = "superadmin")]
    public async Task<IActionResult> GetPlatformOutbox(Guid outboxId, CancellationToken cancellationToken)
    {
        var row = await _context.CommunicationOutbox.AsNoTracking().FirstOrDefaultAsync(item => item.Id == outboxId, cancellationToken);
        if (row == null || row.LineKind != WhatsappLineKinds.Platform)
            return NotFound(new { message = "No se encontró el envío." });
        return Ok(View(row));
    }

    [HttpPost("api/dev/whatsapp/dispatch")]
    public async Task<IActionResult> Dispatch(CancellationToken cancellationToken)
    {
        if (!IsDevelopmentSuperadmin())
            return NotFound();
        var processed = await _dispatcher.DispatchBatchAsync(includeDeferred: true, cancellationToken);
        return Ok(new { processed });
    }

    [HttpPost("api/dev/whatsapp/sweep")]
    public async Task<IActionResult> Sweep(CancellationToken cancellationToken)
    {
        if (!IsDevelopmentSuperadmin())
            return NotFound();
        var result = await _sweep.RunAsync(force: true, cancellationToken);
        return Ok(new { result.AlreadyRan, result.Queued, result.Deduped, result.Skipped });
    }

    [HttpGet("api/dev/whatsapp/mode")]
    public IActionResult Mode()
    {
        if (!IsDevelopmentSuperadmin())
            return NotFound();
        return Ok(new
        {
            capture = _configuration.GetValue("WhatsApp:CaptureOutbox", false),
            sendingDisabled = _configuration.GetValue("WhatsApp:DisableSending", true)
        });
    }

    [HttpPost("api/dev/whatsapp/probe")]
    public async Task<IActionResult> Probe(CancellationToken cancellationToken)
    {
        if (!IsDevelopmentSuperadmin())
            return NotFound();
        if (_configuration.GetValue("WhatsApp:DisableSending", true))
            return Conflict(new { message = "El envío real está apagado. La prueba automática usa la captura local." });

        var phoneNumberId = _configuration["WhatsApp:Platform:PhoneNumberId"];
        var token = _configuration["WhatsApp:Platform:AccessToken"];
        if (!PhoneNumbers.TryNormalizeE164(_configuration["WhatsApp:TestRecipient"], out var to)
            || string.IsNullOrWhiteSpace(phoneNumberId)
            || string.IsNullOrWhiteSpace(token))
            return BadRequest(new { message = "Faltan el número de prueba o la línea de la plataforma en user-secrets." });

        try
        {
            var providerMessageId = await _meta.SendHelloWorldAsync(phoneNumberId, token, to, cancellationToken);
            return Ok(new { providerMessageId, toLast4 = PhoneNumbers.Last4(to) });
        }
        catch (WhatsappDeliveryException)
        {
            return StatusCode(StatusCodes.Status502BadGateway, new { message = "Meta no aceptó el mensaje de prueba." });
        }
    }

    private async Task<IActionResult> OutboxViewAsync(Guid condominiumId, Guid outboxId, CancellationToken cancellationToken)
    {
        var row = await _context.CommunicationOutbox.AsNoTracking()
            .FirstOrDefaultAsync(item => item.Id == outboxId && item.CondominiumId == condominiumId, cancellationToken);
        if (row == null)
            return NotFound(new { message = "No se encontró el envío." });
        return Ok(View(row));
    }

    private static object View(CommunicationOutbox row)
    {
        var payload = Application.Features.Communications.Commands.WhatsappPayload.Read(row.PayloadJson);
        return new
        {
            id = row.Id,
            status = row.Status,
            templateName = row.TemplateName,
            providerMessageId = row.ProviderMessageId,
            providerStatus = row.ProviderStatus,
            toLast4 = PhoneNumbers.Last4(payload.ToE164),
            lineKind = row.LineKind,
            channel = row.Channel
        };
    }

    private bool IsCondoAdmin()
    {
        var role = User.FindFirst(ClaimTypes.Role)?.Value;
        return role is "admin" or "superadmin";
    }

    private bool IsDevelopmentSuperadmin()
    {
        var role = User.FindFirst(ClaimTypes.Role)?.Value;
        return _environment.IsDevelopment() && role == "superadmin";
    }

    private Guid? CurrentUserId()
    {
        var raw = User.FindFirst("userId")?.Value ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value;
        return Guid.TryParse(raw, out var userId) ? userId : null;
    }
}

public sealed class ConnectWhatsappSessionRequest
{
    public string? WabaId { get; set; }
    public string? PhoneNumberId { get; set; }
    public string? DisplayPhone { get; set; }
    public string? AccessToken { get; set; }
}

public sealed class CondoWhatsappNoticeRequest
{
    public Guid ChargeId { get; set; }
    public string? Template { get; set; }
}

public sealed class WhatsappConsentRequest
{
    public Guid CondominiumId { get; set; }
    public string? Scope { get; set; }
    public string? Source { get; set; }
    public bool Accepted { get; set; }
}

public sealed class PlatformWhatsappNoticeRequest
{
    public Guid CondominiumId { get; set; }
    public string? NoticeCode { get; set; }
}
