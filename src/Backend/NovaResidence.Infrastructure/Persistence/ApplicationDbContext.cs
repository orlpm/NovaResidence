using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Entities.Authentication;
using NovaResidence.Domain.Entities.Condominiums;
using NovaResidence.Domain.Entities.Incidents;
using NovaResidence.Domain.Entities.Billing;
using NovaResidence.Domain.Entities.Communications;
using NovaResidence.Domain.Entities.Notifications;
using NovaResidence.Domain.Entities.Subscriptions;
using NovaResidence.Domain.Entities.Localization;
using NovaResidence.Domain.Entities.Visits;
using NovaResidence.Domain.Entities.Maps;
using NovaResidence.Domain.Entities.Procedures;
using NovaResidence.Domain.Entities.Operations;
using System.Reflection;

// Aliases for disambiguation
using BillingPayment = NovaResidence.Domain.Entities.Billing.Payment;
using IncidentEntity = NovaResidence.Domain.Entities.Incidents.Incident;

namespace NovaResidence.Infrastructure.Persistence;

/// <summary>
/// Main database context using EF Core
/// Configured for SQL Server and Azure SQL Database
/// </summary>
public class ApplicationDbContext : DbContext, IApplicationDbContext
{
    public ApplicationDbContext(DbContextOptions<ApplicationDbContext> options)
        : base(options)
    {
    }

    // Authentication Module
    public DbSet<User> Users => Set<User>();
    public DbSet<Permission> Permissions => Set<Permission>();
    public DbSet<RolePermission> RolePermissions => Set<RolePermission>();
    public DbSet<UserPermission> UserPermissions => Set<UserPermission>();
    public DbSet<CondominiumRolePermission> CondominiumRolePermissions => Set<CondominiumRolePermission>();
    public DbSet<PrivacyAcceptance> PrivacyAcceptances => Set<PrivacyAcceptance>();

    // Condominium Module
    public DbSet<Condominium> Condominiums => Set<Condominium>();
    public DbSet<Building> Buildings => Set<Building>();
    public DbSet<Unit> Units => Set<Unit>();
    public DbSet<CommonArea> CommonAreas => Set<CommonArea>();
    public DbSet<CommonAreaReservation> CommonAreaReservations => Set<CommonAreaReservation>();
    public DbSet<CondominiumCommonArea> CondominiumCommonAreas => Set<CondominiumCommonArea>();
    public DbSet<Resident> Residents => Set<Resident>();
    public DbSet<GeoCountry> GeoCountries => Set<GeoCountry>();
    public DbSet<GeoState> GeoStates => Set<GeoState>();
    public DbSet<Amenity> Amenities => Set<Amenity>();
    public DbSet<Reservation> Reservations => Set<Reservation>();
    public DbSet<CondominiumMap> CondominiumMaps => Set<CondominiumMap>();
    public DbSet<CondominiumMapMarker> CondominiumMapMarkers => Set<CondominiumMapMarker>();
    
    // Incidents Module
    public DbSet<IncidentEntity> Incidents => Set<IncidentEntity>();
    public DbSet<IncidentComment> IncidentComments => Set<IncidentComment>();
    public DbSet<IncidentAttachment> IncidentAttachments => Set<IncidentAttachment>();
    
    // Billing Module
    public DbSet<Charge> Charges => Set<Charge>();
    public DbSet<BillingPayment> Payments => Set<BillingPayment>();
    public DbSet<Invoice> Invoices => Set<Invoice>();
    public DbSet<FeeConfiguration> FeeConfigurations => Set<FeeConfiguration>();
    
    // Communications Module
    public DbSet<Announcement> Announcements => Set<Announcement>();
    public DbSet<AnnouncementAttachment> AnnouncementAttachments => Set<AnnouncementAttachment>();
    public DbSet<AnnouncementRecipient> AnnouncementRecipients => Set<AnnouncementRecipient>();
    public DbSet<Poll> Polls => Set<Poll>();
    public DbSet<PollOption> PollOptions => Set<PollOption>();
    public DbSet<PollVote> PollVotes => Set<PollVote>();
    public DbSet<Meeting> Meetings => Set<Meeting>();
    public DbSet<MeetingAttendee> MeetingAttendees => Set<MeetingAttendee>();
    public DbSet<ForumPost> ForumPosts => Set<ForumPost>();
    public DbSet<ForumComment> ForumComments => Set<ForumComment>();
    public DbSet<ForumPostAttachment> ForumPostAttachments => Set<ForumPostAttachment>();
    
    // Visits Module
    public DbSet<Visit> Visits => Set<Visit>();

    // Procedures Module
    public DbSet<ResidentProcedure> ResidentProcedures => Set<ResidentProcedure>();
    public DbSet<ProcedureTemplate> ProcedureTemplates => Set<ProcedureTemplate>();
    
    // Notifications Module
    public DbSet<Notification> Notifications => Set<Notification>();
    public DbSet<PushDevice> PushDevices => Set<PushDevice>();
    public DbSet<CommunicationOutbox> CommunicationOutbox => Set<CommunicationOutbox>();
    public DbSet<WhatsappMonthlyQuota> WhatsappMonthlyQuotas => Set<WhatsappMonthlyQuota>();
    public DbSet<WhatsappSession> WhatsappSessions => Set<WhatsappSession>();
    public DbSet<WhatsappIncomingMessage> WhatsappIncomingMessages => Set<WhatsappIncomingMessage>();
    public DbSet<WhatsappConsent> WhatsappConsents => Set<WhatsappConsent>();
    public DbSet<CommunicationSweep> CommunicationSweeps => Set<CommunicationSweep>();
    public DbSet<ProviderAppointment> ProviderAppointments => Set<ProviderAppointment>();
    public DbSet<CondominiumDocument> CondominiumDocuments => Set<CondominiumDocument>();
    public DbSet<CondominiumAreaReservation> CondominiumAreaReservations => Set<CondominiumAreaReservation>();
    public DbSet<PackageDelivery> PackageDeliveries => Set<PackageDelivery>();
    public DbSet<ParkingSpot> ParkingSpots => Set<ParkingSpot>();
    public DbSet<ResidentVehicle> ResidentVehicles => Set<ResidentVehicle>();
    public DbSet<SecurityRound> SecurityRounds => Set<SecurityRound>();
    
    // Subscriptions Module
    public DbSet<SubscriptionPlan> SubscriptionPlans => Set<SubscriptionPlan>();
    public DbSet<Subscription> Subscriptions => Set<Subscription>();
    public DbSet<SubscriptionPayment> SubscriptionPayments => Set<SubscriptionPayment>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        // Apply all configurations from the assembly
        modelBuilder.ApplyConfigurationsFromAssembly(Assembly.GetExecutingAssembly());

        // Global query filters for soft delete
        modelBuilder.Entity<User>().HasQueryFilter(u => !u.IsDeleted);
        modelBuilder.Entity<Condominium>().HasQueryFilter(c => !c.IsDeleted);
        modelBuilder.Entity<Building>().HasQueryFilter(b => !b.IsDeleted);
        modelBuilder.Entity<Unit>().HasQueryFilter(u => !u.IsDeleted);
        modelBuilder.Entity<CommonArea>().HasQueryFilter(ca => !ca.IsDeleted);
        modelBuilder.Entity<CommonAreaReservation>().HasQueryFilter(r => !r.IsDeleted);
        modelBuilder.Entity<CondominiumCommonArea>().HasQueryFilter(ca => !ca.IsDeleted);
        modelBuilder.Entity<Resident>().HasQueryFilter(r => !r.IsDeleted);
        modelBuilder.Entity<GeoCountry>().HasQueryFilter(c => !c.IsDeleted);
        modelBuilder.Entity<GeoState>().HasQueryFilter(s => !s.IsDeleted);
        modelBuilder.Entity<Amenity>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<Reservation>().HasQueryFilter(r => !r.IsDeleted);
        modelBuilder.Entity<CondominiumMap>().HasQueryFilter(m => !m.IsDeleted);
        modelBuilder.Entity<CondominiumMapMarker>().HasQueryFilter(mm => !mm.IsDeleted);
        
        // Incidents query filters
        modelBuilder.Entity<IncidentEntity>().HasQueryFilter(i => !i.IsDeleted);
        modelBuilder.Entity<IncidentComment>().HasQueryFilter(ic => !ic.IsDeleted);
        modelBuilder.Entity<IncidentAttachment>().HasQueryFilter(ia => !ia.IsDeleted);
        
        // Billing query filters
        modelBuilder.Entity<Charge>().HasQueryFilter(c => !c.IsDeleted);
        modelBuilder.Entity<BillingPayment>().HasQueryFilter(p => !p.IsDeleted);
        modelBuilder.Entity<Invoice>().HasQueryFilter(i => !i.IsDeleted);
        modelBuilder.Entity<FeeConfiguration>().HasQueryFilter(fc => !fc.IsDeleted);
        
        // Subscriptions query filters
        modelBuilder.Entity<SubscriptionPlan>().HasQueryFilter(sp => !sp.IsDeleted);
        modelBuilder.Entity<Subscription>().HasQueryFilter(s => !s.IsDeleted);
        modelBuilder.Entity<SubscriptionPayment>().HasQueryFilter(sp => !sp.IsDeleted);
        
        // Visits query filters
        modelBuilder.Entity<Visit>().HasQueryFilter(v => !v.IsDeleted);

        // Procedures query filters
        modelBuilder.Entity<ResidentProcedure>().HasQueryFilter(p => !p.IsDeleted);
        modelBuilder.Entity<ProcedureTemplate>().HasQueryFilter(p => !p.IsDeleted);
        
        // Communications query filters
        modelBuilder.Entity<Announcement>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<AnnouncementAttachment>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<AnnouncementRecipient>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<Poll>().HasQueryFilter(p => !p.IsDeleted);
        modelBuilder.Entity<PollOption>().HasQueryFilter(o => !o.IsDeleted);
        modelBuilder.Entity<PollVote>().HasQueryFilter(v => !v.IsDeleted);
        modelBuilder.Entity<Meeting>().HasQueryFilter(m => !m.IsDeleted);
        modelBuilder.Entity<MeetingAttendee>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<ForumPost>().HasQueryFilter(f => !f.IsDeleted);
        modelBuilder.Entity<ForumComment>().HasQueryFilter(c => !c.IsDeleted);
        modelBuilder.Entity<ForumPostAttachment>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<ProviderAppointment>().HasQueryFilter(a => !a.IsDeleted);
        modelBuilder.Entity<CondominiumDocument>().HasQueryFilter(d => !d.IsDeleted);
        modelBuilder.Entity<CondominiumAreaReservation>().HasQueryFilter(r => !r.IsDeleted);
        modelBuilder.Entity<PackageDelivery>().HasQueryFilter(p => !p.IsDeleted);
        modelBuilder.Entity<ParkingSpot>().HasQueryFilter(p => !p.IsDeleted);
        modelBuilder.Entity<ResidentVehicle>().HasQueryFilter(v => !v.IsDeleted);
        modelBuilder.Entity<SecurityRound>().HasQueryFilter(r => !r.IsDeleted);
    }

    public override async Task<int> SaveChangesAsync(CancellationToken cancellationToken = default)
    {
        // Handle auditing fields
        foreach (var entry in ChangeTracker.Entries<BaseEntity>())
        {
            switch (entry.State)
            {
                case EntityState.Added:
                    entry.Entity.CreatedAt = DateTime.UtcNow;
                    // TODO: Set CreatedBy from current user context
                    break;

                case EntityState.Modified:
                    entry.Entity.UpdatedAt = DateTime.UtcNow;
                    // TODO: Set UpdatedBy from current user context
                    break;

                case EntityState.Deleted:
                    entry.State = EntityState.Modified;
                    entry.Entity.IsDeleted = true;
                    entry.Entity.DeletedAt = DateTime.UtcNow;
                    // TODO: Set DeletedBy from current user context
                    break;
            }
        }

        // Dispatch domain events
        var domainEvents = ChangeTracker.Entries<BaseEntity>()
            .Select(e => e.Entity)
            .Where(e => e.DomainEvents.Any())
            .SelectMany(e => e.DomainEvents)
            .ToList();

        var queuedMessage = ChangeTracker.Entries<CommunicationOutbox>()
            .Any(entry => entry.State is EntityState.Added or EntityState.Modified
                && entry.Entity.Status == OutboxStatuses.Pending);

        var result = await base.SaveChangesAsync(cancellationToken);

        if (queuedMessage)
            Services.Whatsapp.CommunicationDispatchSignal.Notify();

        // Clear domain events after saving
        foreach (var entity in ChangeTracker.Entries<BaseEntity>().Select(e => e.Entity))
        {
            entity.ClearDomainEvents();
        }

        // TODO: Publish domain events to event bus

        return result;
    }
}
