# Fuentes oficiales

Vuelve a abrir la página en el momento de la tarea. Una ruta de menú copiada aquí se vuelve falsa cuando la consola cambia. Estas direcciones son el índice, no un sustituto de leerlas.

| Proveedor en DomusCond | Índice oficial |
| --- | --- |
| Meta, WhatsApp Cloud API | https://developers.facebook.com/documentation/business-messaging/whatsapp/llms.txt |
| Alta y primer envío | https://developers.facebook.com/documentation/business-messaging/whatsapp/get-started.md |
| Webhook propio | https://developers.facebook.com/documentation/business-messaging/whatsapp/webhooks/create-webhook-endpoint/ |
| Brevo | https://developers.brevo.com/llms.txt y https://developers.brevo.com/docs/getting-started |
| Expo push | https://docs.expo.dev/push-notifications/sending-notifications/ |

Hechos que la página del webhook de Meta sigue publicando y que no dependen del menú:

- Al guardar Callback URL o Verify token, Meta hace un GET a esa URL con `hub.mode`, `hub.challenge` y `hub.verify_token`.
- La URL tiene que ser HTTPS con certificado válido. Un certificado autofirmado no sirve. `localhost` no sirve.
- Si la app se creó con el caso de uso de WhatsApp, la configuración del webhook está en Casos de uso, no en un menú lateral llamado WhatsApp.
- El token temporal del panel caduca pronto. El token durable es el de un system user, con `whatsapp_business_messaging` y `whatsapp_business_management`.
- El número de prueba es el remitente (From). El celular de la persona es otro campo (To). Phone number ID, identificador de la cuenta de mensajes y identificador de la app son tres valores distintos. La clave secreta de la app es otro, y es la llave del HMAC `X-Hub-Signature-256`.
