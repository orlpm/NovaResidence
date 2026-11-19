using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Logging;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Entities.Notifications;
using WebPush;

namespace NovaResidence.Infrastructure.Services;

public class PushNotificationSender : IPushNotificationSender
{
    public const string ExpoHttpClientName = "expo-push";

    private readonly IApplicationDbContext _context;
    private readonly IHttpClientFactory _httpClientFactory;
    private readonly VapidKeyStore _vapidKeys;
    private readonly ILogger<PushNotificationSender> _logger;

    public PushNotificationSender(
        IApplicationDbContext context,
        IHttpClientFactory httpClientFactory,
        VapidKeyStore vapidKeys,
        ILogger<PushNotificationSender> logger)
    {
        _context = context;
        _httpClientFactory = httpClientFactory;
        _vapidKeys = vapidKeys;
        _logger = logger;
    }

    public async Task<int> SendAsync(
        IReadOnlyCollection<Guid> userIds,
        string title,
        string body,
        string? url,
        CancellationToken cancellationToken = default)
    {
        var ids = userIds.Where(id => id != Guid.Empty).Distinct().ToList();
        if (ids.Count == 0 || string.IsNullOrWhiteSpace(title))
            return 0;

        var devices = await _context.PushDevices
            .Where(device => ids.Contains(device.UserId) && device.RevokedAt == null)
            .ToListAsync(cancellationToken);

        if (devices.Count == 0)
            return 0;

        var delivered = 0;
        var revoked = false;
        foreach (var device in devices)
        {
            try
            {
                var accepted = device.Provider == "webpush"
                    ? await SendWebPushAsync(device, title, body, url, cancellationToken)
                    : await SendExpoAsync(device, title, body, url, cancellationToken);
                if (accepted)
                    delivered++;
            }
            catch (WebPushException ex) when (ex.StatusCode is HttpStatusCode.Gone or HttpStatusCode.NotFound)
            {
                device.Revoke();
                revoked = true;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "No se pudo enviar el aviso al dispositivo {DeviceId}", device.Id);
            }
        }

        if (revoked)
            await _context.SaveChangesAsync(cancellationToken);

        return delivered;
    }

    private async Task<bool> SendWebPushAsync(
        PushDevice device,
        string title,
        string body,
        string? url,
        CancellationToken cancellationToken)
    {
        if (!_vapidKeys.IsConfigured || string.IsNullOrWhiteSpace(device.P256dh) || string.IsNullOrWhiteSpace(device.AuthSecret))
            return false;

        var subscription = new PushSubscription(device.Token, device.P256dh, device.AuthSecret);
        var vapid = new VapidDetails(_vapidKeys.Subject, _vapidKeys.PublicKey, _vapidKeys.PrivateKey);
        var payload = JsonSerializer.Serialize(new { title, message = body, url });
        var client = new WebPushClient();
        await client.SendNotificationAsync(subscription, payload, vapid, cancellationToken);
        return true;
    }

    private async Task<bool> SendExpoAsync(
        PushDevice device,
        string title,
        string body,
        string? url,
        CancellationToken cancellationToken)
    {
        var client = _httpClientFactory.CreateClient(ExpoHttpClientName);
        using var response = await client.PostAsJsonAsync(
            "push/send",
            new
            {
                to = device.Token,
                title,
                body,
                data = new { url }
            },
            cancellationToken);

        return response.IsSuccessStatusCode;
    }
}
