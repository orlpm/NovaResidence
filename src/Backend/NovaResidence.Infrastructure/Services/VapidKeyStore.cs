using System.Text.Json;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using WebPush;

namespace NovaResidence.Infrastructure.Services;

/// <summary>
/// Reads Web Push keys from configuration, or creates a local pair under data/.
/// The private key is never written to the log.
/// </summary>
public sealed class VapidKeyStore
{
    private readonly ILogger<VapidKeyStore> _logger;

    public VapidKeyStore(IConfiguration configuration, IHostEnvironment environment, ILogger<VapidKeyStore> logger)
    {
        _logger = logger;
        Subject = configuration["Push:WebPush:Subject"] ?? "mailto:contacto@domuscond.com";

        var configuredPublic = configuration["Push:WebPush:PublicKey"];
        var configuredPrivate = configuration["Push:WebPush:PrivateKey"];
        if (!string.IsNullOrWhiteSpace(configuredPublic) && !string.IsNullOrWhiteSpace(configuredPrivate))
        {
            PublicKey = configuredPublic.Trim();
            PrivateKey = configuredPrivate.Trim();
            return;
        }

        try
        {
            LoadOrCreateLocalKeys(environment.ContentRootPath);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "No se pudieron preparar las llaves Web Push. Los avisos del navegador quedan apagados.");
        }
    }

    public string Subject { get; }
    public string? PublicKey { get; private set; }
    public string? PrivateKey { get; private set; }
    public bool IsConfigured =>
        !string.IsNullOrWhiteSpace(PublicKey) && !string.IsNullOrWhiteSpace(PrivateKey);

    private void LoadOrCreateLocalKeys(string contentRoot)
    {
        var directory = Path.Combine(contentRoot, "data");
        Directory.CreateDirectory(directory);
        var path = Path.Combine(directory, "webpush-vapid.json");

        if (File.Exists(path))
        {
            var existing = JsonSerializer.Deserialize<VapidFile>(File.ReadAllText(path));
            if (!string.IsNullOrWhiteSpace(existing?.PublicKey) && !string.IsNullOrWhiteSpace(existing.PrivateKey))
            {
                PublicKey = existing.PublicKey;
                PrivateKey = existing.PrivateKey;
                return;
            }
        }

        var generated = VapidHelper.GenerateVapidKeys();
        PublicKey = generated.PublicKey;
        PrivateKey = generated.PrivateKey;
        var json = JsonSerializer.Serialize(new VapidFile(PublicKey, PrivateKey));
        File.WriteAllText(path, json);
        _logger.LogInformation("Se generaron llaves Web Push locales. La llave privada no se registra.");
    }

    private sealed record VapidFile(string PublicKey, string PrivateKey);
}
