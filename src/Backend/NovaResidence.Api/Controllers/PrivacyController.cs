using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Entities.Authentication;
using NovaResidence.Infrastructure.Services;

namespace NovaResidence.Api.Controllers;

[ApiController]
[Route("api/privacy")]
public class PrivacyController : ControllerBase
{
    private static readonly HashSet<string> Channels = new(StringComparer.OrdinalIgnoreCase) { "web", "ios", "android" };

    private readonly PrivacyNoticeCatalog _catalog;
    private readonly IApplicationDbContext _context;

    public PrivacyController(PrivacyNoticeCatalog catalog, IApplicationDbContext context)
    {
        _catalog = catalog;
        _context = context;
    }

    [AllowAnonymous]
    [HttpGet("notice")]
    public IActionResult GetNotice([FromQuery] string? key)
    {
        var notice = string.IsNullOrWhiteSpace(key) ? _catalog.General : _catalog.Find(key);
        return notice == null ? NotFound(new { message = "No encontramos ese aviso de privacidad." }) : Ok(notice);
    }

    [Authorize]
    [HttpGet("status")]
    public async Task<IActionResult> GetStatus(CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
            return Unauthorized();

        var notice = _catalog.ForRole(GetRole());
        var acceptance = await FindAcceptanceAsync(userId.Value, notice, cancellationToken);
        return Ok(Status(notice, acceptance));
    }

    [Authorize]
    [HttpPost("accept")]
    public async Task<IActionResult> Accept([FromBody] AcceptPrivacyNoticeRequest request, CancellationToken cancellationToken)
    {
        var userId = GetCurrentUserId();
        if (userId == null)
            return Unauthorized();

        var role = GetRole();
        var notice = _catalog.ForRole(role);
        if (!string.Equals(request.NoticeKey, notice.Key, StringComparison.Ordinal)
            || !string.Equals(request.Version, notice.Version, StringComparison.Ordinal))
            return Conflict(new { message = "El aviso de privacidad cambió. Revisa la versión vigente." });

        if (!request.Accepted)
            return BadRequest(new { message = "Confirma que leíste y aceptas el aviso de privacidad." });

        var signerName = request.SignerName?.Trim() ?? string.Empty;
        if (signerName.Length < 3 || signerName.Length > PrivacyAcceptance.SignerNameMaxLength)
            return BadRequest(new { message = "Escribe tu nombre completo como firma." });

        var channel = request.Channel?.Trim().ToLowerInvariant() ?? "web";
        if (!Channels.Contains(channel))
            return BadRequest(new { message = "El canal de la firma no es válido." });

        var existing = await FindAcceptanceAsync(userId.Value, notice, cancellationToken);
        if (existing != null)
            return Ok(Status(notice, existing));

        var acceptance = PrivacyAcceptance.Sign(
            userId.Value,
            notice.Key,
            notice.Audience,
            notice.Version,
            notice.ContentHash,
            signerName,
            role.Length > 32 ? role[..32] : role,
            request.AcceptsSecondaryPurposes,
            channel,
            ClientIp(),
            Request.Headers.UserAgent.ToString());

        _context.PrivacyAcceptances.Add(acceptance);
        try
        {
            await _context.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException)
        {
            existing = await FindAcceptanceAsync(userId.Value, notice, cancellationToken);
            if (existing == null)
                throw;
            acceptance = existing;
        }

        return Ok(Status(notice, acceptance));
    }

    private Task<PrivacyAcceptance?> FindAcceptanceAsync(Guid userId, PrivacyNotice notice, CancellationToken cancellationToken) =>
        _context.PrivacyAcceptances
            .AsNoTracking()
            .FirstOrDefaultAsync(item => item.UserId == userId
                && item.NoticeKey == notice.Key
                && item.Version == notice.Version, cancellationToken);

    private static object Status(PrivacyNotice notice, PrivacyAcceptance? acceptance) => new
    {
        accepted = acceptance != null,
        notice,
        acceptance = acceptance == null ? null : new
        {
            acceptance.SignerName,
            acceptance.Version,
            acceptance.AcceptsSecondaryPurposes,
            acceptance.Channel,
            acceptedAt = acceptance.AcceptedAt.Kind == DateTimeKind.Local
                ? acceptance.AcceptedAt.ToUniversalTime()
                : DateTime.SpecifyKind(acceptance.AcceptedAt, DateTimeKind.Utc)
        }
    };

    private string? ClientIp()
    {
        var forwarded = Request.Headers["CF-Connecting-IP"].ToString();
        var ip = string.IsNullOrWhiteSpace(forwarded)
            ? HttpContext.Connection.RemoteIpAddress?.ToString()
            : forwarded;
        return ip is { Length: > 64 } ? ip[..64] : ip;
    }

    private string GetRole() =>
        (User.FindFirst(ClaimTypes.Role)?.Value ?? User.FindFirst("role")?.Value ?? "unknown").ToLowerInvariant();

    private Guid? GetCurrentUserId()
    {
        var claim = User.FindFirst("userId")?.Value
            ?? User.FindFirst(ClaimTypes.NameIdentifier)?.Value
            ?? User.FindFirst(JwtRegisteredClaimNames.Sub)?.Value;
        return Guid.TryParse(claim, out var userId) ? userId : null;
    }
}

public record AcceptPrivacyNoticeRequest(
    string? NoticeKey,
    string? Version,
    bool Accepted,
    string? SignerName,
    bool AcceptsSecondaryPurposes,
    string? Channel);
