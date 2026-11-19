using Mediator;
using Ardalis.Result;
using NovaResidence.Application.Common.Interfaces;
using Microsoft.Extensions.Logging;
using Microsoft.EntityFrameworkCore;

namespace NovaResidence.Application.Features.Condominiums.Queries.GetUserCondominiums;

public class GetUserCondominiumsQueryHandler : IRequestHandler<GetUserCondominiumsQuery, Result<List<UserCondominiumDto>>>
{
    private readonly IApplicationDbContext _context;
    private readonly ILogger<GetUserCondominiumsQueryHandler> _logger;

    public GetUserCondominiumsQueryHandler(
        IApplicationDbContext context,
        ILogger<GetUserCondominiumsQueryHandler> logger)
    {
        _context = context;
        _logger = logger;
    }

    public async ValueTask<Result<List<UserCondominiumDto>>> Handle(
        GetUserCondominiumsQuery request,
        CancellationToken cancellationToken)
    {
        _logger.LogInformation("Getting condominiums for user: {UserId}", request.UserId);

        try
        {
            IQueryable<Domain.Entities.Condominiums.Condominium> query;
            var membershipScope = new Dictionary<Guid, (Guid? BuildingId, string? BuildingName)>();

            // If UserId is empty, return all active condominiums (for admin users)
            if (request.UserId == Guid.Empty)
            {
                _logger.LogInformation("UserId is empty, returning all active condominiums");
                query = _context.Condominiums.Where(c => !c.IsDeleted && c.IsActive);
            }
            else
            {
                // Get user with their condominium roles
                var user = await _context.Users
                    .Include(u => u.CondominiumRoles)
                    .FirstOrDefaultAsync(u => u.Id == request.UserId, cancellationToken);

                // Get user's condominium IDs from their roles
                var userCondominiumIds = user?.CondominiumRoles
                    .Select(cr => cr.CondominiumId)
                    .ToList() ?? new List<Guid>();

                // Si el usuario no tiene roles de condominio, devolver lista vacía
                // (para que se muestre el wizard de creación)
                if (!userCondominiumIds.Any())
                {
                    _logger.LogInformation("User {UserId} has no condominium roles, returning empty list", request.UserId);
                    return Result.Success(new List<UserCondominiumDto>());
                }

                var buildingIds = user!.CondominiumRoles
                    .Where(cr => cr.BuildingId.HasValue)
                    .Select(cr => cr.BuildingId!.Value)
                    .Distinct()
                    .ToList();

                var buildingNames = buildingIds.Count == 0
                    ? new Dictionary<Guid, string>()
                    : await _context.Buildings
                        .AsNoTracking()
                        .Where(b => buildingIds.Contains(b.Id))
                        .ToDictionaryAsync(b => b.Id, b => b.Name, cancellationToken);

                foreach (var role in user.CondominiumRoles)
                {
                    string? buildingName = null;
                    if (role.BuildingId.HasValue)
                        buildingNames.TryGetValue(role.BuildingId.Value, out buildingName);

                    // Prefer a building-scoped membership when present for that condo.
                    if (!membershipScope.TryGetValue(role.CondominiumId, out var existing)
                        || (existing.BuildingId == null && role.BuildingId.HasValue))
                    {
                        membershipScope[role.CondominiumId] = (role.BuildingId, buildingName);
                    }
                }

                // Base query for active, non-deleted condominiums that belong to the user
                query = _context.Condominiums
                    .Where(c => !c.IsDeleted && c.IsActive && userCondominiumIds.Contains(c.Id));
            }

            var condominiums = await query
                .Include(c => c.Buildings)
                .ThenInclude(b => b.Units)
                .OrderByDescending(c => c.CreatedAt)
                .ToListAsync(cancellationToken);

            var result = condominiums.Select(c =>
            {
                membershipScope.TryGetValue(c.Id, out var scope);
                return new UserCondominiumDto(
                    c.Id,
                    c.Name,
                    c.Description,
                    $"{c.Address.Street}, {c.Address.City}, {c.Address.State}",
                    c.IsActive,
                    c.Buildings.Count,
                    c.Buildings.Sum(b => b.Units.Count),
                    c.CreatedAt,
                    scope.BuildingId,
                    scope.BuildingName
                );
            }).ToList();

            _logger.LogInformation("Found {Count} condominiums for user {UserId}", result.Count, request.UserId);

            return Result.Success(result);
        }
        catch (Exception ex)
        {
            _logger.LogError(ex, "Error getting condominiums for user: {UserId}", request.UserId);
            return Result<List<UserCondominiumDto>>.Error(new Ardalis.Result.ErrorList(new[] { $"Error getting condominiums: {ex.Message}" }, null));
        }
    }
}
