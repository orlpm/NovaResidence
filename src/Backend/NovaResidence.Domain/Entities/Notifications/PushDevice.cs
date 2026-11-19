namespace NovaResidence.Domain.Entities.Notifications;

/// <summary>
/// A device that can receive a push. Web uses a Web Push subscription.
/// iPhone and Android use an Expo token, which Expo delivers through APNs or FCM.
/// </summary>
public class PushDevice
{
    public const int TokenMaxLength = 2000;

    public Guid Id { get; private set; }
    public Guid UserId { get; private set; }
    public string Platform { get; private set; } = string.Empty;
    public string Provider { get; private set; } = string.Empty;
    public string Token { get; private set; } = string.Empty;
    public string? P256dh { get; private set; }
    public string? AuthSecret { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime LastSeenAt { get; private set; }
    public DateTime? RevokedAt { get; private set; }

    private PushDevice() { }

    public static PushDevice Register(
        Guid userId,
        string platform,
        string provider,
        string token,
        string? p256dh,
        string? authSecret)
    {
        var now = DateTime.UtcNow;
        return new PushDevice
        {
            Id = Guid.NewGuid(),
            UserId = userId,
            Platform = platform,
            Provider = provider,
            Token = token,
            P256dh = p256dh,
            AuthSecret = authSecret,
            CreatedAt = now,
            LastSeenAt = now
        };
    }

    public void Refresh(Guid userId, string platform, string provider, string? p256dh, string? authSecret)
    {
        UserId = userId;
        Platform = platform;
        Provider = provider;
        P256dh = p256dh;
        AuthSecret = authSecret;
        LastSeenAt = DateTime.UtcNow;
        RevokedAt = null;
    }

    public void Revoke()
    {
        RevokedAt = DateTime.UtcNow;
    }
}
