using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Infrastructure.Persistence;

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
        var busy = TimeSpan.FromSeconds(Math.Clamp(_configuration.GetValue("WhatsApp:DispatchIntervalSeconds", 5), 5, 10));
        // Longer than the database auto-suspend window, so an empty outbox lets it sleep.
        var idle = TimeSpan.FromMinutes(Math.Clamp(_configuration.GetValue("WhatsApp:DispatchIdleMinutes", 30), 1, 240));
        var wait = busy;

        try
        {
            while (!stoppingToken.IsCancellationRequested)
            {
                if (await CommunicationDispatchSignal.WaitAsync(wait, stoppingToken))
                    await Task.Delay(TimeSpan.FromSeconds(1), stoppingToken);

                try
                {
                    using var scope = _scopes.CreateScope();
                    var dispatcher = scope.ServiceProvider.GetRequiredService<ICommunicationDispatcher>();
                    var processed = await dispatcher.DispatchBatchAsync(cancellationToken: stoppingToken);
                    if (processed > 0)
                    {
                        wait = busy;
                        continue;
                    }

                    var context = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
                    wait = await NextWaitAsync(context, busy, idle, stoppingToken);
                }
                catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
                {
                    break;
                }
                catch (Exception ex)
                {
                    _logger.LogWarning(ex, "El despachador de mensajes no completó el lote");
                    wait = TimeSpan.FromMinutes(1);
                }
            }
        }
        catch (OperationCanceledException) when (stoppingToken.IsCancellationRequested)
        {
        }
    }

    private static async Task<TimeSpan> NextWaitAsync(
        ApplicationDbContext context,
        TimeSpan busy,
        TimeSpan idle,
        CancellationToken cancellationToken)
    {
        var next = await context.CommunicationOutbox
            .AsNoTracking()
            .Where(row => row.Status == OutboxStatuses.Pending
                || (row.Status == OutboxStatuses.Processing && row.LockedUntil != null))
            .Select(row => (DateTime?)(row.Status == OutboxStatuses.Processing ? row.LockedUntil : row.ScheduledAt))
            .MinAsync(cancellationToken);

        if (next == null)
            return idle;

        var due = next.Value.Kind == DateTimeKind.Local ? next.Value.ToUniversalTime() : next.Value;
        var delay = due - DateTime.UtcNow;
        if (delay <= busy)
            return busy;
        return delay < idle ? delay : idle;
    }
}
