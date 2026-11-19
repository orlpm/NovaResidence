using System.Security.Cryptography;
using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;

namespace NovaResidence.Infrastructure.Services;

public class AccountDeletionService : IAccountDeletionService
{
    public const string ConfirmationWord = "ELIMINAR";

    private readonly IApplicationDbContext _context;
    private readonly IPasswordHasher _passwordHasher;

    public AccountDeletionService(IApplicationDbContext context, IPasswordHasher passwordHasher)
    {
        _context = context;
        _passwordHasher = passwordHasher;
    }

    public async Task<AccountDeletionOutcome> DeleteAsync(
        Guid userId,
        string password,
        string confirmation,
        CancellationToken cancellationToken = default)
    {
        if (!string.Equals(confirmation?.Trim(), ConfirmationWord, StringComparison.Ordinal))
            return AccountDeletionOutcome.ConfirmationRequired;

        var user = await _context.Users.FirstOrDefaultAsync(item => item.Id == userId, cancellationToken);
        if (user == null)
            return AccountDeletionOutcome.NotFound;

        if (string.IsNullOrWhiteSpace(password) || !_passwordHasher.VerifyPassword(password, user.PasswordHash))
            return AccountDeletionOutcome.InvalidPassword;

        if (string.Equals(user.DefaultRole, "superadmin", StringComparison.OrdinalIgnoreCase))
        {
            var otherSuperAdmins = await _context.Users.CountAsync(
                item => item.Id != user.Id
                    && item.IsActive
                    && item.DefaultRole.ToLower() == "superadmin",
                cancellationToken);
            if (otherSuperAdmins == 0)
                return AccountDeletionOutcome.LastSuperAdmin;
        }

        var residents = await _context.Residents
            .Where(resident => resident.UserId == user.Id)
            .ToListAsync(cancellationToken);
        foreach (var resident in residents)
            resident.AnonymizeAfterAccountDeletion();

        var notifications = await _context.Notifications
            .Where(notification => notification.UserId == user.Id)
            .ToListAsync(cancellationToken);
        _context.Notifications.RemoveRange(notifications);

        var devices = await _context.PushDevices
            .Where(device => device.UserId == user.Id)
            .ToListAsync(cancellationToken);
        _context.PushDevices.RemoveRange(devices);

        var anonymizedEmail = $"deleted-{Guid.NewGuid():N}@cuentas.invalid";
        var unusablePassword = _passwordHasher.HashPassword(Convert.ToHexString(RandomNumberGenerator.GetBytes(32)));
        user.EraseForAccountDeletion(anonymizedEmail, unusablePassword);

        await _context.SaveChangesAsync(cancellationToken);
        return AccountDeletionOutcome.Deleted;
    }
}
