namespace NovaResidence.Application.Common.Interfaces;

public enum AccountDeletionOutcome
{
    Deleted,
    NotFound,
    InvalidPassword,
    ConfirmationRequired,
    LastSuperAdmin
}

public interface IAccountDeletionService
{
    Task<AccountDeletionOutcome> DeleteAsync(
        Guid userId,
        string password,
        string confirmation,
        CancellationToken cancellationToken = default);
}
