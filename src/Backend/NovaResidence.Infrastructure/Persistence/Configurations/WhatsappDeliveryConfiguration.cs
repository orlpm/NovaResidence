using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using NovaResidence.Domain.Entities.Communications;

namespace NovaResidence.Infrastructure.Persistence.Configurations;

public class CommunicationSweepConfiguration : IEntityTypeConfiguration<CommunicationSweep>
{
    public void Configure(EntityTypeBuilder<CommunicationSweep> builder)
    {
        builder.ToTable("CommunicationSweeps", "ops");
        builder.HasKey(row => row.Id);
        builder.Property(row => row.DayKey).HasMaxLength(10).IsRequired();
        builder.HasIndex(row => row.DayKey).IsUnique();
    }
}

public class CommunicationOutboxConfiguration : IEntityTypeConfiguration<CommunicationOutbox>
{
    public void Configure(EntityTypeBuilder<CommunicationOutbox> builder)
    {
        builder.ToTable("CommunicationOutbox", "ops");
        builder.HasKey(row => row.Id);
        builder.Property(row => row.Channel).HasMaxLength(16).IsRequired();
        builder.Property(row => row.TemplateName).HasMaxLength(64);
        builder.Property(row => row.PayloadJson).IsRequired();
        builder.Property(row => row.Status).HasMaxLength(16).IsRequired();
        builder.Property(row => row.ProviderMessageId).HasMaxLength(128);
        builder.Property(row => row.ProviderStatus).HasMaxLength(16);
        builder.Property(row => row.DedupKey).HasMaxLength(160);
        builder.Property(row => row.LineKind).HasMaxLength(16).IsRequired();
        builder.HasIndex(row => new { row.Status, row.ScheduledAt });
        builder.HasIndex(row => row.ProviderMessageId);
        builder.HasIndex(row => new { row.CondominiumId, row.DedupKey, row.CreatedAt });
    }
}

public class WhatsappMonthlyQuotaConfiguration : IEntityTypeConfiguration<WhatsappMonthlyQuota>
{
    public void Configure(EntityTypeBuilder<WhatsappMonthlyQuota> builder)
    {
        builder.ToTable("WhatsappMonthlyQuotas", "ops");
        builder.HasKey(row => new { row.CondominiumId, row.YearMonth });
        builder.Property(row => row.YearMonth).HasMaxLength(7).IsRequired();
    }
}

public class WhatsappSessionConfiguration : IEntityTypeConfiguration<WhatsappSession>
{
    public void Configure(EntityTypeBuilder<WhatsappSession> builder)
    {
        builder.ToTable("WhatsappSessions", "ops");
        builder.HasKey(row => row.Id);
        builder.Property(row => row.Provider).HasMaxLength(16).IsRequired();
        builder.Property(row => row.WabaId).HasMaxLength(32).IsRequired();
        builder.Property(row => row.PhoneNumberId).HasMaxLength(32).IsRequired();
        builder.Property(row => row.DisplayPhone).HasMaxLength(20).IsRequired();
        builder.Property(row => row.EncryptedAccessToken).HasMaxLength(4000).IsRequired();
        builder.Property(row => row.Status).HasMaxLength(16).IsRequired();
        builder.HasIndex(row => row.CondominiumId).IsUnique();
        builder.HasIndex(row => row.PhoneNumberId).IsUnique();
    }
}

public class WhatsappIncomingMessageConfiguration : IEntityTypeConfiguration<WhatsappIncomingMessage>
{
    public void Configure(EntityTypeBuilder<WhatsappIncomingMessage> builder)
    {
        builder.ToTable("WhatsappIncomingMessages", "ops");
        builder.HasKey(row => row.Id);
        builder.Property(row => row.ExternalMessageId).HasMaxLength(128).IsRequired();
        builder.Property(row => row.FromE164).HasMaxLength(20).IsRequired();
        builder.Property(row => row.Body).HasMaxLength(1000).IsRequired();
        builder.Property(row => row.Effect).HasMaxLength(32).IsRequired();
        builder.HasIndex(row => row.ExternalMessageId).IsUnique();
    }
}

public class WhatsappConsentConfiguration : IEntityTypeConfiguration<WhatsappConsent>
{
    public void Configure(EntityTypeBuilder<WhatsappConsent> builder)
    {
        builder.ToTable("WhatsappConsents", "ops");
        builder.HasKey(row => row.Id);
        builder.Property(row => row.PhoneE164).HasMaxLength(20).IsRequired();
        builder.Property(row => row.Scope).HasMaxLength(16).IsRequired();
        builder.Property(row => row.Source).HasMaxLength(32).IsRequired();
        builder.HasIndex(row => new { row.CondominiumId, row.UserId, row.Scope });
    }
}
