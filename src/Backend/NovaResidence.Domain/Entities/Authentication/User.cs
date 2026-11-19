using Ardalis.GuardClauses;
using NovaResidence.Domain.Common;
using NovaResidence.Domain.Enums;

namespace NovaResidence.Domain.Entities.Authentication;

/// <summary>
/// Represents a user in the system (Auth Module)
/// Multi-tenant aware entity
/// </summary>
public class User : BaseEntity
{
    public string Email { get; private set; } = string.Empty;
    public string PasswordHash { get; private set; } = string.Empty;
    public string FirstName { get; private set; } = string.Empty;
    public string LastName { get; private set; } = string.Empty;
    public string? PhoneNumber { get; private set; }
    public bool IsEmailConfirmed { get; private set; }
    public bool IsActive { get; private set; } = true;
    public DateTime? LastLoginAt { get; private set; }
    public string? RefreshToken { get; private set; }
    public DateTime? RefreshTokenExpiryTime { get; private set; }
    public string? EmailConfirmationTokenHash { get; private set; }
    public DateTime? EmailConfirmationTokenExpiresAt { get; private set; }
    public string? PasswordResetTokenHash { get; private set; }
    public DateTime? PasswordResetTokenExpiresAt { get; private set; }
    public string DefaultRole { get; private set; } = "User"; // Admin, User, Resident
    
    // Multi-tenant: User can belong to multiple condominiums with different roles
    private readonly List<UserCondominiumRole> _condominiumRoles = new();
    public IReadOnlyCollection<UserCondominiumRole> CondominiumRoles => _condominiumRoles.AsReadOnly();

    private User() { } // EF Core

    public static User Create(string email, string passwordHash, string firstName, string lastName, string? phoneNumber = null, string? role = null)
    {
        Guard.Against.NullOrWhiteSpace(email, nameof(email));
        Guard.Against.NullOrWhiteSpace(passwordHash, nameof(passwordHash));
        Guard.Against.NullOrWhiteSpace(firstName, nameof(firstName));
        Guard.Against.NullOrWhiteSpace(lastName, nameof(lastName));

        var user = new User
        {
            Email = email.ToLowerInvariant(),
            PasswordHash = passwordHash,
            FirstName = firstName,
            LastName = lastName,
            PhoneNumber = phoneNumber,
            IsEmailConfirmed = false,
            IsActive = true,
            DefaultRole = role ?? "User"
        };

        return user;
    }

    public void UpdateProfile(string firstName, string lastName, string? phoneNumber)
    {
        FirstName = Guard.Against.NullOrWhiteSpace(firstName, nameof(firstName));
        LastName = Guard.Against.NullOrWhiteSpace(lastName, nameof(lastName));
        PhoneNumber = phoneNumber;
    }

    public void ConfirmEmail()
    {
        IsEmailConfirmed = true;
        EmailConfirmationTokenHash = null;
        EmailConfirmationTokenExpiresAt = null;
    }

    public void UpdateLastLogin()
    {
        LastLoginAt = DateTime.UtcNow;
    }

    public void SetRefreshToken(string refreshToken, DateTime expiryTime)
    {
        Guard.Against.NullOrWhiteSpace(refreshToken, nameof(refreshToken));
        RefreshToken = refreshToken;
        RefreshTokenExpiryTime = expiryTime;
    }

    public bool HasValidRefreshToken(string refreshToken, DateTime now)
    {
        return IsActive
            && !string.IsNullOrWhiteSpace(RefreshToken)
            && RefreshToken == refreshToken
            && RefreshTokenExpiryTime.HasValue
            && RefreshTokenExpiryTime.Value >= now;
    }

    public void ClearRefreshToken()
    {
        RefreshToken = null;
        RefreshTokenExpiryTime = null;
    }

    public void SetEmailConfirmationToken(string tokenHash, DateTime expiresAt)
    {
        Guard.Against.NullOrWhiteSpace(tokenHash, nameof(tokenHash));
        EmailConfirmationTokenHash = tokenHash;
        EmailConfirmationTokenExpiresAt = expiresAt;
    }

    public bool CanConfirmEmail(string tokenHash, DateTime now)
    {
        if (IsEmailConfirmed)
        {
            return true;
        }

        return !string.IsNullOrWhiteSpace(EmailConfirmationTokenHash)
            && EmailConfirmationTokenHash == tokenHash
            && EmailConfirmationTokenExpiresAt.HasValue
            && EmailConfirmationTokenExpiresAt.Value >= now;
    }

    public void ClearEmailConfirmationToken()
    {
        EmailConfirmationTokenHash = null;
        EmailConfirmationTokenExpiresAt = null;
    }

    public void AddCondominiumRole(Guid condominiumId, UserRole role, Guid? buildingId = null)
    {
        var existing = _condominiumRoles.FirstOrDefault(cr =>
            cr.CondominiumId == condominiumId
            && cr.Role == role
            && cr.BuildingId == buildingId);

        if (existing != null)
            return;

        // Same condo+role with a different building scope: update instead of duplicating.
        var sameRole = _condominiumRoles.FirstOrDefault(cr =>
            cr.CondominiumId == condominiumId && cr.Role == role);
        if (sameRole != null)
        {
            sameRole.SetBuildingId(buildingId);
            return;
        }

        _condominiumRoles.Add(new UserCondominiumRole(condominiumId, role, buildingId));
    }

    public void RemoveCondominiumRole(Guid condominiumId, UserRole role)
    {
        var roleToRemove = _condominiumRoles.FirstOrDefault(cr => cr.CondominiumId == condominiumId && cr.Role == role);
        if (roleToRemove != null)
        {
            _condominiumRoles.Remove(roleToRemove);
        }
    }

    public void SetCondominiumRoleBuilding(Guid condominiumId, UserRole role, Guid? buildingId)
    {
        var membership = _condominiumRoles.FirstOrDefault(cr =>
            cr.CondominiumId == condominiumId && cr.Role == role);
        membership?.SetBuildingId(buildingId);
    }

    public void UpdatePassword(string newPasswordHash)
    {
        Guard.Against.NullOrWhiteSpace(newPasswordHash, nameof(newPasswordHash));
        PasswordHash = newPasswordHash;
        ClearRefreshToken();
        PasswordResetTokenHash = null;
        PasswordResetTokenExpiresAt = null;
    }

    public void SetPasswordResetToken(string tokenHash, DateTime expiresAt)
    {
        Guard.Against.NullOrWhiteSpace(tokenHash, nameof(tokenHash));
        PasswordResetTokenHash = tokenHash;
        PasswordResetTokenExpiresAt = expiresAt;
    }

    public bool CanResetPassword(string tokenHash, DateTime now)
    {
        return !string.IsNullOrWhiteSpace(PasswordResetTokenHash)
            && PasswordResetTokenHash == tokenHash
            && PasswordResetTokenExpiresAt.HasValue
            && PasswordResetTokenExpiresAt.Value >= now;
    }

    public void ClearPasswordResetToken()
    {
        PasswordResetTokenHash = null;
        PasswordResetTokenExpiresAt = null;
    }

    public void SetDefaultRole(string role)
    {
        DefaultRole = Guard.Against.NullOrWhiteSpace(role, nameof(role));
    }

    public void Activate()
    {
        IsActive = true;
    }

    public void Deactivate()
    {
        IsActive = false;
    }

    /// <summary>
    /// Removes the person's identifiers and kills the session. The row stays so
    /// condominium history can keep pointing at a user id without a name or email.
    /// </summary>
    public void EraseForAccountDeletion(string anonymizedEmail, string unusablePasswordHash)
    {
        Guard.Against.NullOrWhiteSpace(anonymizedEmail, nameof(anonymizedEmail));
        Guard.Against.NullOrWhiteSpace(unusablePasswordHash, nameof(unusablePasswordHash));

        Email = anonymizedEmail;
        FirstName = "Cuenta";
        LastName = "eliminada";
        PhoneNumber = null;
        PasswordHash = unusablePasswordHash;
        IsActive = false;
        IsEmailConfirmed = false;
        ClearRefreshToken();
        ClearEmailConfirmationToken();
        ClearPasswordResetToken();
        IsDeleted = true;
        DeletedAt = DateTime.UtcNow;
        DeletedBy = Id.ToString();
        UpdatedAt = DateTime.UtcNow;
    }
}

/// <summary>
/// Value object representing user's role in a specific condominium.
/// BuildingId null = whole condominium; set = scoped to that tower/building.
/// </summary>
public class UserCondominiumRole
{
    public Guid CondominiumId { get; private set; }
    public Guid? BuildingId { get; private set; }
    public UserRole Role { get; private set; }
    public DateTime AssignedAt { get; private set; }

    private UserCondominiumRole() { } // EF Core

    public UserCondominiumRole(Guid condominiumId, UserRole role, Guid? buildingId = null)
    {
        CondominiumId = condominiumId;
        Role = role;
        BuildingId = buildingId;
        AssignedAt = DateTime.UtcNow;
    }

    public void SetBuildingId(Guid? buildingId)
    {
        BuildingId = buildingId;
    }
}
