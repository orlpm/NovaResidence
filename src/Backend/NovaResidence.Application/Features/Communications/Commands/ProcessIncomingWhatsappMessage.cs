using System.Globalization;
using System.Text.Json;
using Mediator;
using Ardalis.Result;
using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Entities.Notifications;
using NovaResidence.Domain.Enums;

namespace NovaResidence.Application.Features.Communications.Commands;

public record ProcessIncomingWhatsappMessageCommand(Guid IncomingMessageId) : IRequest<Result<string>>;

public class ProcessIncomingWhatsappMessageCommandHandler
    : IRequestHandler<ProcessIncomingWhatsappMessageCommand, Result<string>>
{
    private readonly IApplicationDbContext _context;
    private readonly IOperationalNotifier _notifier;

    public ProcessIncomingWhatsappMessageCommandHandler(IApplicationDbContext context, IOperationalNotifier notifier)
    {
        _context = context;
        _notifier = notifier;
    }

    public async ValueTask<Result<string>> Handle(
        ProcessIncomingWhatsappMessageCommand request,
        CancellationToken cancellationToken)
    {
        var incoming = await _context.WhatsappIncomingMessages
            .FirstOrDefaultAsync(message => message.Id == request.IncomingMessageId, cancellationToken);
        if (incoming == null)
            return Result<string>.NotFound();
        if (incoming.ProcessedAt != null)
            return Result<string>.Success(incoming.Effect);

        var command = incoming.Body.Trim();
        var normalized = command.ToUpperInvariant();
        var effect = "guardado";

        var resident = incoming.ResidentId == null
            ? null
            : await _context.Residents.FirstOrDefaultAsync(item => item.Id == incoming.ResidentId, cancellationToken);

        if (normalized is "BAJA" or "STOP")
        {
            var consents = await _context.WhatsappConsents
                .Where(item => item.CondominiumId == incoming.CondominiumId
                    && item.UserId == incoming.UserId
                    && item.Scope == WhatsappConsentScopes.Resident
                    && item.RevokedAt == null)
                .ToListAsync(cancellationToken);
            foreach (var consent in consents)
                consent.Revoke();
            effect = "baja";
            await NotifyAdminsAsync(incoming.CondominiumId, "WhatsApp apagado", "Un residente apagó los avisos de WhatsApp.", cancellationToken);
        }
        else if (normalized == "CONFIRMO" && resident != null)
        {
            var meetingIds = await _context.Meetings
                .Where(meeting => meeting.CondominiumId == incoming.CondominiumId
                    && (meeting.Status == MeetingStatus.Scheduled || meeting.Status == MeetingStatus.InProgress))
                .Select(meeting => meeting.Id)
                .ToListAsync(cancellationToken);
            var attendee = await _context.MeetingAttendees
                .Where(item => item.ResidentId == resident.Id
                    && item.Status == AttendeeStatus.Invited
                    && meetingIds.Contains(item.MeetingId))
                .OrderByDescending(item => item.CreatedAt)
                .FirstOrDefaultAsync(cancellationToken);
            if (attendee != null)
            {
                attendee.Confirm();
                effect = "asistencia_confirmada";
            }
            await NotifyAdminsAsync(incoming.CondominiumId, "Asistencia por WhatsApp", "Un residente confirmó asistencia.", cancellationToken);
        }
        else if (normalized == "AUTORIZO" && resident?.UserId != null)
        {
            var visit = await _context.Visits
                .Where(item => item.CondominiumId == incoming.CondominiumId
                    && item.UnitId == resident.UnitId
                    && item.Status == VisitStatus.Pending)
                .OrderByDescending(item => item.CreatedAt)
                .FirstOrDefaultAsync(cancellationToken);
            if (visit != null)
            {
                visit.Approve(resident.UserId.Value);
                effect = "visita_autorizada";
            }
            await NotifyAdminsAsync(incoming.CondominiumId, "Visita por WhatsApp", "Un residente autorizó una visita.", cancellationToken);
        }
        else if (normalized == "PAGADO")
        {
            effect = "pagado_sin_liquidar";
            await NotifyAdminsAsync(
                incoming.CondominiumId,
                "Aviso de pago por WhatsApp",
                "Un residente escribió PAGADO. El cargo no se liquidó.",
                cancellationToken);
        }
        else
        {
            await NotifyAdminsAsync(incoming.CondominiumId, "Mensaje de WhatsApp", "Un residente respondió por WhatsApp.", cancellationToken);
        }

        incoming.Complete(effect, resident?.Id ?? incoming.ResidentId, resident?.UserId ?? incoming.UserId);
        await _context.SaveChangesAsync(cancellationToken);
        return Result<string>.Success(effect);
    }

    private Task NotifyAdminsAsync(Guid condominiumId, string title, string message, CancellationToken cancellationToken)
    {
        return _notifier.NotifyRoleAsync(
            condominiumId,
            UserRole.CondominiumAdmin,
            NotificationType.General,
            title,
            message,
            "WhatsappIncoming",
            null,
            "/admin",
            cancellationToken);
    }
}

public static class WhatsappQuietHours
{
    public static bool IsOpenHours(DateTime utcNow) => NextSendUtc(utcNow) <= utcNow;

    public static DateTime LocalNow(DateTime utcNow) =>
        TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), MexicoZone());

    public static DateTime NextSendUtc(DateTime utcNow)
    {
        var zone = MexicoZone();
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), zone);
        if (local.Hour is >= 8 and < 21)
            return utcNow;

        var day = local.Hour >= 21 ? local.Date.AddDays(1) : local.Date;
        var morning = DateTime.SpecifyKind(day.AddHours(8), DateTimeKind.Unspecified);
        return TimeZoneInfo.ConvertTimeToUtc(morning, zone);
    }

    public static string YearMonth(DateTime utcNow)
    {
        var local = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcNow, DateTimeKind.Utc), MexicoZone());
        return local.ToString("yyyy-MM", CultureInfo.InvariantCulture);
    }

    private static TimeZoneInfo MexicoZone()
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById("America/Mexico_City");
        }
        catch (TimeZoneNotFoundException)
        {
            return TimeZoneInfo.FindSystemTimeZoneById("Central Standard Time (Mexico)");
        }
    }
}

public static class WhatsappPayload
{
    public static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    public static string Write(WhatsappPayloadBody body) => JsonSerializer.Serialize(body, Json);

    public static WhatsappPayloadBody Read(string json) =>
        JsonSerializer.Deserialize<WhatsappPayloadBody>(json, Json) ?? new WhatsappPayloadBody();
}

public sealed class WhatsappPayloadBody
{
    public string ToE164 { get; set; } = string.Empty;
    public string[] Parameters { get; set; } = [];
    public string? Title { get; set; }
    public string? Message { get; set; }
    public string? Email { get; set; }
    public string? ActionUrl { get; set; }
    public Guid? ChargeId { get; set; }
}
