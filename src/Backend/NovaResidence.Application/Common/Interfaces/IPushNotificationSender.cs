namespace NovaResidence.Application.Common.Interfaces;

public interface IPushNotificationSender
{
    /// <summary>
    /// Delivers a visible alert to the user's registered browsers, iPhones and Android devices.
    /// Returns how many devices accepted the send. Failures are logged and do not throw.
    /// </summary>
    Task<int> SendAsync(
        IReadOnlyCollection<Guid> userIds,
        string title,
        string body,
        string? url,
        CancellationToken cancellationToken = default);
}
