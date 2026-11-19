---
name: communication-providers
description: >-
  Verifica la documentación oficial vigente antes de integrar o explicar
  WhatsApp, Meta Cloud API, Brevo, Expo push, webhooks o scripts de secretos
  de esos proveedores. Usar al escribir scripts, user-secrets, consola de
  Meta, tokens, Phone number ID, plantillas, correo transaccional o avisos
  push, y cuando una captura de la consola no coincida con lo que dice el script.
---

# Proveedores de comunicación

La consola y los nombres de campo cambian. La memoria de un chat anterior no es fuente. Antes de decirle a la persona dónde hacer clic, qué pegar o qué debe pedir un script, abre la documentación oficial de ese proveedor y léela en esa misma tarea.

Las direcciones están en [reference.md](reference.md).

## Orden

1. Identifica el proveedor real del código (Meta, Brevo o Expo). No mezcles un dato de uno con el flujo del otro.
2. Abre el índice oficial y la página del paso concreto. Si la página no carga, dilo y no completes el hueco con un menú recordado.
3. Si hay captura, los textos visibles ganan sobre el menú del documento cuando se contradicen. Relaciona cada dato del script con una etiqueta de esa captura. Si un dato no está en la captura, dilo.
4. Escribe o corrige el script solo después de ese cruce. La frase que imprime el script y lo que se dice en el chat tienen que coincidir.
5. Prueba en la shell de esta máquina lo que no pide secretos: que el script parsea y que cada API de .NET que usa existe en esa shell.

## Qué no se inventa

- Rutas del tipo "WhatsApp > Configuración de la API". En la guía vigente de Meta, el alta queda en Customize use case > Connect on WhatsApp, y el webhook de una app creada con ese caso de uso queda en Use cases > Customize > Configuration.
- Tratar el número de prueba `+1 555` como el celular que recibe. Ese número envía. El destinatario es otro campo.
- Usar el identificador de la app o el de la cuenta de mensajes donde el código pide el Phone number ID, o al revés.
- Decir que un token de webhook se copie al panel. Meta llama la URL en el momento de guardarlo. Sin HTTPS público que responda `hub.challenge`, no se pega y el script no debe imprimirlo. Ya queda en user-secrets.
- Pedir secretos, tokens o claves en el chat. El script los lee ocultos y no los vuelve a mostrar.

## Scripts en esta PC

La terminal del proyecto es Windows PowerShell 5.1, sobre .NET Framework. Un método estático agregado en .NET 5 no existe ahí. `RandomNumberGenerator.GetBytes(int)` es el caso que ya rompió `scripts/set-whatsapp-secrets.ps1`: en 5.1 se crea el generador y se llama `GetBytes` sobre la instancia.

Antes de entregar un script:

- Confirma `$PSVersionTable.PSVersion`.
- Parsea el archivo con el parser de PowerShell.
- Ejecuta las funciones que no leen secretos.
- No afirmes que los secretos quedaron guardados hasta ver en la terminal la línea de éxito. Un error posterior a las preguntas significa que no se escribió nada.

## Ejemplo

Mal: el script dice "cópialo al panel de Meta" y el chat dice "no lo copies".

Bien: la guía del webhook dice que Meta hace GET al guardar el verify token. El script guarda el valor y dice que no se copia. El chat dice lo mismo.