# DomusCond móvil

App de Expo (SDK 52) con Expo Router para residente, caseta, personal de campo y administración de bolsillo. Contador y SuperAdmin ven un aviso para usar la consola web. El cliente HTTP, los tipos y los permisos viven en `src/Frontend/packages/shared`. La web no consume ese paquete.

## Requisitos

- Node 20 y el workspace de `src/Frontend` (`npm install` ahí).
- API local en `http://localhost:5001` (en el emulador Android la app usa `http://10.0.2.2:5001/api`).
- Cuenta demo: cualquier correo `*@novaresidence.com` con contraseña `Pass123.`

## Arranque

```bash
cd src/Frontend
npm run mobile
```

En el login se puede cambiar entre API local y Azure. La sesión queda en `expo-secure-store`. Un timeout de arranque en frío no cierra la sesión.

## Perfiles de build

`eas.json` define dos perfiles internos. El primer `eas build` pide cuenta de Expo y escribe `extra.eas.projectId` en `app.json`.

| Perfil | Para qué | API |
| --- | --- | --- |
| `development` | APK interno y simulador iOS, contra la API del entorno de desarrollo | La elige la app: emulador Android `10.0.2.2:5001`, simulador iOS `localhost:5001` |
| `preview` | APK y build de dispositivo para probar contra la nube | `https://novaresidence-api.azurewebsites.net/api` |

```bash
cd src/Frontend/mobile
npx eas-cli build --profile development --platform android
npx eas-cli build --profile preview --platform android
```

## Pruebas Maestro

Los recorridos críticos están en `.maestro/`. `npm run e2e:maestro` usa el CLI de Maestro del PATH o, en esta máquina, `C:\tools\maestro` con el JDK 17 de `C:\tools\jdk-17`. Si hay un emulador o teléfono conectado corre en Android; si no, abre los mismos flujos en Chromium contra `http://localhost:19006`. La API demo tiene que estar encendida. Reinicia la API una vez después del parche de SubAdmin para que el seeder agregue `incidents.assign`, `incidents.close`, `communications.publish_announcements` y `reservations.manage`.

```bash
cd src/Frontend/mobile
npm run e2e:maestro
```

| Flujo | Qué comprueba |
| --- | --- |
| `forgot-password.yaml` | Del login se llega a recuperar contraseña y se vuelve |
| `account-privacy.yaml` | Activar avisos, aviso de prueba y borrado rechazado con contraseña mala |
| `account-delete.yaml` | Borra una cuenta de prueba, no vuelve a entrar y deja las demo intactas |
| `resident-home.yaml` | Javier entra a Mi Hogar y abre Nueva Visita QR |
| `resident-visits.yaml` | Javier abre Visitas QR y ve el pase de Mariana Gómez |
| `resident-statement.yaml` | Javier, al corriente, abre Pagos en cero |
| `resident-balance.yaml` | Carla, con adeudo, ve saldo vencido y el cargo en Pagos |
| `tenant-home.yaml` | Luis, inquilino, entra a Depto A-201 y abre Pagos |
| `resident-community.yaml` | Comunidad muestra todos los accesos y la reserva queda visible |
| `resident-services.yaml` | Fallas, paquetes, el aviso de corte de agua, la encuesta y vehículos |
| `dark-mode.yaml` | El interruptor cambia entre modo claro y oscuro y se conserva en Comunidad |
| `security-gate.yaml` | Caseta abre el lector y el código NRV manual |
| `security-packages.yaml` | Caseta abre paquetería y elige DHL, sin notificar |
| `security-rounds.yaml` | Caseta registra una ronda de perímetro |
| `security-invalid-pass.yaml` | Un código NRV inexistente termina en acceso denegado |
| `security-expected-visits.yaml` | Caseta abre las visitas del día y una búsqueda sin coincidencias |
| `field-tasks.yaml` | Mantenimiento ve Mis Tareas de Hoy |
| `maintenance-day.yaml` | Miguel ve la fuga en curso, la luminaria lista, la agenda vacía y su turno |
| `cleaning-tasks.yaml` | Limpieza ve su bandeja y el perfil de turno |
| `provider-agenda.yaml` | Proveedor abre la agenda de citas |
| `admin-pocket.yaml` | Admin ve Por Aprobar, Incidencias y Buscador |
| `admin-directory-search.yaml` | Una búsqueda sin coincidencias deja el directorio vacío |
| `admin-announcement-template.yaml` | La plantilla llena el aviso y no lo publica |
| `subadmin-pocket.yaml` | SubAdmin ve Por Aprobar y puede publicar un aviso |
| `desktop-console.yaml` | Contador y SuperAdmin ven la consola de escritorio |

`subflows/login.yaml` solo lo invocan los demás flujos. No lo corras solo.

La regresión de la web sigue siendo, desde la raíz del repositorio:

```bash
npm run test:e2e:guarded
```

Esa corrida levanta la API en el puerto 5001 y Vite en el 3001. Esos puertos tienen que estar libres, o Playwright reutiliza el proceso que ya responde ahí.
