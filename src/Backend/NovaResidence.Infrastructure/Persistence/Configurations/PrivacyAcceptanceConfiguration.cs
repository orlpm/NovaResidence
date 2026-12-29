using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using NovaResidence.Domain.Entities.Authentication;

namespace NovaResidence.Infrastructure.Persistence.Configurations;

public class PrivacyAcceptanceConfiguration : IEntityTypeConfiguration<PrivacyAcceptance>
{
    public void Configure(EntityTypeBuilder<PrivacyAcceptance> builder)
    {
        builder.ToTable("PrivacyAcceptances", "auth");

        builder.HasKey(item => item.Id);
        builder.Property(item => item.Id).ValueGeneratedNever();

        builder.Property(item => item.NoticeKey).IsRequired().HasMaxLength(64);
        builder.Property(item => item.Audience).IsRequired().HasMaxLength(64);
        builder.Property(item => item.Version).IsRequired().HasMaxLength(32);
        builder.Property(item => item.ContentHash).IsRequired().HasMaxLength(64);
        builder.Property(item => item.SignerName).IsRequired().HasMaxLength(PrivacyAcceptance.SignerNameMaxLength);
        builder.Property(item => item.UserRole).IsRequired().HasMaxLength(32);
        builder.Property(item => item.Channel).IsRequired().HasMaxLength(16);
        builder.Property(item => item.IpAddress).HasMaxLength(64);
        builder.Property(item => item.UserAgent).HasMaxLength(PrivacyAcceptance.UserAgentMaxLength);

        builder.HasIndex(item => new { item.UserId, item.NoticeKey, item.Version }).IsUnique();
    }
}
