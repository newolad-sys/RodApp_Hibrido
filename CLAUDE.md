# CLAUDE.md

Guía para trabajar en este repositorio con Claude Code (y para cualquier persona
nueva). El estado detallado y la bitácora están en [`AVANCES.md`](AVANCES.md);
el flujo del equipo, en [`CONTRIBUTING.md`](CONTRIBUTING.md).

## Qué es

**RodApp Híbrido**: app para gestionar motocicletas (garaje, SOAT y
Tecnomecánica con recordatorios, combustible, mantenimiento, mapa con rutas y
clima, consulta al RUNT, consejos y panel de administración). Un solo código
que corre como **web** y como **app Android** (Capacitor). Nació como proyecto
del curso *Desarrollo de aplicaciones híbridas* (Ucompensar); la v1.0 está
publicada como APK en el Release `v1.0`.

- **Repo oficial:** `https://github.com/newolad-sys/RodApp_Hibrido`. El repo
  `newolad/RodApp_Hibrido` es histórico: no trabajar ahí.
- **Idioma:** código, comentarios, commits y documentación en **español**
  (identificadores sin tildes: `cargarPerfil`, `esperarInicio`).

## Stack

- Angular 18 **standalone** (sin NgModules) + Ionic 8 (`@ionic/angular/standalone`, modo `md`).
- Estado con **signals**; RxJS solo donde una API lo exige.
- Capacitor 6 (`appId` `com.rodapp.hibrido`, `webDir` `www`). Solo existe `android/`.
- Supabase como único backend: Auth (correo, Google OAuth con PKCE), Postgres
  con RLS y una Edge Function en Deno (`consulta-runt`).
- Mapa: MapLibre GL + OpenStreetMap, rutas con OSRM y clima con Open-Meteo (sin API keys).
- Pruebas: Jasmine + Karma. Node 20 (`.nvmrc`).

## Comandos

```bash
npm ci                                   # instalar (respeta package-lock.json)
npm start                                # ng serve en http://localhost:8100
npm run build                            # build de producción a www/
npx ng test --watch=false --browsers=ChromeHeadless   # pruebas una vez, sin ventana
npx cap sync android                     # copiar www/ al proyecto Android
```

- APK: ver `README.md` §5.5. Gradle 8.9 necesita Java 17–22: usar el JBR de
  Android Studio (`JAVA_HOME=C:\Program Files\Android\Android Studio\jbr`).
- `npm run lint` todavía **no** funciona: falta configurar ESLint.
- El build avisa que `map.page.scss` y `admin-users.page.scss` superan el
  presupuesto de 6 kB. Es conocido y no bloquea.

## Estructura

```
src/app/
├── app.config.ts       # providers; APP_INITIALIZER: AuthService.init() y ThemeService.init()
├── app.routes.ts       # rutas lazy (loadComponent); guards por ruta
├── core/
│   ├── guards/         # authGuard, guestGuard, adminGuard
│   ├── models/         # interfaces de las tablas (models.ts)
│   ├── services/       # supabase, auth, motos, garaje-datos, runt, recordatorios,
│   │                   # notification, theme, admin
│   └── storage/        # adaptador de sesión (Preferences en nativo, localStorage en web)
├── shared/             # ui/app-icons.ts, utils/ (validadores, errores de auth, garaje)
└── features/           # auth/, admin/, shell/ (tabs y pantallas privadas)
supabase/               # config.toml, migrations/, functions/consulta-runt, seed.sql
android/                # proyecto nativo de Capacitor
mockups/, docs/         # exportaciones de Figma, inventario de vistas y capturas
```

Alias de importación (`tsconfig.json`): `@core/*`, `@shared/*`, `@features/*`, `@env/*`.

## Cómo funciona lo importante

### Arranque y sesión (`core/services/auth.service.ts`)
- `init()` corre en `APP_INITIALIZER`. Primero se suscribe a
  `onAuthStateChange` (si no, se pierde `PASSWORD_RECOVERY` del enlace de
  recuperación) y después restaura la sesión con `getSession()`.
- **`init()` nunca rechaza.** Si Supabase falla o tarda más de
  `INIT_TIMEOUT_MS` (8 s), la app arranca sin sesión. Si `getSession()`
  responde tarde, se ignora y `onAuthStateChange` queda como fuente de verdad.
- `aplicarSesion()` es el único punto que cambia la sesión local.
  `asegurarPerfil()` nunca lanza dos consultas a `users` a la vez y reutiliza
  la carga ya hecha cuando la misma sesión llega por varios caminos
  (`INITIAL_SESSION`, `getSession()` en `init()`, `loginWithEmail()`). Solo
  `TOKEN_REFRESHED` (cada hora) y `SIGNED_IN` (también al volver a la pestaña)
  **revalidan** el perfil: así se expulsa una cuenta suspendida en uso. Si la
  carga falla, se reintenta en el siguiente evento de sesión.
- Los guards esperan `esperarInicio()`, una promesa única que queda resuelta
  después del arranque. `adminGuard` usa `esperarPerfil()`. No agregues
  esperas con `setInterval` en los guards.
- Las cuentas suspendidas (`users.suspendido`) se expulsan al cargar el perfil
  y el login muestra el motivo (`consumirAvisoSuspension`).

### Datos
- Un **único** cliente Supabase en `SupabaseService.client`: no crees otro.
  Las consultas a tablas viven en `SupabaseService` o en servicios de dominio
  (`MotosService`, `GarajeDatosService`, `AdminService`).
- La seguridad real está en **RLS** y en las RPC de admin (`es_admin()`). Los
  guards son solo UX.
- Un `delete` bloqueado por RLS **no da error**: devuelve 0 filas. Usa
  `.select('id')` y revisa el resultado (ver `eliminarMoto`).

### Supabase
- Proyecto `smkhwldylnztluitsciz`. La URL y la anon key están en
  `src/environments/` (la anon key es pública por diseño). **Nunca** pongas la
  `service_role` en el frontend.
- Cambios de esquema **solo con migraciones** nuevas en `supabase/migrations/`
  (`npx supabase migration new <nombre>`, luego `npm run db:push`). No edites
  migraciones ya aplicadas. Si la fecha es anterior a la última aplicada:
  `npx supabase db push --include-all`.
- La CLI está fijada en `supabase@2.117.0`: no subir a la v3 sin probar.
- Edge Function `consulta-runt`: la key de PlacApi va solo en los secretos
  (`PLACAPI_MODE` = `mock` | `live`, `PLACAPI_KEY`, `PLACAPI_LIMITE_DIARIO`,
  `PLACAPI_BASE_URL`). Para desarrollar, usar `mock`: cada consulta `live`
  gasta créditos pagos.

## Convenciones

- Componentes standalone con `ChangeDetectionStrategy.OnPush` donde se pueda;
  `inject()` en lugar de constructores con parámetros.
- Iconos: registrarlos en `shared/ui/app-icons.ts`, no importarlos sueltos.
- Errores de Supabase hacia el usuario: traducirlos en
  `shared/utils/auth-error.util.ts` (`mensajeErrorAuth`), nunca mostrar el
  mensaje crudo.
- Los errores inesperados se registran con `console.error('[NombreClase] ...')`.
- Pruebas: `*.spec.ts` junto al archivo. Para servicios con Supabase, usa un
  doble del `SupabaseService` (ver `auth.service.spec.ts`), nunca el proyecto real.

## Git

- **`Oscar`** es la rama de integración. El trabajo va en ramas creadas desde
  `Oscar` y entra por PR contra `Oscar`.
- **No tocar `main`**: es lo que ve el profesor. Solo se adelanta con
  `git merge --ff-only Oscar` cuando el responsable lo decide.
- Commits en español, en imperativo y con un resumen corto ("Corrige...",
  "Agrega..."). Sin trailer `Co-Authored-By`.
- No subir `.mcp.json`, `client_secret_*.json` ni `.env`.
- `npx cap sync` deja cambios de fin de línea en `android/app/capacitor.build.gradle`
  y `android/capacitor.settings.gradle`: descartarlos con `git restore`.

## Problemas conocidos

- `ChunkLoadError` al abrir una pantalla = se cayó `ng serve`. Reinícialo.
- *"Sin conexión con el servidor"*: revisar primero
  `https://smkhwldylnztluitsciz.supabase.co/auth/v1/health`.
- `.browserslistrc` exige Chrome/Android ≥ 67 por los BigInt de `maplibre-gl` 6;
  bajar los mínimos rompe el build de producción.
- La ruta `/mapa-demo` (sin login) es temporal y debe eliminarse.
- Login con Google: la app de Google Cloud está en modo *Prueba* (solo
  usuarios de prueba).

## Próximo trabajo (en este orden)

1. Seguridad en Supabase (revisar RLS, políticas y avisos del *advisor*).
2. ESLint (`ng lint`) y más pruebas.
3. Estilos (presupuestos de SCSS, consistencia visual).
