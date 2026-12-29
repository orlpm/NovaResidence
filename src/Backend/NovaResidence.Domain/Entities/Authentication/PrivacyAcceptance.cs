namespace NovaResidence.Domain.Entities.Authentication;

/// <summary>
/// Evidence that one user signed one version of a privacy notice.
/// NoticeKey and Audience leave room for notices per role or group.
/// </summary>
public class PrivacyAcceptance
{
    public const int SignerNameMaxLength = 160;
    public const int UserAgentMaxLength = 400;

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string NoticeKey { get; private set; } = string.Empty;
    public string Audience { get; private set; } = string.Empty;
    public string Version { get; private set; } = string.Empty;
    public string ContentHash { get; private set; } = string.Empty;
    public string SignerName { get; private set; } = string.Empty;
    public string UserRole { get; private set; } = string.Empty;
    public bool AcceptsSecondaryPurposes { get; private set; }
    public string Channel { get; private set; } = string.Empty;
    public string? IpAddress { get; private set; }
    public string? UserAgent { get; private set; }
    public DateTime AcceptedAt { get; private set; }

    private PrivacyAcceptance() { }

    public static PrivacyAcceptance Sign(
        Guid userId,
        string noticeKey,
        string audience,
        string version,
        string contentHash,
        string signerName,
        string userRole,
        bool acceptsSecondaryPurposes,
        string channel,
        string? ipAddress,
        string? userAgent)
    {
        return new PrivacyAcceptance
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            NoticeKey = noticeKey,
            Audience = audience,
            Version = version,
            ContentHash = contentHash,
            SignerName = signerName,
            UserRole = userRole,
            AcceptsSecondaryPurposes = acceptsSecondaryPurposes,
            Channel = channel,
            IpAddress = ipAddress,
            UserAgent = userAgent is { Length: > UserAgentMaxLength } ? userAgent[..UserAgentMaxLength] : userAgent,
            AcceptedAt = DateTime.UtcNow
        };
    }
}
