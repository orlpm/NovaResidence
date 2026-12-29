using Ardalis.GuardClauses;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Enums;

namespace NovaResidence.Domain.Entities.Condominiums;

/// <summary>
/// Represents a resident (owner or tenant) of a unit
/// Can be registered independently without a full user account
/// </summary>
public class Resident : BaseEntity
{
    public static readonly TimeSpan InvitationValidity = TimeSpan.FromDays(7);

    public Guid UnitId { get; private set; }
    public Unit? Unit { get; private set; }
    
    // Contact information - the core data we need
    public string FirstName { get; private set; } = string.Empty;
    public string LastName { get; private set; } = string.Empty;
    public string Email { get; private set; } = string.Empty;
    public string PhoneNumber { get; private set; } = string.Empty;
    
    // Type of resident
    public ResidentType Type { get; private set; }

    /// <summary>
    /// Owners always carry the maintenance fee. A tenant carries it only when
    /// the owner or the administration marked it at registration.
    /// </summary>
    public bool PaysMaintenanceFees { get; private set; }
    
    // Link to user account (optional - set when they register)
    public Guid? UserId { get; private set; }
    
    // Registration status
    public bool IsRegistered { get; private set; }
    public string? InvitationToken { get; private set; }
    public DateTime? InvitationSentAt { get; private set; }
    public DateTime? RegisteredAt { get; private set; }
    
    // Status
    public bool IsActive { get; private set; } = true;
    public DateTime? MoveInDate { get; private set; }
    public DateTime? MoveOutDate { get; private set; }

    private Resident() { } // EF Core

    public static Resident Create(
        Guid unitId,
        string firstName,
        string lastName,
        string email,
        string phoneNumber,
        ResidentType type)
    {
        Guard.Against.NullOrWhiteSpace(firstName, nameof(firstName));
        Guard.Against.NullOrWhiteSpace(lastName, nameof(lastName));
        Guard.Against.NullOrWhiteSpace(email, nameof(email));

        var resident = new Resident
        {
            UnitId = unitId,
            FirstName = firstName,
            LastName = lastName,
            Email = email.ToLowerInvariant(),
            PhoneNumber = phoneNumber ?? string.Empty,
            Type = type,
            PaysMaintenanceFees = type == ResidentType.Owner,
            IsActive = true,
            IsRegistered = false,
            MoveInDate = DateTime.UtcNow
        };

        return resident;
    }

    public string FullName => $"{FirstName} {LastName}";

    public bool HasActiveInvitation()
    {
        return !string.IsNullOrWhiteSpace(InvitationToken) && !IsRegistered && !IsInvitationExpired();
    }

    public bool IsInvitationExpired(DateTime? currentUtc = null)
    {
        if (string.IsNullOrWhiteSpace(InvitationToken) || !InvitationSentAt.HasValue)
        {
            return true;
        }

        var now = currentUtc ?? DateTime.UtcNow;
        return InvitationSentAt.Value.Add(InvitationValidity) < now;
    }

    public void Update(string firstName, string lastName, string email, string phoneNumber)
    {
        Guard.Against.NullOrWhiteSpace(firstName, nameof(firstName));
        Guard.Against.NullOrWhiteSpace(lastName, nameof(lastName));
        Guard.Against.NullOrWhiteSpace(email, nameof(email));

        FirstName = firstName;
        LastName = lastName;
        Email = email.ToLowerInvariant();
        PhoneNumber = phoneNumber ?? string.Empty;
    }

    public void GenerateInvitationToken()
    {
        InvitationToken = Guid.NewGuid().ToString("N");
        InvitationSentAt = DateTime.UtcNow;
    }

    public void MarkAsRegistered(Guid userId)
    {
        UserId = userId;
        IsRegistered = true;
        RegisteredAt = DateTime.UtcNow;
    }

    public void Deactivate(DateTime? moveOutDate = null)
    {
        IsActive = false;
        MoveOutDate = moveOutDate ?? DateTime.UtcNow;
    }

    public void Reactivate()
    {
        IsActive = true;
        MoveOutDate = null;
    }

    public void ChangeType(ResidentType newType)
    {
        Type = newType;
        if (newType != ResidentType.Tenant)
            PaysMaintenanceFees = newType == ResidentType.Owner;
    }

    public void SetPaysMaintenanceFees(bool pays)
    {
        PaysMaintenanceFees = Type == ResidentType.Owner || (Type == ResidentType.Tenant && pays);
    }

    /// <summary>
    /// Drops the person's name and contact data and unlinks the login.
    /// The unit keeps the resident row so charges and visits stay with the condominium.
    /// </summary>
    public void AnonymizeAfterAccountDeletion()
    {
        FirstName = "Residente";
        LastName = "eliminado";
        Email = $"deleted-{Id:N}@cuentas.invalid";
        PhoneNumber = string.Empty;
        UserId = null;
        IsRegistered = false;
        InvitationToken = null;
        InvitationSentAt = null;
        UpdatedAt = DateTime.UtcNow;
    }
}

/// <summary>
/// Type of resident
/// </summary>
public enum ResidentType
{
    Owner = 1,
    Tenant = 2,
    FamilyMember = 3,
    Authorized = 4 // Authorized person (e.g., employee, caretaker)
}
