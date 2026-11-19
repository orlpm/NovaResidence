using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using NovaResidence.Application.Common.Interfaces;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public sealed class CommunicationDispatcherWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly IConfiguration _configuration;
    private readonly ILogger<CommunicationDispatcherWorker> _logger;

    public CommunicationDispatcherWorker(
        IServiceScopeFactory scopes,
        IConfiguration configuration,
        ILogger<CommunicationDispatcherWorker> logger)
    {
        _scopes = scopes;
        _configuration = configuration;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var seconds = Math.Clamp(_configuration.GetValue("WhatsApp:DispatchIntervalSeconds", 5), 5, 10);
        using var timer = new PeriodicTimer(TimeSpan.FromSeconds(seconds));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                using var scope = _scopes.CreateScope();
                var dispatcher = scope.ServiceProvider.GetRequiredService<ICommunicationDispatcher>();
                await dispatcher.DispatchBatchAsync(cancellationToken: stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "El despachador de mensajes no completó el lote");
            }
        }
    }
}
