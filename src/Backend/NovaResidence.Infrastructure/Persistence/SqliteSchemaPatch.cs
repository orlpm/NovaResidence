using Microsoft.EntityFrameworkCore;

namespace NovaResidence.Infrastructure.Persistence;

public static class SqliteSchemaPatch
{
    public static async Task ApplyAsync(ApplicationDbContext context)
    {
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS ProviderAppointments (
                Id TEXT NOT NULL CONSTRAINT PK_ProviderAppointments PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                ProviderUserId TEXT NOT NULL,
                Title TEXT NOT NULL,
                ScheduledAt TEXT NOT NULL,
                Notes TEXT NULL,
                Status INTEGER NOT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS CondominiumDocuments (
                Id TEXT NOT NULL CONSTRAINT PK_CondominiumDocuments PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                Title TEXT NOT NULL,
                DocumentType INTEGER NOT NULL,
                FileName TEXT NOT NULL,
                FileUrl TEXT NOT NULL,
                UploadedById TEXT NOT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS CondominiumAreaReservations (
                Id TEXT NOT NULL CONSTRAINT PK_CondominiumAreaReservations PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                CommonAreaId TEXT NOT NULL,
                UserId TEXT NOT NULL,
                UnitId TEXT NOT NULL,
                ReservationDate TEXT NOT NULL,
                StartTime TEXT NOT NULL,
                EndTime TEXT NOT NULL,
                Purpose TEXT NULL,
                Status INTEGER NOT NULL,
                AreaName TEXT NOT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS PackageDeliveries (
                Id TEXT NOT NULL CONSTRAINT PK_PackageDeliveries PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                UnitId TEXT NOT NULL,
                UnitNumber TEXT NOT NULL,
                Carrier TEXT NOT NULL,
                Description TEXT NOT NULL,
                TrackingCode TEXT NULL,
                Status INTEGER NOT NULL,
                ReceivedAt TEXT NOT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS ParkingSpots (
                Id TEXT NOT NULL CONSTRAINT PK_ParkingSpots PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                Code TEXT NOT NULL,
                AssignedPlate TEXT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS ResidentVehicles (
                Id TEXT NOT NULL CONSTRAINT PK_ResidentVehicles PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                UnitId TEXT NOT NULL,
                Plate TEXT NOT NULL,
                Brand TEXT NOT NULL,
                Color TEXT NULL,
                SpotCode TEXT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS SecurityRounds (
                Id TEXT NOT NULL CONSTRAINT PK_SecurityRounds PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                GuardUserId TEXT NOT NULL,
                Area TEXT NOT NULL,
                Notes TEXT NOT NULL,
                StartedAt TEXT NOT NULL,
                CreatedAt TEXT NOT NULL,
                CreatedBy TEXT NULL,
                UpdatedAt TEXT NULL,
                UpdatedBy TEXT NULL,
                IsDeleted INTEGER NOT NULL,
                DeletedAt TEXT NULL,
                DeletedBy TEXT NULL
            );
            """);

        try
        {
            await context.Database.ExecuteSqlRawAsync(
                "ALTER TABLE Payments ADD COLUMN ReceiptNumber TEXT NULL;");
        }
        catch (Microsoft.Data.Sqlite.SqliteException)
        {
            // The receipt column is already present.
        }

        try
        {
            await context.Database.ExecuteSqlRawAsync(
                "ALTER TABLE Visits ADD COLUMN AccessCode TEXT NULL;");
        }
        catch (Microsoft.Data.Sqlite.SqliteException)
        {
            // The access code column is already present.
        }

        await context.Database.ExecuteSqlRawAsync(
            "CREATE UNIQUE INDEX IF NOT EXISTS IX_Visits_AccessCode ON Visits (AccessCode);");

        await AddColumnIfMissingAsync(context, "ALTER TABLE ParkingSpots ADD COLUMN UnitId TEXT NULL;");
        await AddColumnIfMissingAsync(context, "ALTER TABLE ParkingSpots ADD COLUMN ResidentId TEXT NULL;");
        await AddColumnIfMissingAsync(context, "ALTER TABLE ResidentVehicles ADD COLUMN ResidentId TEXT NULL;");
        await AddColumnIfMissingAsync(context, "ALTER TABLE Visits ADD COLUMN ResidentVehicleId TEXT NULL;");
        await AddColumnIfMissingAsync(context, "ALTER TABLE UserCondominiumRoles ADD COLUMN BuildingId TEXT NULL;");
        await AddColumnIfMissingAsync(context, "ALTER TABLE Residents ADD COLUMN PaysMaintenanceFees INTEGER NOT NULL DEFAULT 0;");
        await context.Database.ExecuteSqlRawAsync(
            "UPDATE Residents SET PaysMaintenanceFees = 1 WHERE Type = 1 AND PaysMaintenanceFees = 0;");

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS PushDevices (
                Id TEXT NOT NULL CONSTRAINT PK_PushDevices PRIMARY KEY,
                UserId TEXT NOT NULL,
                Platform TEXT NOT NULL,
                Provider TEXT NOT NULL,
                Token TEXT NOT NULL,
                P256dh TEXT NULL,
                AuthSecret TEXT NULL,
                CreatedAt TEXT NOT NULL,
                LastSeenAt TEXT NOT NULL,
                RevokedAt TEXT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync(
            "CREATE UNIQUE INDEX IF NOT EXISTS IX_PushDevices_Token ON PushDevices (Token);");

        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS CommunicationOutbox (
                Id TEXT NOT NULL PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                UserId TEXT NULL,
                Channel TEXT NOT NULL,
                TemplateName TEXT NULL,
                PayloadJson TEXT NOT NULL,
                Status TEXT NOT NULL,
                RetryCount INTEGER NOT NULL,
                ScheduledAt TEXT NOT NULL,
                LockedUntil TEXT NULL,
                ProcessedAt TEXT NULL,
                ProviderMessageId TEXT NULL,
                ProviderStatus TEXT NULL,
                ParentOutboxId TEXT NULL,
                DedupKey TEXT NULL,
                LineKind TEXT NOT NULL,
                CreatedAt TEXT NOT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS WhatsappMonthlyQuotas (
                CondominiumId TEXT NOT NULL,
                YearMonth TEXT NOT NULL,
                UsedCount INTEGER NOT NULL,
                MaxLimit INTEGER NOT NULL,
                PRIMARY KEY (CondominiumId, YearMonth)
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS WhatsappSessions (
                Id TEXT NOT NULL PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                Provider TEXT NOT NULL,
                WabaId TEXT NOT NULL,
                PhoneNumberId TEXT NOT NULL,
                DisplayPhone TEXT NOT NULL,
                EncryptedAccessToken TEXT NOT NULL,
                Status TEXT NOT NULL,
                ConnectedAt TEXT NOT NULL,
                RevokedAt TEXT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS WhatsappIncomingMessages (
                Id TEXT NOT NULL PRIMARY KEY,
                ExternalMessageId TEXT NOT NULL,
                FromE164 TEXT NOT NULL,
                CondominiumId TEXT NOT NULL,
                ResidentId TEXT NULL,
                UserId TEXT NULL,
                Body TEXT NOT NULL,
                ReceivedAt TEXT NOT NULL,
                ProcessedAt TEXT NULL,
                Effect TEXT NOT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS CommunicationSweeps (
                Id TEXT NOT NULL PRIMARY KEY,
                DayKey TEXT NOT NULL,
                RanAt TEXT NOT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE UNIQUE INDEX IF NOT EXISTS IX_CommunicationSweeps_DayKey
                ON CommunicationSweeps (DayKey);
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS WhatsappConsents (
                Id TEXT NOT NULL PRIMARY KEY,
                CondominiumId TEXT NOT NULL,
                UserId TEXT NOT NULL,
                ResidentId TEXT NULL,
                PhoneE164 TEXT NOT NULL,
                Scope TEXT NOT NULL,
                Source TEXT NOT NULL,
                AcceptedAt TEXT NOT NULL,
                RevokedAt TEXT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS PrivacyAcceptances (
                Id TEXT NOT NULL CONSTRAINT PK_PrivacyAcceptances PRIMARY KEY,
                UserId TEXT NOT NULL,
                NoticeKey TEXT NOT NULL,
                Audience TEXT NOT NULL,
                Version TEXT NOT NULL,
                ContentHash TEXT NOT NULL,
                SignerName TEXT NOT NULL,
                UserRole TEXT NOT NULL,
                AcceptsSecondaryPurposes INTEGER NOT NULL,
                Channel TEXT NOT NULL,
                IpAddress TEXT NULL,
                UserAgent TEXT NULL,
                AcceptedAt TEXT NOT NULL
            );
            """);
        await context.Database.ExecuteSqlRawAsync("""
            CREATE UNIQUE INDEX IF NOT EXISTS IX_PrivacyAcceptances_UserId_NoticeKey_Version
                ON PrivacyAcceptances (UserId, NoticeKey, Version);
            """);
    }

    private static async Task AddColumnIfMissingAsync(ApplicationDbContext context, string sql)
    {
        try
        {
            await context.Database.ExecuteSqlRawAsync(sql);
        }
        catch (Microsoft.Data.Sqlite.SqliteException)
        {
            // The column is already present.
        }
    }
}
