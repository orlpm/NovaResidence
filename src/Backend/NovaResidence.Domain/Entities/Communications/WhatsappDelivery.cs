namespace NovaResidence.Domain.Entities.Communications;

public static class OutboxChannels
{
    public const string Whatsapp = "whatsapp";
    public const string Push = "push";
    public const string Email = "email";
}

public static class OutboxStatuses
{
    public const string Pending = "Pending";
    public const string Processing = "Processing";
    public const string Sent = "Sent";
    public const string Failed = "Failed";
    public const string Dead = "Dead";
    public const string Rerouted = "Rerouted";
}

public static class WhatsappLineKinds
{
    public const string Condo = "condo";
    public const string Platform = "platform";
}

public static class WhatsappProviders
{
    public const string PilotQr = "PilotQr";
    public const string MetaCloud = "MetaCloud";
}

public static class WhatsappSessionStatuses
{
    public const string Connected = "Connected";
    public const string Revoked = "Revoked";
}

public static class WhatsappTemplates
{
    public const string CobranzaVencida = "cobranza_vencida";
    public const string BloqueoAmenidades = "bloqueo_amenidades";
    public const string CorteServicio = "corte_servicio";
    public const string AvisoPlataforma = "aviso_plataforma";

    public static readonly string[] CondoTemplates =
    [
        CobranzaVencida,
        BloqueoAmenidades,
        CorteServicio
    ];

    public static bool IsCondoTemplate(string? name) =>
        CondoTemplates.Contains(name, StringComparer.Ordinal);
}

public static class WhatsappNoticeCodes
{
    public const string SuscripcionPorVencer = "suscripcion_por_vencer";
    public const string SuscripcionVencida = "suscripcion_vencida";
    public const string CuentaLista = "cuenta_lista";

    public static bool TryPhrase(string? code, out string phrase)
    {
        phrase = code switch
        {
            SuscripcionPorVencer => "Tu suscripcion vence pronto",
            SuscripcionVencida => "Tu suscripcion esta vencida",
            CuentaLista => "Tu cuenta ya esta lista",
            _ => string.Empty
        };
        return phrase.Length > 0;
    }
}

public static class WhatsappConsentScopes
{
    public const string Resident = "resident";
    public const string Platform = "platform";
}

/// <summary>
/// One outbound attempt. The HTTP call to Meta, Brevo or Expo happens later, from this row.
/// </summary>
public class CommunicationOutbox
{
    public Guid Id { get; private set; }
    public Guid CondominiumId { get; private set; }
    public Guid? UserId { get; private set; }
    public string Channel { get; private set; } = string.Empty;
    public string? TemplateName { get; private set; }
    public string PayloadJson { get; private set; } = "{}";
    public string Status { get; private set; } = OutboxStatuses.Pending;
    public int RetryCount { get; private set; }
    public DateTime ScheduledAt { get; private set; }
    public DateTime? LockedUntil { get; private set; }
    public DateTime? ProcessedAt { get; private set; }
    public string? ProviderMessageId { get; private set; }
    public string? ProviderStatus { get; private set; }
    public Guid? ParentOutboxId { get; private set; }
    public string? DedupKey { get; private set; }
    public string LineKind { get; private set; } = WhatsappLineKinds.Condo;
    public DateTime CreatedAt { get; private set; }

    private CommunicationOutbox() { }

    public static CommunicationOutbox Queue(
        Guid condominiumId,
        Guid? userId,
        string channel,
        string? templateName,
        string payloadJson,
        DateTime scheduledAt,
        string lineKind,
        string? dedupKey,
        Guid? parentOutboxId = null,
        string status = OutboxStatuses.Pending)
    {
        return new CommunicationOutbox
        {
            Id = Guid.NewGuid(),
            CondominiumId = condominiumId,
            UserId = userId,
            Channel = channel,
            TemplateName = templateName,
            PayloadJson = payloadJson,
            Status = status,
            ScheduledAt = scheduledAt,
            ParentOutboxId = parentOutboxId,
            DedupKey = dedupKey,
            LineKind = lineKind,
            CreatedAt = DateTime.UtcNow
        };
    }

    public void MarkSent(string providerMessageId)
    {
        Status = OutboxStatuses.Sent;
        ProviderMessageId = providerMessageId;
        ProviderStatus = "sent";
        ProcessedAt = DateTime.UtcNow;
        LockedUntil = null;
    }

    public void RecordProviderStatus(string providerStatus)
    {
        ProviderStatus = providerStatus;
        if (providerStatus is "sent" or "delivered" or "read")
        {
            Status = OutboxStatuses.Sent;
            ProcessedAt ??= DateTime.UtcNow;
            LockedUntil = null;
        }
    }

    public void ScheduleRetry(DateTime scheduledAt)
    {
        RetryCount++;
        Status = OutboxStatuses.Pending;
        ScheduledAt = scheduledAt;
        LockedUntil = null;
    }

    public void MarkDead()
    {
        Status = OutboxStatuses.Dead;
        ProcessedAt = DateTime.UtcNow;
        LockedUntil = null;
    }

    public void Release(DateTime scheduledAt)
    {
        Status = OutboxStatuses.Pending;
        ScheduledAt = scheduledAt;
        LockedUntil = null;
    }
}

public class WhatsappMonthlyQuota
{
    public Guid CondominiumId { get; private set; }
    public string YearMonth { get; private set; } = string.Empty;
    public int UsedCount { get; private set; }
    public int MaxLimit { get; private set; }

    private WhatsappMonthlyQuota() { }

    public static WhatsappMonthlyQuota Open(Guid condominiumId, string yearMonth, int maxLimit)
    {
        return new WhatsappMonthlyQuota
        {
            CondominiumId = condominiumId,
            YearMonth = yearMonth,
            UsedCount = 1,
            MaxLimit = maxLimit
        };
    }

    public bool TryReserve()
    {
        if (UsedCount >= MaxLimit)
            return false;
        UsedCount++;
        return true;
    }
}

public class WhatsappSession
{
    public Guid Id { get; private set; }
    public Guid CondominiumId { get; private set; }
    public string Provider { get; private set; } = WhatsappProviders.MetaCloud;
    public string WabaId { get; private set; } = string.Empty;
    public string PhoneNumberId { get; private set; } = string.Empty;
    public string DisplayPhone { get; private set; } = string.Empty;
    public string EncryptedAccessToken { get; private set; } = string.Empty;
    public string Status { get; private set; } = WhatsappSessionStatuses.Connected;
    public DateTime ConnectedAt { get; private set; }
    public DateTime? RevokedAt { get; private set; }

    private WhatsappSession() { }

    public static WhatsappSession Connect(
        Guid condominiumId,
        string wabaId,
        string phoneNumberId,
        string displayPhone,
        string encryptedAccessToken)
    {
        return new WhatsappSession
        {
            Id = Guid.NewGuid(),
            CondominiumId = condominiumId,
            Provider = WhatsappProviders.MetaCloud,
            WabaId = wabaId,
            PhoneNumberId = phoneNumberId,
            DisplayPhone = displayPhone,
            EncryptedAccessToken = encryptedAccessToken,
            Status = WhatsappSessionStatuses.Connected,
            ConnectedAt = DateTime.UtcNow
        };
    }

    public void Replace(string wabaId, string phoneNumberId, string displayPhone, string encryptedAccessToken)
    {
        Provider = WhatsappProviders.MetaCloud;
        WabaId = wabaId;
        PhoneNumberId = phoneNumberId;
        DisplayPhone = displayPhone;
        EncryptedAccessToken = encryptedAccessToken;
        Status = WhatsappSessionStatuses.Connected;
        ConnectedAt = DateTime.UtcNow;
        RevokedAt = null;
    }

    public void Revoke()
    {
        Status = WhatsappSessionStatuses.Revoked;
        EncryptedAccessToken = string.Empty;
        RevokedAt = DateTime.UtcNow;
    }
}

public class WhatsappIncomingMessage
{
    public Guid Id { get; private set; }
    public string ExternalMessageId { get; private set; } = string.Empty;
    public string FromE164 { get; private set; } = string.Empty;
    public Guid CondominiumId { get; private set; }
    public Guid? ResidentId { get; private set; }
    public Guid? UserId { get; private set; }
    public string Body { get; private set; } = string.Empty;
    public DateTime ReceivedAt { get; private set; }
    public DateTime? ProcessedAt { get; private set; }
    public string Effect { get; private set; } = string.Empty;

    private WhatsappIncomingMessage() { }

    public static WhatsappIncomingMessage Receive(
        string externalMessageId,
        string fromE164,
        Guid condominiumId,
        Guid? residentId,
        Guid? userId,
        string body)
    {
        return new WhatsappIncomingMessage
        {
            Id = Guid.NewGuid(),
            ExternalMessageId = externalMessageId,
            FromE164 = fromE164,
            CondominiumId = condominiumId,
            ResidentId = residentId,
            UserId = userId,
            Body = body,
            ReceivedAt = DateTime.UtcNow,
            Effect = "pendiente"
        };
    }

    public void Complete(string effect, Guid? residentId, Guid? userId)
    {
        Effect = effect;
        ResidentId = residentId;
        UserId = userId;
        ProcessedAt = DateTime.UtcNow;
    }
}

public class CommunicationSweep
{
    public Guid Id { get; private set; }
    public string DayKey { get; private set; } = string.Empty;
    public DateTime RanAt { get; private set; }

    private CommunicationSweep() { }

    public static CommunicationSweep Open(string dayKey)
    {
        return new CommunicationSweep
        {
            Id = Guid.NewGuid(),
            DayKey = dayKey,
            RanAt = DateTime.UtcNow
        };
    }
}

public class WhatsappConsent
{
    public Guid Id { get; private set; }
    public Guid CondominiumId { get; private set; }
    public Guid UserId { get; private set; }
    public Guid? ResidentId { get; private set; }
    public string PhoneE164 { get; private set; } = string.Empty;
    public string Scope { get; private set; } = WhatsappConsentScopes.Resident;
    public string Source { get; private set; } = string.Empty;
    public DateTime AcceptedAt { get; private set; }
    public DateTime? RevokedAt { get; private set; }

    private WhatsappConsent() { }

    public static WhatsappConsent Accept(
        Guid condominiumId,
        Guid userId,
        Guid? residentId,
        string phoneE164,
        string scope,
        string source)
    {
        return new WhatsappConsent
        {
            Id = Guid.NewGuid(),
            CondominiumId = condominiumId,
            UserId = userId,
            ResidentId = residentId,
            PhoneE164 = phoneE164,
            Scope = scope,
            Source = source,
            AcceptedAt = DateTime.UtcNow
        };
    }

    public bool IsActive => RevokedAt == null;

    public void Revoke()
    {
        RevokedAt = DateTime.UtcNow;
    }
}
