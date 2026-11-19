using System.Collections.Concurrent;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Entities.Notifications;
using NovaResidence.Infrastructure.Services;

namespace NovaResidence.Api.Controllers;

[ApiController]
[Authorize]
[Route("api/account")]
public class AccountController : ControllerBase
{
    private static readonly ConcurrentDictionary<Guid, DateTime> TestPushAt = new();
    private static readonly HashSet<string> Platforms = new(StringComparer.OrdinalIgnoreCase) { "web", "ios", "android" };
    private static readonly HashSet<string> Providers = new(StringComparer.OrdinalIgnoreCase) { "webpush", "expo" };

    private readonly IAccountDeletionService _accountDeletion;
    private readonly IPushNotificationSender _push;
    private readonly IApplicationDbContext _context;
    private readonly VapidKeyStore _vapidKeys;

    public AccountController(
        IAccountDeletionService accountDeletion,
        IPushNotificationSender push,
        IApplicationDbContext context,
        VapidKeyStore vapidKeys)
    {
        _accountDeletion = accountDeletion;
        _push = push;
        _context = context;
        _vapidKeys = vapidKeys;
    }

    [HttpGet("push/config")]
    public IActionResult GetPushConfig()
    {
        return Ok(new { publicKey = _vapidKeys.PublicKey });
    }

    [HttpPost("push/devices")]
    public async Task<IActionResult> RegisterDevice([FromBody] RegisterPushDeviceRequest request, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
            return Unauthorized();

        var platform = request.Platform?.Trim().ToLowerInvariant();
        var provider = request.Provider?.Trim().ToLowerInvariant();
        var token = request.Token?.Trim();
        if (platform == null || !Platforms.Contains(platform) || provider == null || !Providers.Contains(provider))
            return BadRequest(new { message = "La plataforma del dispositivo no es válida." });
        if (string.IsNullOrWhiteSpace(token) || token.Length > PushDevice.TokenMaxLength)
            return BadRequest(new { message = "El token del dispositivo no es válido." });
        if (provider == "webpush" && (string.IsNullOrWhiteSpace(request.P256dh) || string.IsNullOrWhiteSpace(request.AuthSecret)))
            return BadRequest(new { message = "La suscripción del navegador está incompleta." });

        var existing = await _context.PushDevices
            .FirstOrDefaultAsync(device => device.Token == token, cancellationToken);
        if (existing == null)
        {
            _context.PushDevices.Add(PushDevice.Register(
                userId.Value,
                platform,
                provider,
                token,
                request.P256dh,
                request.AuthSecret));
        }
        else
        {
            existing.Refresh(userId.Value, platform, provider, request.P256dh, request.AuthSecret);
        }

        await _context.SaveChangesAsync(cancellationToken);
        return Ok(new { message = "Dispositivo registrado para avisos." });
    }

    [HttpPost("push/test")]
    public async Task<IActionResult> SendTestPush(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
            return Unauthorized();

        var now = DateTime.UtcNow;
        if (TestPushAt.TryGetValue(userId.Value, out var last) && now - last < TimeSpan.FromSeconds(30))
            return StatusCode(StatusCodes.Status429TooManyRequests, new { message = "Espera unos segundos antes de enviar otro aviso de prueba." });

        TestPushAt[userId.Value] = now;
        var delivered = await _push.SendAsync(
            [userId.Value],
            "DomusCond",
            "Así llega un aviso a este dispositivo.",
            "/account",
            cancellationToken);

        return Ok(new
        {
            delivered,
            message = delivered > 0
                ? "Aviso de prueba enviado."
                : "No hay un dispositivo con avisos activos. Actívalos en este navegador o en el teléfono."
        });
    }

    [HttpPost("delete")]
    public async Task<IActionResult> DeleteMyAccount([FromBody] DeleteAccountRequest request, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
            return Unauthorized();

        var outcome = await _accountDeletion.DeleteAsync(
            userId.Value,
            request.Password ?? string.Empty,
            request.Confirmation ?? string.Empty,
            cancellationToken);

        return outcome switch
        {
            AccountDeletionOutcome.Deleted => Ok(new { message = "Cuenta eliminada. Tu nombre, correo y sesión ya no existen." }),
            AccountDeletionOutcome.InvalidPassword => BadRequest(new { message = "La contraseña no coincide." }),
            AccountDeletionOutcome.ConfirmationRequired => BadRequest(new { message = "Escribe ELIMINAR para confirmar." }),
            AccountDeletionOutcome.LastSuperAdmin => Conflict(new { message = "Eres el único SuperAdmin. Designa a otro antes de borrar esta cuenta." }),
            _ => Unauthorized()
        };
    }

    private Guid? GetCurrentUserId()
    {
        var claim = User.FindFirst("userId")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        return Guid.TryParse(claim, out var userId) ? userId : null;
    }
}

public record RegisterPushDeviceRequest(
    string? Platform,
    string? Provider,
    string? Token,
    string? P256dh,
    string? AuthSecret);

public record DeleteAccountRequest(string? Password, string? Confirmation);
