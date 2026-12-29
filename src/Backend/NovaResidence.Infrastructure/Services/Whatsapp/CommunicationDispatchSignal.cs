namespace NovaResidence.Infrastructure.Services.Whatsapp;

/// <summary>
/// Wakes the outbox dispatcher when this process saves a pending message,
/// so the dispatcher does not have to poll the database every few seconds.
/// </summary>
public static class CommunicationDispatchSignal
{
    private static readonly SemaphoreSlim Pending = new(0, 1);

    public static void Notify()
    {
        try
        {
            if (Pending.CurrentCount == 0)
                Pending.Release();
        }
        catch (SemaphoreFullException)
        {
            // Another caller already signaled.
        }
    }

    public static Task<bool> WaitAsync(TimeSpan timeout, CancellationToken cancellationToken) =>
        Pending.WaitAsync(timeout, cancellationToken);
}
