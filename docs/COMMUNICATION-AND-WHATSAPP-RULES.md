# Arquitectura de procesos y reglas de comunicación multi-canal

Reglas acordadas. Todavía no están construidas. Sustituyen al documento de Drive `COMMUNICATION-AND-WHATSAPP-RULES-V2`.

Cubre WhatsApp, el aviso push, el correo Brevo y el reenvío del pase QR. El monolito sigue en .NET 10, Postgres en Neon, React 18 en la web y Expo SDK 52 en la app de bolsillo. No hay Service Bus.

## 1. A qué canal va cada hecho

| Proceso | Canal primario | Si ese canal no alcanza |
| --- | --- | --- |
| Alta, baja, cambio de rol o de unidad, estatus de cuenta, multa nueva | Push y correo, los dos a la vez | — |
| Paquete, visita llegó, circular, asamblea, encuesta, incidencia | Campana y push | Correo |
| Adeudo, bloqueo de amenidades, corte de servicio | WhatsApp, línea del condominio | Push y correo |
| Pase QR de visita | El residente lo reenvía desde su teléfono | Compartir nativo o descarga del PNG |

Los títulos que ya buscan las pruebas no cambian: «Paquete recibido», «Tu visita llegó», «Nueva multa». El servidor no envía el pase QR.

## 2. Postgres manda los mensajes en segundo plano

El request no llama a Meta, a Brevo ni a Expo. Guarda el hecho y una fila en `ops."CommunicationOutbox"` en el mismo `SaveChanges`. El parche es `005_communication_outbox_and_whatsapp`, también en `SqliteSchemaPatch`. No se usa `Database.Migrate()`.

| Columna | Para qué |
| --- | --- |
| `Id` | Identificador del envío |
| `CondominiumId` | Condominio dueño |
| `UserId` | Destinatario, si ya tiene cuenta |
| `Channel` | `whatsapp`, `push` o `email` |
| `TemplateName` | Plantilla cerrada. Vacía si el canal no es WhatsApp |
| `PayloadJson` | Variables de la plantilla. Sin secretos ni token |
| `Status` | `Pending`, `Processing`, `Sent`, `Failed`, `Dead` o `Rerouted` |
| `RetryCount` | Intentos usados |
| `ScheduledAt` | Cuándo se puede tomar |
| `LockedUntil` | Hasta cuándo esta fila está tomada |
| `ProcessedAt` | Cuándo terminó |
| `ProviderMessageId` | Id que devuelve Meta, Brevo o Expo |
| `ParentOutboxId` | Fila original, cuando esta es el fallback |

Índice para el worker: `(Status, ScheduledAt)`. Índice único de la cuota: `(CondominiumId, YearMonth)` en `ops."WhatsappMonthlyQuotas"`.

### Cómo sale

1. El caso de uso valida el `CondominiumId` y reserva la cuota de WhatsApp en la misma transacción.
2. Inserta la fila en `Pending` y termina el request.
3. `CommunicationDispatcherWorker` despierta cada 5 a 10 segundos.
4. Toma como máximo 20 filas con `SELECT … FOR UPDATE SKIP LOCKED`, les pone `Processing` y un `LockedUntil` de 2 minutos.
5. Polly llama al canal. Si responde, la fila queda `Sent` y se guarda `ProviderMessageId`.
6. Si falla, vuelve a `Pending` con espera de 2, 4 y 8 segundos. Al tercer fallo queda `Dead` y se ve en el tablero.
7. Si la línea o la cuota no alcanzan, queda `Rerouted` y se insertan dos filas nuevas, de push y de correo, con `ParentOutboxId`.

Mediador (facturación, comunicaciones, incidencias, condominios) encola desde el command handler. Visitas, paquetería, reservaciones y documentos llaman a `ICommunicationOutboxService` justo antes de `SaveChangesAsync()`.

En local no se llama a Meta. `WhatsApp:DisableSending` guarda el intento en `data/whatsapp-outbox`, igual que el correo con `Email:CaptureOutbox`. El cuerpo y el teléfono completo no se escriben en el log.

## 3. API de Meta para enviar WhatsApp

Cada condominio usa su propio número. DomusCond no manda la cobranza de todos desde una sola línea. Hay una sola app de Meta para la plataforma y un webhook único: `POST /api/webhooks/whatsapp`.

| Etapa | Línea | Quién paga la conversación |
| --- | --- | --- |
| Piloto | El administrador vincula su número con un QR. La sesión se guarda en `ops."WhatsappSessions"` | No es la API oficial. Solo sirve para probar |
| Cobro real | Cloud API de Meta, con el número del condominio | El plan del condominio, Profesional o Empresarial |

La cuota, las plantillas y el fallback son los mismos en las dos etapas. El worker elige el envío según `WhatsappSessions.Provider`: `PilotQr` o `MetaCloud`.

### Conexión del número

1. El administrador pulsa Conectar WhatsApp en el panel.
2. Meta Embedded Signup le pide autorizar el WhatsApp Business de ese condominio a la app de DomusCond.
3. La fila de sesión guarda `WabaId`, `PhoneNumberId`, el teléfono visible y `Connected`.
4. El token de ese número se cifra en la sesión. No va en `PayloadJson`, ni en el repositorio, ni en el log.
5. El secreto de la app, para firmar el webhook, vive en user-secrets y en App Settings, junto a Brevo y VAPID.

### Envío

`MetaCloudWhatsAppSender` usa un `HttpClient` llamado `MetaWhatsApp`.

`POST https://graph.facebook.com/{version}/{PhoneNumberId}/messages`

`Authorization: Bearer {token de esa sesión}`

```json
{
  "messaging_product": "whatsapp",
  "to": "5215512345678",
  "type": "template",
  "template": {
    "name": "cobranza_vencida",
    "language": { "code": "es_MX" },
    "components": [
      {
        "type": "body",
        "parameters": [
          { "type": "text", "text": "Ana" },
          { "type": "text", "text": "A-101" },
          { "type": "text", "text": "$1200" },
          { "type": "text", "text": "15 mar" }
        ]
      }
    ]
  }
}
```

La respuesta trae `messages[0].id`. Ese valor se guarda en `ProviderMessageId`. El circuito de Polly es por canal, para no tumbar el worker del plan F1.

Un mensaje iniciado por el condominio siempre sale como plantilla. Un texto suelto solo puede salir dentro de las 24 horas siguientes a un mensaje de ese residente, y solo para continuar el hilo abierto.

### Plantillas y cuota

| Regla | Valor |
| --- | --- |
| Catálogo | Nombres fijos en código, idioma `es_MX`, categoría Utility |
| Variables | Nombre, unidad, monto, vencimiento |
| Aprobación | Meta aprueba la plantilla antes del primer envío |
| Tope | 3 a 6 mensajes por unidad y mes |
| Repetición | El mismo cargo no se encola otra vez dentro de 7 días |
| Horario | Si cae de noche, `ScheduledAt` pasa a las 08:00 en `America/Mexico_City` |
| Consentimiento | El residente acepta antes del primer aviso. Se guarda fecha y origen |

`BAJA` o `STOP` apaga solo el WhatsApp de esa unidad. La campana, el push y el correo siguen.

## 4. Lo que Meta devuelve y lo que el residente contesta

`GET /api/webhooks/whatsapp` responde el `hub.verify_token`.

`POST /api/webhooks/whatsapp` es anónimo. Valida `X-Hub-Signature-256` con HMAC-SHA256, en tiempo constante, y responde 200 enseguida. Hay límite de intentos y de tamaño. El secreto de una sesión piloto se valida aparte.

| Aviso de Meta | Efecto |
| --- | --- |
| `sent`, `delivered`, `read` | Actualiza la fila del outbox por `ProviderMessageId` |
| `failed` | La fila falla y sigue el reintento o el fallback |
| Mismo `ExternalMessageId` otra vez | 200 y no se reprocesa |

El teléfono se normaliza a E.164. `phone_number_id` resuelve el condominio. Si ese teléfono está en varios condominios, entra al que tenga la alerta abierta más reciente.

| El residente escribe | Efecto |
| --- | --- |
| `CONFIRMO` | Marca asistencia a la asamblea |
| Autoriza la visita | Deja la visita aprobada |
| `PAGADO` | Avisa al administrador. No liquida el cargo ni crea el folio |
| `BAJA` o `STOP` | Revoca el consentimiento de WhatsApp |

El comando es `ProcessIncomingWhatsappMessageCommand`. El administrador lo ve en la campana y en el push. La fila queda en `ops."WhatsappIncomingMessages"`, con `ExternalMessageId` único.

## 5. Qué tiene que cumplir la implementación

- El HTTP externo sale del outbox, en la misma transacción que el cambio de negocio.
- Alta, baja y cambio de estatus encolan push y correo a la vez.
- La cobranza reserva la cuota, usa el `PhoneNumberId` de esa sesión y cae a push y correo si la línea o la cuota no dan.
- Web y app de bolsillo comparten el QR con `wa.me` o `whatsapp://send`. El servidor no paga ese mensaje.
- El webhook valida la firma, no reprocesa un `ExternalMessageId` y no marca un cargo como pagado por un texto.
