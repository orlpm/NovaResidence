using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Application.Features.Communications.Commands;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Entities.Subscriptions;
using NovaResidence.Domain.Enums;
using NovaResidence.Infrastructure.Persistence;

namespace NovaResidence.Infrastructure.Services.Whatsapp;

public sealed class CommunicationSweepService : ICommunicationSweep
{
    private readonly ApplicationDbContext _context;
    private readonly ICommunicationOutboxService _outbox;

    public CommunicationSweepService(ApplicationDbContext context, ICommunicationOutboxService outbox)
    {
        _context = context;
        _outbox = outbox;
    }

    public async Task<CommunicationSweepResult> RunAsync(bool force, CancellationToken cancellationToken = default)
    {
        var now = DateTime.UtcNow;
        if (!force && !WhatsappQuietHours.IsOpenHours(now))
            return new CommunicationSweepResult(false, 0, 0, 0);

        if (!force && !await ClaimTodayAsync(now, cancellationToken))
            return new CommunicationSweepResult(true, 0, 0, 0);

        var queued = 0;
        var deduped = 0;
        var skipped = 0;

        var readyCondos = await (
            from session in _context.WhatsappSessions.AsNoTracking()
            join consent in _context.WhatsappConsents.AsNoTracking()
                on session.CondominiumId equals consent.CondominiumId
            where session.Status == WhatsappSessionStatuses.Connected
                && session.Provider == WhatsappProviders.MetaCloud
                && consent.Scope == WhatsappConsentScopes.Resident
                && consent.RevokedAt == null
            select session.CondominiumId).Distinct().ToListAsync(cancellationToken);

        var charges = readyCondos.Count == 0
            ? new List<(Guid Id, Guid CondominiumId)>()
            : (await _context.Charges
                .AsNoTracking()
                .Where(charge => readyCondos.Contains(charge.CondominiumId)
                    && charge.DueDate < now
                    && charge.Amount > charge.PaidAmount
                    && charge.Status != ChargeStatus.Paid
                    && charge.Status != ChargeStatus.Cancelled
                    && charge.Status != ChargeStatus.Forgiven)
                .OrderByDescending(charge => charge.DueDate)
                .Select(charge => new { charge.Id, charge.CondominiumId })
                .Take(300)
                .ToListAsync(cancellationToken))
                .Select(charge => (charge.Id, charge.CondominiumId))
                .ToList();

        foreach (var charge in charges)
        {
            var result = await _outbox.EnqueueCondoNoticeAsync(
                charge.CondominiumId,
                charge.Id,
                WhatsappTemplates.CobranzaVencida,
                allowFallback: false,
                cancellationToken);
            Count(result.Status, ref queued, ref deduped, ref skipped);
        }

        var today = WhatsappQuietHours.LocalNow(now).Date;
        var subscriptions = await _context.Subscriptions
            .AsNoTracking()
            .Where(item => item.Status != SubscriptionStatus.Cancelled)
            .Select(item => new SubscriptionRow(item.AdminUserId, item.Status, item.CurrentPeriodEnd, item.TrialEndDate))
            .ToListAsync(cancellationToken);

        foreach (var subscription in subscriptions)
        {
            var notice = NoticeFor(subscription, today);
            if (notice == null)
                continue;
            var condominiumId = await AdminCondominiumAsync(subscription.AdminUserId, cancellationToken);
            if (condominiumId == Guid.Empty)
            {
                skipped++;
                continue;
            }
            var result = await _outbox.EnqueuePlatformNoticeAsync(condominiumId, notice, allowFallback: false, cancellationToken);
            Count(result.Status, ref queued, ref deduped, ref skipped);
        }

        return new CommunicationSweepResult(false, queued, deduped, skipped);
    }

    private async Task<bool> ClaimTodayAsync(DateTime utcNow, CancellationToken cancellationToken)
    {
        var dayKey = WhatsappQuietHours.LocalNow(utcNow).ToString("yyyy-MM-dd");
        _context.CommunicationSweeps.Add(CommunicationSweep.Open(dayKey));
        try
        {
            await _context.SaveChangesAsync(cancellationToken);
            return true;
        }
        catch (DbUpdateException)
        {
            _context.ChangeTracker.Clear();
            return false;
        }
    }

    private async Task<Guid> AdminCondominiumAsync(Guid adminUserId, CancellationToken cancellationToken)
    {
        return await _context.Users
            .AsNoTracking()
            .Where(user => user.Id == adminUserId)
            .SelectMany(user => user.CondominiumRoles)
            .Where(role => role.Role == UserRole.CondominiumAdmin)
            .Select(role => role.CondominiumId)
            .FirstOrDefaultAsync(cancellationToken);
    }

    private static string? NoticeFor(SubscriptionRow subscription, DateTime today)
    {
        var end = subscription.Status == SubscriptionStatus.Trial && subscription.TrialEnd.HasValue
            ? subscription.TrialEnd.Value
            : subscription.PeriodEnd;
        var endDay = WhatsappQuietHours.LocalNow(DateTime.SpecifyKind(end, DateTimeKind.Utc)).Date;
        if (subscription.Status is SubscriptionStatus.PastDue or SubscriptionStatus.Expired or SubscriptionStatus.Suspended
            || endDay < today)
            return WhatsappNoticeCodes.SuscripcionVencida;
        if (endDay <= today.AddDays(7))
            return WhatsappNoticeCodes.SuscripcionPorVencer;
        return null;
    }

    private static void Count(string status, ref int queued, ref int deduped, ref int skipped)
    {
        if (status == "queued")
            queued++;
        else if (status == "deduped")
            deduped++;
        else
            skipped++;
    }

    private sealed record SubscriptionRow(Guid AdminUserId, SubscriptionStatus Status, DateTime PeriodEnd, DateTime? TrialEnd);
}
