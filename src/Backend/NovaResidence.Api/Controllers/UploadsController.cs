using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.StaticFiles;
using Microsoft.EntityFrameworkCore;
using NovaResidence.Api.Security;
using NovaResidence.Infrastructure.Persistence;

namespace NovaResidence.Api.Controllers;

/// <summary>
/// Serves files under uploads/ only to authenticated callers with access to the owning condominium.
/// </summary>
[ApiController]
[Authorize]
[Route("uploads")]
public class UploadsController : ControllerBase
{
    private static readonly HashSet<string> AllowedFolders = new(StringComparer.OrdinalIgnoreCase)
    {
        "payment-proofs",
        "incident-photos",
        "communications",
        "common-areas",
        "map-backgrounds",
        "documents"
    };

    private readonly IWebHostEnvironment _environment;
    private readonly ApplicationDbContext _context;
    private readonly ITenantAccessService _tenant;
    private readonly FileExtensionContentTypeProvider _contentTypes = new();

    public UploadsController(
        IWebHostEnvironment environment,
        ApplicationDbContext context,
        ITenantAccessService tenant)
    {
        _environment = environment;
        _context = context;
        _tenant = tenant;
    }

    [HttpGet("{*relativePath}")]
    public async Task<IActionResult> Get(string relativePath, CancellationToken cancellationToken)
    {
        if (string.IsNullOrWhiteSpace(relativePath))
            return NotFound();

        var parts = relativePath.Replace('\\', '/').Split('/', StringSplitOptions.RemoveEmptyEntries);
        if (parts.Length != 2 || !AllowedFolders.Contains(parts[0]))
            return NotFound();

        var folder = parts[0];
        var fileName = parts[1];
        if (fileName.IndexOfAny(Path.GetInvalidFileNameChars()) >= 0 || fileName.Contains("..", StringComparison.Ordinal))
            return NotFound();

        var root = Path.GetFullPath(Path.Combine(_environment.ContentRootPath, "uploads"));
        var fullPath = Path.GetFullPath(Path.Combine(root, folder, fileName));
        if (!fullPath.StartsWith(root + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase)
            || !System.IO.File.Exists(fullPath))
            return NotFound();

        var marker = "/uploads/" + folder + "/" + fileName;
        var access = await ResolveAccessAsync(folder, marker, cancellationToken);
        if (access == AccessResult.Deny)
            return Forbid();
        if (access == AccessResult.NotFound)
            return NotFound();

        if (!_contentTypes.TryGetContentType(fileName, out var contentType))
            contentType = "application/octet-stream";

        Response.Headers.CacheControl = "private, no-store";
        return PhysicalFile(fullPath, contentType);
    }

    private async Task<AccessResult> ResolveAccessAsync(string folder, string marker, CancellationToken cancellationToken)
    {
        if (_tenant.GetCallerRole(User) is "superadmin")
            return AccessResult.Allow;

        return folder switch
        {
            "payment-proofs" => await ResolvePaymentProofAsync(marker, cancellationToken),
            "incident-photos" => await ResolveIncidentAsync(marker, cancellationToken),
            "communications" => await ResolveCommunicationAsync(marker, cancellationToken),
            "common-areas" => await ResolveCommonAreaAsync(marker, cancellationToken),
            "map-backgrounds" => await ResolveMapAsync(marker, cancellationToken),
            "documents" => await ResolveDocumentAsync(marker, cancellationToken),
            _ => AccessResult.NotFound
        };
    }

    private async Task<AccessResult> ResolvePaymentProofAsync(string marker, CancellationToken cancellationToken)
    {
        var chargeCondo = await _context.Payments
            .AsNoTracking()
            .Where(payment => payment.ProofImageUrl != null && payment.ProofImageUrl.Contains(marker))
            .Select(payment => (Guid?)payment.Charge.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        if (chargeCondo.HasValue)
            return await AllowCondoAsync(chargeCondo.Value, cancellationToken);

        var callerId = _tenant.GetCallerUserId(User);
        var ownsSubscriptionProof = callerId.HasValue && await _context.SubscriptionPayments
            .AsNoTracking()
            .AnyAsync(
                payment => payment.ProofUrl != null
                    && payment.ProofUrl.Contains(marker)
                    && payment.Subscription.AdminUserId == callerId.Value,
                cancellationToken);
        if (ownsSubscriptionProof)
            return AccessResult.Allow;

        var exists = await _context.Payments.AsNoTracking()
                .AnyAsync(payment => payment.ProofImageUrl != null && payment.ProofImageUrl.Contains(marker), cancellationToken)
            || await _context.SubscriptionPayments.AsNoTracking()
                .AnyAsync(payment => payment.ProofUrl != null && payment.ProofUrl.Contains(marker), cancellationToken);
        return exists ? AccessResult.Deny : AccessResult.NotFound;
    }

    private async Task<AccessResult> ResolveIncidentAsync(string marker, CancellationToken cancellationToken)
    {
        var condoId = await (
            from attachment in _context.IncidentAttachments.AsNoTracking()
            join incident in _context.Incidents.AsNoTracking() on attachment.IncidentId equals incident.Id
            where attachment.FileUrl.Contains(marker)
            select (Guid?)incident.CondominiumId
        ).FirstOrDefaultAsync(cancellationToken);
        if (!condoId.HasValue)
            return AccessResult.NotFound;
        return await AllowCondoAsync(condoId.Value, cancellationToken);
    }

    private async Task<AccessResult> ResolveCommunicationAsync(string marker, CancellationToken cancellationToken)
    {
        var fromAnnouncement = await _context.AnnouncementAttachments
            .AsNoTracking()
            .Where(item => item.FileUrl.Contains(marker))
            .Select(item => (Guid?)item.Announcement!.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        if (fromAnnouncement.HasValue)
            return await AllowCondoAsync(fromAnnouncement.Value, cancellationToken);

        var fromForum = await _context.ForumPostAttachments
            .AsNoTracking()
            .Where(item => item.FileUrl.Contains(marker))
            .Select(item => (Guid?)item.ForumPost!.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        if (fromForum.HasValue)
            return await AllowCondoAsync(fromForum.Value, cancellationToken);

        return AccessResult.NotFound;
    }

    private async Task<AccessResult> ResolveCommonAreaAsync(string marker, CancellationToken cancellationToken)
    {
        var condoId = await _context.CondominiumCommonAreas
            .AsNoTracking()
            .Where(item => item.ImageUrlsJson != null && item.ImageUrlsJson.Contains(marker))
            .Select(item => (Guid?)item.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        if (!condoId.HasValue)
        {
            // Fresh upload before the area is saved: only the uploader session needs it briefly.
            return AccessResult.Allow;
        }

        return await AllowCondoAsync(condoId.Value, cancellationToken);
    }

    private async Task<AccessResult> ResolveMapAsync(string marker, CancellationToken cancellationToken)
    {
        var condoId = await _context.CondominiumMaps
            .AsNoTracking()
            .Where(item => item.BackgroundImageUrl != null && item.BackgroundImageUrl.Contains(marker))
            .Select(item => (Guid?)item.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        if (!condoId.HasValue)
            return AccessResult.Allow;
        return await AllowCondoAsync(condoId.Value, cancellationToken);
    }

    private async Task<AccessResult> ResolveDocumentAsync(string marker, CancellationToken cancellationToken)
    {
        var condoId = await _context.CondominiumDocuments
            .AsNoTracking()
            .Where(item => item.FileUrl.Contains(marker))
            .Select(item => (Guid?)item.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
        if (!condoId.HasValue)
            return AccessResult.NotFound;
        return await AllowCondoAsync(condoId.Value, cancellationToken);
    }

    private async Task<AccessResult> AllowCondoAsync(Guid condominiumId, CancellationToken cancellationToken)
    {
        return await _tenant.CanAccessCondominiumAsync(User, condominiumId, cancellationToken)
            ? AccessResult.Allow
            : AccessResult.Deny;
    }

    private enum AccessResult
    {
        Allow,
        Deny,
        NotFound
    }
}
