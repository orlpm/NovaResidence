using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using NovaResidence.Application.Common.Interfaces;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public sealed class CommunicationSweepWorker : BackgroundService
{
    private readonly IServiceScopeFactory _scopes;
    private readonly ILogger<CommunicationSweepWorker> _logger;

    public CommunicationSweepWorker(IServiceScopeFactory scopes, ILogger<CommunicationSweepWorker> logger)
    {
        _scopes = scopes;
        _logger = logger;
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromMinutes(15));
        while (await timer.WaitForNextTickAsync(stoppingToken))
        {
            try
            {
                using var scope = _scopes.CreateScope();
                var sweep = scope.ServiceProvider.GetRequiredService<ICommunicationSweep>();
                await sweep.RunAsync(force: false, stoppingToken);
            }
            catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
            {
                break;
            }
            catch (Exception ex)
            {
                _logger.LogWarning(ex, "El barrido diario de avisos no se completó");
            }
        }
    }
}
