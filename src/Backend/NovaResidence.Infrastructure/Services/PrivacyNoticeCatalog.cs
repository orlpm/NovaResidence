using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using Microsoft.Extensions.Configuration;

namespace NovaResidence.Infrastructure.Services;

public sealed record PrivacySection(string Title, IReadOnlyList<string> Paragraphs, IReadOnlyList<string> Items);

public sealed record PrivacyNotice(
    string Key,
    string Audience,
    string AudienceLabel,
    string Version,
    string EffectiveDate,
    string Title,
    string Summary,
    IReadOnlyList<PrivacySection> Sections,
    string SecondaryPurposeLabel,
    string ContentHash);

/// <summary>
/// Current privacy notices. Today one generic notice covers everyone.
/// To add a notice for a role or group, add it to Notices and map the role in AudienceByRole.
/// Bump Version whenever the text changes so every user signs again.
/// </summary>
public sealed class PrivacyNoticeCatalog
{
    public const string GeneralKey = "general";

    private static readonly Dictionary<string, string> AudienceByRole = new(StringComparer.OrdinalIgnoreCase);

    private readonly Dictionary<string, PrivacyNotice> _notices;

    public PrivacyNoticeCatalog(IConfiguration configuration)
    {
        var controller = Setting(configuration, "Privacy:ControllerName", "DomusCond");
        var address = Setting(configuration, "Privacy:ControllerAddress", "Ciudad de México, México");
        var email = Setting(configuration, "Privacy:ContactEmail", "contacto@domuscond.com");

        _notices = new Dictionary<string, PrivacyNotice>(StringComparer.OrdinalIgnoreCase)
        {
            [GeneralKey] = BuildGeneral(controller, address, email)
        };
    }

    public PrivacyNotice General => _notices[GeneralKey];

    public PrivacyNotice? Find(string key) => _notices.GetValueOrDefault(key);

    public PrivacyNotice ForRole(string? role)
    {
        if (!string.IsNullOrWhiteSpace(role)
            && AudienceByRole.TryGetValue(role, out var key)
            && _notices.TryGetValue(key, out var notice))
            return notice;
        return General;
    }

    private static string Setting(IConfiguration configuration, string key, string fallback) =>
        string.IsNullOrWhiteSpace(configuration[key]) ? fallback : configuration[key]!.Trim();

    private static PrivacyNotice BuildGeneral(string controller, string address, string email)
    {
        var summary =
            $"{controller}, con domicilio en {address}, trata tus datos de identificación, contacto, unidad y pagos " +
            "para operar tu cuenta y la administración de tu condominio. No solicitamos datos personales sensibles. " +
            $"Las comunicaciones comerciales son opcionales. Puedes limitar el uso de tus datos escribiendo a {email}.";

        PrivacySection[] sections =
        [
            new("1. Responsable del tratamiento",
            [
                $"{controller}, con domicilio en {address}, es responsable del tratamiento de tus datos personales conforme a la Ley Federal de Protección de Datos Personales en Posesión de los Particulares.",
                "Cuando la administración de un condominio registra datos de residentes, visitantes o personal en la plataforma, esa administración decide para qué se usan y DomusCond los trata por su cuenta para prestar el servicio.",
                $"Contacto para asuntos de datos personales: {email}."
            ], []),
            new("2. Datos personales que tratamos",
            [
                "Según tu relación con la plataforma, tratamos los siguientes datos:"
            ],
            [
                "Identificación y contacto: nombre, correo electrónico y teléfono.",
                "Cuenta: rol, permisos, contraseña cifrada y registro de aceptación de este aviso.",
                "Condominio: unidad, tipo de ocupación, vehículos y placas, visitas, paquetes, reservaciones, incidencias, trámites y documentos que se carguen.",
                "Patrimoniales: cargos, pagos, comprobantes de pago y multas. Los pagos con tarjeta los procesa el proveedor de pagos; DomusCond no almacena el número completo de la tarjeta.",
                "Técnicos: dirección IP, navegador o dispositivo e identificador para recibir notificaciones.",
                "No solicitamos datos personales sensibles. Evita incluirlos en comentarios o archivos."
            ]),
            new("3. Finalidades",
            [
                "Usamos tus datos para estas finalidades necesarias para prestarte el servicio:"
            ],
            [
                "Crear y administrar tu cuenta y verificar tu identidad.",
                "Operar la administración del condominio: cobranza, accesos, visitas, reservaciones, incidencias y comunicación.",
                "Enviar avisos operativos por la aplicación, correo electrónico, notificaciones push o WhatsApp.",
                "Gestionar la suscripción, dar soporte y mantener la seguridad de la plataforma.",
                "Cumplir obligaciones legales."
            ]),
            new("4. Finalidades que requieren tu consentimiento",
            [
                "Solo si lo autorizas, usaremos tu nombre, correo y teléfono para enviarte información comercial, promociones y encuestas de satisfacción de DomusCond. Negarte no afecta el uso del servicio."
            ], []),
            new("5. Transferencias y proveedores",
            [
                "Compartimos datos con la administración y el personal autorizado de tu condominio en la medida necesaria para el servicio, y con autoridades cuando una ley o una orden lo exija. Estas transferencias no requieren tu consentimiento conforme al artículo 36 de la Ley.",
                "Usamos proveedores de alojamiento, base de datos, correo, mensajería, notificaciones y pagos que tratan los datos por nuestra cuenta y solo para prestar el servicio. No vendemos tus datos personales."
            ], []),
            new("6. Cómo limitar el uso o la divulgación de tus datos",
            [],
            [
                $"Escribe a {email} para pedir que dejemos de usar tus datos para comunicaciones comerciales.",
                "Desactiva las notificaciones push desde tu dispositivo y los avisos de WhatsApp desde la plataforma.",
                "Puedes inscribirte en el Registro Público para Evitar Publicidad (REPEP) de la Procuraduría Federal del Consumidor."
            ]),
            new("7. Derechos ARCO y revocación del consentimiento",
            [
                $"Puedes acceder a tus datos, rectificarlos, cancelarlos u oponerte a su tratamiento (derechos ARCO), así como revocar tu consentimiento, enviando una solicitud a {email}. La solicitud debe incluir:"
            ],
            [
                "Tu nombre y un medio para recibir la respuesta.",
                "Un documento que acredite tu identidad o la de tu representante.",
                "El derecho que deseas ejercer y la descripción de los datos relacionados.",
                "Si pides una rectificación, los cambios y los documentos que los sustenten."
            ]),
            new("8. Plazos de respuesta",
            [
                "Te comunicaremos la respuesta en un máximo de 20 días hábiles y, si procede, la haremos efectiva dentro de los 15 días hábiles siguientes. Estos plazos pueden ampliarse una vez por un periodo igual cuando el caso lo justifique.",
                "También puedes borrar tu cuenta desde la sección de cuenta de la aplicación. Si consideras que tu derecho fue vulnerado, puedes acudir a la Secretaría Anticorrupción y Buen Gobierno."
            ], []),
            new("9. Almacenamiento en tu navegador",
            [
                "Usamos el almacenamiento local de tu navegador o dispositivo para mantener tu sesión y tus preferencias. No usamos cookies publicitarias."
            ], []),
            new("10. Cambios a este aviso",
            [
                "Cualquier cambio se publicará en https://domuscond.com/privacidad con una nueva versión. Al iniciar sesión después de un cambio, la plataforma te mostrará la versión vigente para que la revises y la aceptes."
            ], [])
        ];

        const string version = "1.0";
        const string title = "Aviso de privacidad";
        const string secondary = "Autorizo recibir información comercial, promociones y encuestas de DomusCond (opcional).";
        var canonical = JsonSerializer.Serialize(new { GeneralKey, version, title, summary, sections, secondary });
        var hash = Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes(canonical)));

        return new PrivacyNotice(
            GeneralKey,
            "all",
            "Todos los usuarios",
            version,
            "2026-12-29",
            title,
            summary,
            sections,
            secondary,
            hash);
    }
}
