using Microsoft.EntityFrameworkCore;
using NovaResidence.Application.Common.Interfaces;
using NovaResidence.Domain.Entities.Subscriptions;

namespace NovaResidence.Infrastructure.Persistence.Seeders;

/// <summary>
/// Seeds and reconciles the 2 default subscription plans for the platform:
/// 1) Profesional (Todo Incluido): 1-100 units @ $39 MXN/unit/month
/// 2) Empresarial (Desarrollos y Administradoras): 101-500 units @ $29 MXN/unit/month
/// </summary>
public class SubscriptionPlanSeeder
{
    private const string ProfesionalDescription = "Acceso completo a toda la plataforma para condominios de 1 a 100 unidades.";
    private const string ProfesionalFeatures = "[\"1 a 100 unidades\",\"Todos los módulos incluidos\",\"Cobros, pagos y estados de cuenta\",\"Accesos con QR, caseta y bitácoras\",\"Áreas comunes, mapas y reservaciones\",\"Comunicaciones, encuestas y asambleas\",\"Incidencias, proveedores y documentos\",\"30 días de prueba gratis\"]";

    private const string EmpresarialDescription = "Para desarrollos grandes o multi-condominio. Incluye implementación asistida y desarrollos a medida.";
    private const string EmpresarialFeatures = "[\"101 a 500+ unidades\",\"Todos los módulos del plan Profesional\",\"Multi-condominio y administradores ilimitados\",\"Carga inicial asistida de unidades y residentes\",\"Capacitación a administración y caseta\",\"Desarrollos y reportes personalizados bajo cotización\",\"Soporte prioritario\"]";

    private readonly IApplicationDbContext _context;

    public SubscriptionPlanSeeder(IApplicationDbContext context)
    {
        _context = context;
    }

    public async Task SeedAsync()
    {
        var existingPlans = await _context.SubscriptionPlans.ToListAsync();

        var proPlan = existingPlans.FirstOrDefault(p => !p.IsCustom && p.Name == "Profesional");
        if (proPlan == null)
        {
            proPlan = SubscriptionPlan.Create(
                name: "Profesional",
                pricePerUnit: 39.00m,
                minUnits: 1,
                maxUnits: 100,
                trialDays: 30,
                description: ProfesionalDescription,
                features: ProfesionalFeatures,
                displayOrder: 1,
                isRecommended: true);
            _context.SubscriptionPlans.Add(proPlan);
        }
        else
        {
            proPlan.Update(
                name: "Profesional",
                description: ProfesionalDescription,
                pricePerUnit: 39.00m,
                minUnits: 1,
                maxUnits: 100,
                trialDays: 30,
                features: ProfesionalFeatures,
                displayOrder: 1,
                isRecommended: true);
            proPlan.Activate();
        }

        var empPlan = existingPlans.FirstOrDefault(p => !p.IsCustom && p.Name == "Empresarial");
        if (empPlan == null)
        {
            empPlan = SubscriptionPlan.Create(
                name: "Empresarial",
                pricePerUnit: 29.00m,
                minUnits: 101,
                maxUnits: 500,
                trialDays: 30,
                description: EmpresarialDescription,
                features: EmpresarialFeatures,
                displayOrder: 2,
                isRecommended: false);
            _context.SubscriptionPlans.Add(empPlan);
        }
        else
        {
            empPlan.Update(
                name: "Empresarial",
                description: EmpresarialDescription,
                pricePerUnit: 29.00m,
                minUnits: 101,
                maxUnits: 500,
                trialDays: 30,
                features: EmpresarialFeatures,
                displayOrder: 2,
                isRecommended: false);
            empPlan.Activate();
        }

        var legacyBasicPlans = existingPlans
            .Where(p => !p.IsCustom && (p.Name == "Básico" || p.Name == "Basico"))
            .ToList();

        if (legacyBasicPlans.Count > 0)
        {
            await _context.SaveChangesAsync();

            var legacyIds = legacyBasicPlans.Select(p => p.Id).ToList();
            var legacySubscriptions = await _context.Subscriptions
                .Where(s => legacyIds.Contains(s.SubscriptionPlanId))
                .ToListAsync();

            foreach (var subscription in legacySubscriptions)
            {
                var units = Math.Max(subscription.BilledUnits, 1);
                subscription.ChangePlan(proPlan.Id, units, proPlan.CalculateMonthlyPrice(units));
            }

            foreach (var legacyPlan in legacyBasicPlans)
            {
                legacyPlan.Deactivate();
            }
        }

        await _context.SaveChangesAsync();
    }
}
