using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Metadata.Builders;
using NovaResidence.Domain.Entities.Notifications;

namespace NovaResidence.Infrastructure.Persistence.Configurations;

public class PushDeviceConfiguration : IEntityTypeConfiguration<PushDevice>
{
    public void Configure(EntityTypeBuilder<PushDevice> builder)
    {
        builder.ToTable("PushDevices", "auth");

        builder.HasKey(device => device.Id);

        builder.Property(device => device.Platform).IsRequired().HasMaxLength(16);
        builder.Property(device => device.Provider).IsRequired().HasMaxLength(16);
        builder.Property(device => device.Token).IsRequired().HasMaxLength(PushDevice.TokenMaxLength);
        builder.Property(device => device.P256dh).HasMaxLength(200);
        builder.Property(device => device.AuthSecret).HasMaxLength(200);

        builder.HasIndex(device => device.Token).IsUnique();
        builder.HasIndex(device => device.UserId);
    }
}
