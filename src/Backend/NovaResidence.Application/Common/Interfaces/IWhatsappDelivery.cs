namespace NovaResidence.Application.Common.Interfaces;

public interface ISecretProtector
{
    string Protect(string plaintext);
    bool TryUnprotect(string protectedText, out string plaintext);
}

public sealed record OutboxEnqueueResult(Guid? OutboxId, string Status, string? Reason);

public sealed record CommunicationSweepResult(bool AlreadyRan, int Queued, int Deduped, int Skipped);

public interface ICommunicationOutboxService
{
    Task<OutboxEnqueueResult> EnqueueCondoNoticeAsync(
        Guid condominiumId,
        Guid chargeId,
        string templateName,
        CancellationToken cancellationToken = default);

    Task<OutboxEnqueueResult> EnqueueCondoNoticeAsync(
        Guid condominiumId,
        Guid chargeId,
        string templateName,
        bool allowFallback,
        CancellationToken cancellationToken = default);

    Task<OutboxEnqueueResult> EnqueuePlatformNoticeAsync(
        Guid condominiumId,
        string noticeCode,
        CancellationToken cancellationToken = default);

    Task<OutboxEnqueueResult> EnqueuePlatformNoticeAsync(
        Guid condominiumId,
        string noticeCode,
        bool allowFallback,
        CancellationToken cancellationToken = default);
}

public interface ICommunicationSweep
{
    Task<CommunicationSweepResult> RunAsync(bool force, CancellationToken cancellationToken = default);
}

public interface ICommunicationDispatcher
{
    Task<int> DispatchBatchAsync(bool includeDeferred = false, CancellationToken cancellationToken = default);
}

public interface IWhatsappReceiptService
{
    Task ApplyStatusAsync(string providerMessageId, string status, CancellationToken cancellationToken = default);
}
