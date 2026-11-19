using System.Net.Http.Headers;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using NovaResidence.Domain.Common;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public sealed class WhatsappDeliveryException : Exception
{
    public WhatsappDeliveryException()
        : base("Meta no aceptó el mensaje.")
    {
    }
}

public sealed record WhatsappSendRequest(
    Guid OutboxId,
    string LineKind,
    string PhoneNumberId,
    string AccessToken,
    string TemplateName,
    string ToE164,
    IReadOnlyList<string> Parameters);

public interface IMetaCloudWhatsAppSender
{
    Task<string> SendAsync(WhatsappSendRequest request, CancellationToken cancellationToken = default);
    Task<string> SendHelloWorldAsync(string phoneNumberId, string accessToken, string toE164, CancellationToken cancellationToken = default);
}

public sealed class MetaCloudWhatsAppSender : IMetaCloudWhatsAppSender
{
    public const string HttpClientName = "MetaWhatsApp";

    private readonly IHttpClientFactory _httpClientFactory;
    private readonly IConfiguration _configuration;
    private readonly IHostEnvironment _environment;

    public MetaCloudWhatsAppSender(
        IHttpClientFactory httpClientFactory,
        IConfiguration configuration,
        IHostEnvironment environment)
    {
        _httpClientFactory = httpClientFactory;
        _configuration = configuration;
        _environment = environment;
    }

    public async Task<string> SendAsync(WhatsappSendRequest request, CancellationToken cancellationToken = default)
    {
        var capture = _configuration.GetValue("WhatsApp:CaptureOutbox", false);
        var disabled = _configuration.GetValue("WhatsApp:DisableSending", true);
        if (disabled && capture)
        {
            var localId = "local-" + Guid.NewGuid().ToString("N");
            await CaptureAsync(request, localId, cancellationToken);
            return localId;
        }

        if (disabled || string.IsNullOrWhiteSpace(request.AccessToken))
            throw new WhatsappDeliveryException();

        if (!IsGraphId(request.PhoneNumberId) || !PhoneNumbers.TryNormalizeE164(request.ToE164, out var to))
            throw new WhatsappDeliveryException();

        var parameters = request.Parameters.Select(CleanParameter).ToArray();

        var version = _configuration["WhatsApp:GraphVersion"] ?? "v22.0";
        if (!System.Text.RegularExpressions.Regex.IsMatch(version, "^v\\d+\\.\\d+$"))
            throw new WhatsappDeliveryException();

        var body = JsonSerializer.Serialize(new
        {
            messaging_product = "whatsapp",
            to,
            type = "template",
            template = new
            {
                name = request.TemplateName,
                language = new { code = "es_MX" },
                components = new[]
                {
                    new
                    {
                        type = "body",
                        parameters = parameters.Select(text => new { type = "text", text }).ToArray()
                    }
                }
            }
        });

        var client = _httpClientFactory.CreateClient(HttpClientName);
        using var message = new HttpRequestMessage(HttpMethod.Post, version + "/" + request.PhoneNumberId + "/messages");
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", request.AccessToken);
        message.Content = new StringContent(body, Encoding.UTF8, "application/json");
        using var response = await client.SendAsync(message, cancellationToken);
        if ((int)response.StatusCode is >= 300 and < 400 || !response.IsSuccessStatusCode)
            throw new WhatsappDeliveryException();

        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        try
        {
            using var document = JsonDocument.Parse(payload);
            if (!document.RootElement.TryGetProperty("messages", out var messages) || messages.GetArrayLength() == 0)
                throw new WhatsappDeliveryException();
            var id = messages[0].GetProperty("id").GetString();
            if (string.IsNullOrWhiteSpace(id) || id.Length > 128)
                throw new WhatsappDeliveryException();
            return id;
        }
        catch (JsonException)
        {
            throw new WhatsappDeliveryException();
        }
    }

    public Task<string> SendHelloWorldAsync(string phoneNumberId, string accessToken, string toE164, CancellationToken cancellationToken = default)
    {
        if (_configuration.GetValue("WhatsApp:DisableSending", true))
            throw new WhatsappDeliveryException();

        return SendTemplateWithoutParametersAsync(phoneNumberId, accessToken, toE164, "hello_world", "en_US", cancellationToken);
    }

    private async Task<string> SendTemplateWithoutParametersAsync(
        string phoneNumberId,
        string accessToken,
        string toE164,
        string templateName,
        string language,
        CancellationToken cancellationToken)
    {
        if (!IsGraphId(phoneNumberId) || !PhoneNumbers.TryNormalizeE164(toE164, out var to) || string.IsNullOrWhiteSpace(accessToken))
            throw new WhatsappDeliveryException();

        var version = _configuration["WhatsApp:GraphVersion"] ?? "v22.0";
        if (!System.Text.RegularExpressions.Regex.IsMatch(version, "^v\\d+\\.\\d+$"))
            throw new WhatsappDeliveryException();

        var body = JsonSerializer.Serialize(new
        {
            messaging_product = "whatsapp",
            to,
            type = "template",
            template = new { name = templateName, language = new { code = language } }
        });
        var client = _httpClientFactory.CreateClient(HttpClientName);
        using var message = new HttpRequestMessage(HttpMethod.Post, version + "/" + phoneNumberId + "/messages");
        message.Headers.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        message.Content = new StringContent(body, Encoding.UTF8, "application/json");
        using var response = await client.SendAsync(message, cancellationToken);
        if (!response.IsSuccessStatusCode)
            throw new WhatsappDeliveryException();

        var payload = await response.Content.ReadAsStringAsync(cancellationToken);
        try
        {
            using var document = JsonDocument.Parse(payload);
            var id = document.RootElement.GetProperty("messages")[0].GetProperty("id").GetString();
            if (string.IsNullOrWhiteSpace(id) || id.Length > 128)
                throw new WhatsappDeliveryException();
            return id;
        }
        catch (JsonException)
        {
            throw new WhatsappDeliveryException();
        }
    }

    private static string CleanParameter(string value)
    {
        var cleaned = new string((value ?? string.Empty).Where(character => !char.IsControl(character)).ToArray()).Trim();
        if (cleaned.Length == 0)
            return "-";
        return cleaned.Length <= 80 ? cleaned : cleaned[..80];
    }

    private async Task CaptureAsync(WhatsappSendRequest request, string providerMessageId, CancellationToken cancellationToken)
    {
        var directory = Path.Combine(_environment.ContentRootPath, "data", "whatsapp-outbox");
        Directory.CreateDirectory(directory);
        var captured = JsonSerializer.Serialize(new
        {
            outboxId = request.OutboxId,
            templateName = request.TemplateName,
            lineKind = request.LineKind,
            toLast4 = PhoneNumbers.Last4(request.ToE164),
            providerMessageId,
            createdAt = DateTime.UtcNow
        });
        await File.WriteAllTextAsync(Path.Combine(directory, request.OutboxId.ToString("N") + ".json"), captured, cancellationToken);
    }

    private static bool IsGraphId(string value) =>
        !string.IsNullOrWhiteSpace(value)
        && value.Length <= 32
        && value.All(char.IsDigit);
}

public sealed class ChannelCircuitBreaker
{
    private readonly object _gate = new();
    private readonly Dictionary<string, ChannelState> _channels = new(StringComparer.Ordinal);

    public bool IsOpen(string channel)
    {
        lock (_gate)
        {
            return _channels.TryGetValue(channel, out var state) && state.OpenUntil > DateTime.UtcNow;
        }
    }

    public void RecordSuccess(string channel)
    {
        lock (_gate)
        {
            _channels.Remove(channel);
        }
    }

    public void RecordFailure(string channel)
    {
        lock (_gate)
        {
            var now = DateTime.UtcNow;
            if (!_channels.TryGetValue(channel, out var state) || state.WindowStarted < now.AddMinutes(-1))
                state = new ChannelState(now, 0, DateTime.MinValue);
            var failures = state.Failures + 1;
            var openUntil = failures >= 5 ? now.AddSeconds(30) : state.OpenUntil;
            _channels[channel] = state with { Failures = failures, OpenUntil = openUntil };
        }
    }

    private sealed record ChannelState(DateTime WindowStarted, int Failures, DateTime OpenUntil);
}

public static class SecretCompare
{
    public static bool Equals(string left, string right)
    {
        var a = SHA256.HashData(Encoding.UTF8.GetBytes(left ?? string.Empty));
        var b = SHA256.HashData(Encoding.UTF8.GetBytes(right ?? string.Empty));
        return CryptographicOperations.FixedTimeEquals(a, b);
    }
}
