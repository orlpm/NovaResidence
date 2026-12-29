using System.Data;
using Microsoft.EntityFrameworkCore;

namespace NovaResidence.Infrastructure.Persistence;

/// <summary>
/// Ordered, idempotent schema changes for Postgres. CreateTables builds the current
/// model once. Later columns are a new entry here. Each id is stored in SchemaPatches
/// and is not applied again. SQL Server migrations must not run against this database.
/// </summary>
public static class PostgresSchemaPatch
{
    private sealed record Patch(string Id, string Sql);

    private static readonly Patch[] Patches =
    [
        new(
            "001_payments_receipt_and_visit_access_code",
            """
            ALTER TABLE "Payments" ADD COLUMN IF NOT EXISTS "ReceiptNumber" text NULL;
            ALTER TABLE "Visits" ADD COLUMN IF NOT EXISTS "AccessCode" character varying(12) NULL;
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_Visits_AccessCode" ON "Visits" ("AccessCode");
            """),
        new(
            "002_parking_resident_and_visit_vehicle",
            """
            ALTER TABLE "ParkingSpots" ADD COLUMN IF NOT EXISTS "UnitId" uuid NULL;
            ALTER TABLE "ParkingSpots" ADD COLUMN IF NOT EXISTS "ResidentId" uuid NULL;
            ALTER TABLE "ResidentVehicles" ADD COLUMN IF NOT EXISTS "ResidentId" uuid NULL;
            ALTER TABLE "Visits" ADD COLUMN IF NOT EXISTS "ResidentVehicleId" uuid NULL;
            """),
        new(
            "003_user_condominium_role_building",
            """
            ALTER TABLE auth."UserCondominiumRoles" ADD COLUMN IF NOT EXISTS "BuildingId" uuid NULL;
            CREATE INDEX IF NOT EXISTS "IX_UserCondominiumRoles_BuildingId"
                ON auth."UserCondominiumRoles" ("BuildingId");
            """),
        new(
            "004_push_devices",
            """
            CREATE TABLE IF NOT EXISTS auth."PushDevices" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "UserId" uuid NOT NULL,
                "Platform" character varying(16) NOT NULL,
                "Provider" character varying(16) NOT NULL,
                "Token" character varying(2000) NOT NULL,
                "P256dh" character varying(200) NULL,
                "AuthSecret" character varying(200) NULL,
                "CreatedAt" timestamp with time zone NOT NULL,
                "LastSeenAt" timestamp with time zone NOT NULL,
                "RevokedAt" timestamp with time zone NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_PushDevices_Token" ON auth."PushDevices" ("Token");
            CREATE INDEX IF NOT EXISTS "IX_PushDevices_UserId" ON auth."PushDevices" ("UserId");
            """),
        new(
            "005_communication_outbox_and_whatsapp",
            """
            CREATE SCHEMA IF NOT EXISTS ops;
            CREATE TABLE IF NOT EXISTS ops."CommunicationOutbox" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "CondominiumId" uuid NOT NULL,
                "UserId" uuid NULL,
                "Channel" character varying(16) NOT NULL,
                "TemplateName" character varying(64) NULL,
                "PayloadJson" text NOT NULL,
                "Status" character varying(16) NOT NULL,
                "RetryCount" integer NOT NULL,
                "ScheduledAt" timestamp with time zone NOT NULL,
                "LockedUntil" timestamp with time zone NULL,
                "ProcessedAt" timestamp with time zone NULL,
                "ProviderMessageId" character varying(128) NULL,
                "ProviderStatus" character varying(16) NULL,
                "ParentOutboxId" uuid NULL,
                "DedupKey" character varying(160) NULL,
                "LineKind" character varying(16) NOT NULL,
                "CreatedAt" timestamp with time zone NOT NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_CommunicationOutbox_Status_ScheduledAt"
                ON ops."CommunicationOutbox" ("Status", "ScheduledAt");
            CREATE INDEX IF NOT EXISTS "IX_CommunicationOutbox_ProviderMessageId"
                ON ops."CommunicationOutbox" ("ProviderMessageId");
            CREATE INDEX IF NOT EXISTS "IX_CommunicationOutbox_Dedup"
                ON ops."CommunicationOutbox" ("CondominiumId", "DedupKey", "CreatedAt");
            CREATE TABLE IF NOT EXISTS ops."WhatsappMonthlyQuotas" (
                "CondominiumId" uuid NOT NULL,
                "YearMonth" character varying(7) NOT NULL,
                "UsedCount" integer NOT NULL,
                "MaxLimit" integer NOT NULL,
                PRIMARY KEY ("CondominiumId", "YearMonth")
            );
            CREATE TABLE IF NOT EXISTS ops."WhatsappSessions" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "CondominiumId" uuid NOT NULL,
                "Provider" character varying(16) NOT NULL,
                "WabaId" character varying(32) NOT NULL,
                "PhoneNumberId" character varying(32) NOT NULL,
                "DisplayPhone" character varying(20) NOT NULL,
                "EncryptedAccessToken" character varying(4000) NOT NULL,
                "Status" character varying(16) NOT NULL,
                "ConnectedAt" timestamp with time zone NOT NULL,
                "RevokedAt" timestamp with time zone NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WhatsappSessions_CondominiumId"
                ON ops."WhatsappSessions" ("CondominiumId");
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WhatsappSessions_PhoneNumberId"
                ON ops."WhatsappSessions" ("PhoneNumberId");
            CREATE TABLE IF NOT EXISTS ops."WhatsappIncomingMessages" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "ExternalMessageId" character varying(128) NOT NULL,
                "FromE164" character varying(20) NOT NULL,
                "CondominiumId" uuid NOT NULL,
                "ResidentId" uuid NULL,
                "UserId" uuid NULL,
                "Body" character varying(1000) NOT NULL,
                "ReceivedAt" timestamp with time zone NOT NULL,
                "ProcessedAt" timestamp with time zone NULL,
                "Effect" character varying(32) NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_WhatsappIncomingMessages_ExternalMessageId"
                ON ops."WhatsappIncomingMessages" ("ExternalMessageId");
            CREATE TABLE IF NOT EXISTS ops."WhatsappConsents" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "CondominiumId" uuid NOT NULL,
                "UserId" uuid NOT NULL,
                "ResidentId" uuid NULL,
                "PhoneE164" character varying(20) NOT NULL,
                "Scope" character varying(16) NOT NULL,
                "Source" character varying(32) NOT NULL,
                "AcceptedAt" timestamp with time zone NOT NULL,
                "RevokedAt" timestamp with time zone NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_WhatsappConsents_User"
                ON ops."WhatsappConsents" ("CondominiumId", "UserId", "Scope");
            """),
        new(
            "006_communication_sweeps",
            """
            CREATE SCHEMA IF NOT EXISTS ops;
            CREATE TABLE IF NOT EXISTS ops."CommunicationSweeps" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "DayKey" character varying(10) NOT NULL,
                "RanAt" timestamp with time zone NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_CommunicationSweeps_DayKey"
                ON ops."CommunicationSweeps" ("DayKey");
            """),
        new(
            "007_resident_pays_maintenance",
            """
            ALTER TABLE condo."Residents" ADD COLUMN IF NOT EXISTS "PaysMaintenanceFees" boolean NOT NULL DEFAULT false;
            UPDATE condo."Residents" SET "PaysMaintenanceFees" = true WHERE "Type" = 1;
            """),
        new(
            "008_provider_appointments",
            """
            CREATE TABLE IF NOT EXISTS "ProviderAppointments" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "CondominiumId" uuid NOT NULL,
                "ProviderUserId" uuid NOT NULL,
                "Title" character varying(200) NOT NULL,
                "ScheduledAt" timestamp with time zone NOT NULL,
                "Notes" text NULL,
                "Status" integer NOT NULL,
                "CreatedAt" timestamp with time zone NOT NULL,
                "CreatedBy" text NULL,
                "UpdatedAt" timestamp with time zone NULL,
                "UpdatedBy" text NULL,
                "IsDeleted" boolean NOT NULL DEFAULT false,
                "DeletedAt" timestamp with time zone NULL,
                "DeletedBy" text NULL
            );
            CREATE INDEX IF NOT EXISTS "IX_ProviderAppointments_CondominiumId"
                ON "ProviderAppointments" ("CondominiumId");
            CREATE INDEX IF NOT EXISTS "IX_ProviderAppointments_ProviderUserId"
                ON "ProviderAppointments" ("ProviderUserId");
            """),
        new(
            "009_privacy_acceptances",
            """
            CREATE TABLE IF NOT EXISTS auth."PrivacyAcceptances" (
                "Id" uuid NOT NULL PRIMARY KEY,
                "UserId" uuid NOT NULL,
                "NoticeKey" character varying(64) NOT NULL,
                "Audience" character varying(64) NOT NULL,
                "Version" character varying(32) NOT NULL,
                "ContentHash" character varying(64) NOT NULL,
                "SignerName" character varying(160) NOT NULL,
                "UserRole" character varying(32) NOT NULL,
                "AcceptsSecondaryPurposes" boolean NOT NULL,
                "Channel" character varying(16) NOT NULL,
                "IpAddress" character varying(64) NULL,
                "UserAgent" character varying(400) NULL,
                "AcceptedAt" timestamp with time zone NOT NULL
            );
            CREATE UNIQUE INDEX IF NOT EXISTS "IX_PrivacyAcceptances_UserId_NoticeKey_Version"
                ON auth."PrivacyAcceptances" ("UserId", "NoticeKey", "Version");
            """)
    ];

    public static async Task ApplyAsync(ApplicationDbContext context)
    {
        await context.Database.ExecuteSqlRawAsync("""
            CREATE TABLE IF NOT EXISTS "SchemaPatches" (
                "Id" character varying(128) NOT NULL PRIMARY KEY,
                "AppliedAt" timestamp with time zone NOT NULL
            );
            """);

        foreach (var patch in Patches)
        {
            if (await AlreadyAppliedAsync(context, patch.Id))
                continue;

            await using var transaction = await context.Database.BeginTransactionAsync();
            await context.Database.ExecuteSqlRawAsync(patch.Sql);
            await context.Database.ExecuteSqlInterpolatedAsync(
                $"""INSERT INTO "SchemaPatches" ("Id", "AppliedAt") VALUES ({patch.Id}, now())""");
            await transaction.CommitAsync();
        }
    }

    private static async Task<bool> AlreadyAppliedAsync(ApplicationDbContext context, string id)
    {
        var connection = context.Database.GetDbConnection();
        var openedHere = connection.State != ConnectionState.Open;
        if (openedHere)
            await connection.OpenAsync();

        try
        {
            await using var command = connection.CreateCommand();
            command.CommandText = """SELECT EXISTS (SELECT 1 FROM "SchemaPatches" WHERE "Id" = @id)""";
            var parameter = command.CreateParameter();
            parameter.ParameterName = "id";
            parameter.Value = id;
            command.Parameters.Add(parameter);
            return (bool)(await command.ExecuteScalarAsync())!;
        }
        finally
        {
            if (openedHere)
                await connection.CloseAsync();
        }
    }
}
