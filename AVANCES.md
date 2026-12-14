# RodApp Híbrido — Avances

Documento de continuidad. Resume **todo** lo hecho para poder retomar tras
reiniciar el equipo o cambiar de máquina.

- **Ubicación:** `C:\Users\EQUIPO\Documents\Ucompensar\7mo Semestre\Desarrollo apps hibridas\RodApp_Hibrido`
- **Stack:** Ionic 8 (standalone) + Angular 18 (standalone, sin NgModules) + Capacitor 6 + Supabase (backend único). Estado con signals.
- **Repositorio:** `https://github.com/newolad-sys/RodApp_Hibrido` — rama de trabajo **`Oscar`**.
- **Última actualización:** 2026-12-13
- **Guía técnica:** [`CLAUDE.md`](CLAUDE.md) (arquitectura, comandos, convenciones).

---

## 0. Resumen de la jornada 2026-12-13

| Tema | Resultado |
|---|---|
| Repositorio oficial | ✅ Se sigue en `newolad-sys/RodApp_Hibrido`. El repo `newolad/RodApp_Hibrido` queda como histórico (ver §1) |
| Pendientes del 2026-11-17 | ✅ Commit `444d202` en `Oscar`: README (APK 5.5/5.6), AVANCES §2.6 y Gradle 8.9 |
| Arranque de la app | ✅ Carga aunque Supabase falle o no responda; el perfil se pide una vez; los guards ya no repiten la espera (§2.8) |
| Pruebas | ✅ 18 pruebas en verde (13 nuevas de `AuthService`) |
| Documentación | ✅ `CLAUDE.md` nuevo; `CONTRIBUTING.md` y este archivo al día |
| Rama | `arranque-y-documentacion` (desde `Oscar`), pendiente de PR contra `Oscar` |

## 0.1 Resumen de la jornada 2026-11-16

| Tema | Resultado |
|---|---|
| Cambio de repositorio | ✅ Migrado a `newolad-sys/RodApp_Hibrido` con las 4 ramas |
| Integración de ramas | ✅ `Oscar` = Diego (`d6962e8`) + Cristian (`384d336`) + RUNT + mockups |
| Build de producción | ✅ `npm run build` sin errores (arreglado BigInt de `maplibre-gl` 6) |
| Supabase | ✅ 9 migraciones aplicadas, Edge Function `consulta-runt` desplegada |
| Consulta RUNT (PlacApi) | ✅ Probada en modo `mock` y en `live` con una moto real |
| Eliminar moto | ✅ Botón nuevo en el detalle de la moto + placa única **por usuario** |
| Login con Google | ✅ Funcionando en web (probado con dos cuentas) |
| Consejos | ✅ Funciona (el fallo era el servidor de desarrollo caído) |
| Recuperar contraseña | ⏳ Sin cerrar: aparece *"Ocurrió un error inesperado"* (ver §3) |

---

## 1. Estado de Git

- **Repo actual:** `https://github.com/newolad-sys/RodApp_Hibrido` (remoto
  `origin`). Ramas: `main`, `Oscar`, `Diego`, `Cristian`.
- **Repo original:** `https://github.com/newolad/RodApp_Hibrido`, configurado
  como remoto **`original`** (solo lectura). Se dejó de usar el 2026-11-16 por
  el cambio de equipo: la cuenta guardada en Windows (`newolad-sys`) no tiene
  permiso de escritura allí (error 403).
  - **Decisión del 2026-12-13:** el oficial es `newolad-sys`. Ya se recuperó el
    control del original; queda pendiente (manual, desde la cuenta `newolad`)
    quitar colaboradores, poner en su README un aviso que apunte al repo nuevo y
    archivarlo. Su `main` es de septiembre y tiene una rama
    `claude/friendly-lamport-x1x275` (2026-12-12) basada en ese `main` viejo:
    no traer nada de ahí.
- **Rama de trabajo: `Oscar`.** Contiene todo:
  - `c8a7f12` merge de `Diego` local (mapa MapLibre, vistas Figma, repunte a
    Supabase nuevo, RUNT).
  - `a129008` merge de `original/Diego` (`d6962e8`: datos reales, recordatorios
    locales, tema claro/oscuro, reset de contraseña, panel admin).
  - `ac60ec8` eliminar moto + placa única por usuario + ignora credenciales de Google.
  - `d285af3` merge de `Cristian` (nombre del registro al perfil, rediseño de
    campos del formulario de moto, página de documentos, README de la
    entrega con capturas, carpeta `android/`).
- `Diego` también tiene `d6962e8` y los commits del RUNT. `Cristian` quedó
  copiada tal cual desde el repo original.
- ⚠️ **El historial se reescribió el 2026-10-11** (`git filter-branch` + force
  push). No citar SHAs anteriores a esa fecha.
- **Fuera de los commits, a propósito:**
  - `.mcp.json`: configuración local del MCP de Supabase. **Decisión: no se sube.**
  - `client_secret_*.json`: credenciales descargadas de Google Cloud. Están en
    `.gitignore` y **nunca deben quedar dentro del proyecto**.
  - `Imagenes/`: capturas personales de depuración.

---

## 2. Lo que está HECHO

### 2.1 Base del proyecto
- Scaffold completo: `package.json`, `angular.json` (salida a `www`),
  `tsconfig*`, `ionic.config.json`, `capacitor.config.ts`, `.gitignore`,
  `.editorconfig`, `.nvmrc` (Node 20), `.browserslistrc`, `.env.example`.
- **`npm run build` verificado el 2026-12-13.** Solo quedan dos avisos de
  presupuesto de SCSS (`map.page.scss` 9 kB y `admin-users.page.scss` 7 kB,
  aviso desde 6 kB, error desde 12 kB). No bloquean.
- **Pruebas:** `npx ng test --watch=false --browsers=ChromeHeadless` (Jasmine +
  Karma, necesita Chrome). 18 pruebas: `auth.service.spec.ts` y
  `auth-error.util.spec.ts`. `npm run lint` aún no funciona (falta ESLint).
- **`.browserslistrc` subido a Chrome/Android ≥ 67, Firefox ≥ 68, Safari/iOS ≥ 14.**
  `maplibre-gl` 6 usa literales BigInt (`0n`) y con los mínimos anteriores
  (Chrome 61, iOS 13) el build de producción fallaba. `ng serve` no lo detecta.
- Dependencias nativas nuevas: `@capacitor/local-notifications` (Diego) y
  `@capacitor/geolocation` (Cristian). Tras traer cambios ajenos, correr
  `npm install` antes del build.
- Arranque: `npm start` → `http://localhost:8100`. **Dejar esa terminal solo
  para la app**: si se detiene, las pantallas no visitadas fallan con
  `ChunkLoadError` (así se vio "Consejos" sin funcionar).

### 2.2 Backend Supabase — proyecto `smkhwldylnztluitsciz`
- Proyecto vinculado con la CLI (`supabase/.temp/project-ref`). La CLI está
  fijada en `2.117.0` en `package.json`; **no actualizar a la v3** sin probar.
- **9 migraciones aplicadas** (`npx supabase migration list`):

| Migración | Qué hace |
|---|---|
| `20260911000000_esquema_inicial` | 9 tablas, RLS y trigger de perfil |
| `20260912000000_ajustes_formularios` | `costo` en mantenimiento, `lugar` en combustible |
| `20260913000000_formaliza_ajustes_manuales` | `motos.updated_at` |
| `20261110000000_consultas_runt` | Caché y tope diario de consultas al RUNT |
| `20261112000000_protege_rol_usuarios` | Un usuario no puede cambiarse el rol |
| `20261112000100_panel_admin` | `es_admin()`, suspensión de cuentas, RPC de admin |
| `20261113000000_consejos_iniciales` | Contenido inicial de Consejos |
| `20261115000000_nombre_desde_metadata` | El perfil toma nombre/apellido del registro o de Google |
| `20261116000000_placa_unica_por_usuario` | `unique (user_id, placa)` en lugar de `unique (placa)` |

- `20261115…` es de Cristian y ya estaba aplicada en el servidor. Si una
  migración tiene fecha anterior a la última aplicada, `db push` la rechaza:
  usar `npx supabase db push --include-all`.
- **Authentication > URL Configuration:** Site URL `http://localhost:8100` y
  Redirect URLs `http://localhost:8100/auth/callback`,
  `http://localhost:8100/auth/restablecer`, `com.rodapp.hibrido://auth/callback`
  y `com.rodapp.hibrido://auth/restablecer`.
- La tabla `consejos` devuelve 0 filas con la clave pública sin sesión: es su
  RLS (solo usuarios autenticados), no falta de datos.

### 2.3 Consulta RUNT (PlacApi)
- Edge Function `supabase/functions/consulta-runt` **desplegada**. La API key
  de PlacApi va solo como secreto de la función, nunca en el código.
- Secretos: `PLACAPI_MODE` (`mock` | `live`), `PLACAPI_KEY` (`pk_live_…`),
  `PLACAPI_LIMITE_DIARIO` (por defecto 3 por usuario/día), `PLACAPI_BASE_URL`.
- **Probado:** en `mock` (datos ficticios) y en `live` con la placa real del
  usuario: autocompleta marca/modelo/cilindrada y guarda SOAT y RTM con la moto.
- **Créditos:** se usó el crédito gratis del registro. Cada consulta con datos
  cuesta 1 crédito; compra mínima 30 créditos = $10.470 COP (ePayco: tarjeta,
  Nequi o Daviplata). Saldo sin costo: `GET https://placapi.com/api/me` con el
  encabezado `x-api-key`.
- Sin créditos, el modo `live` responde *"La consulta al RUNT no está
  disponible"*. Para desarrollar: `npx supabase secrets set PLACAPI_MODE=mock`.
- Caché de 24 h por usuario y placa en `consultas_runt` (no se borra al
  eliminar la moto, así que repetir la consulta no gasta crédito).

### 2.4 Autenticación
| Función | Estado |
|---|---|
| Registro / login con correo | ✅ |
| Login con **Google** (web) | ✅ Cliente OAuth "Aplicación web" en Google Cloud (proyecto `RodApp`), app en modo **Prueba**: solo entran los correos agregados como *usuarios de prueba* |
| Nombre del registro al perfil | ✅ (migración de Cristian) |
| Recuperar contraseña (`/recuperar` → correo → `/auth/restablecer`) | ⏳ Ver §3 |
| Cuentas suspendidas por un admin | ✅ (panel admin de Diego) |
| Login con Google en Android | ⏳ El deep link `com.rodapp.hibrido://auth` ya está en `AndroidManifest.xml`; falta probar en dispositivo |

Configuración de Google Cloud: origen autorizado `http://localhost:8100` y URI
de redirección `https://smkhwldylnztluitsciz.supabase.co/auth/v1/callback`.

### 2.5 Garaje y motos
- Registrar moto con autocompletado del RUNT y diseño de campos de Cristian
  (etiqueta arriba + caja con borde). Orden: Placa → tarjeta RUNT → resto.
- **Eliminar moto** (nuevo): botón rojo al final de `/app/garaje/detalle/:id`,
  con confirmación. La base borra en cascada SOAT, RTM, documentos, tanqueadas
  y mantenimientos; la app recarga el garaje y reprograma los recordatorios.
  `MotosService.eliminar()` detecta cuando RLS bloquea el borrado (Supabase no
  da error, devuelve 0 filas).
- La placa es única **por usuario**: el mismo usuario no puede repetirla, pero
  otra cuenta sí puede registrarla (caso de venta de la moto).

### 2.6 APK de Android (2026-11-17)
- **Publicada:** https://github.com/newolad-sys/RodApp_Hibrido/releases/download/v1.0/RodApp.apk
  (Release `v1.0`, APK *debug* de 6 MB). Instalada y probada en un celular.
- Compatible con Android 5.1 a 14 (`minSdkVersion` 22, `targetSdkVersion` 34), así que
  cubre el requisito de funcionar en **Android 12** (API 31) sin cambios.
- **Gradle subido de 8.2.1 a 8.9** (`android/gradle/wrapper/gradle-wrapper.properties`):
  8.2.1 solo corre con Java ≤ 19 y en este equipo hay Java 25 (sistema) y 21
  (Android Studio). AGP sigue en 8.2.1.
- Comandos: ver `README.md` § 5.5. Claves: `JAVA_HOME` apuntando a
  `C:\Program Files\Android\Android Studio\jbr` y `ANDROID_HOME` a
  `%LOCALAPPDATA%\Android\Sdk`; luego `.\gradlew.bat assembleDebug` dentro de `android/`.
- `npx cap sync` reescribe `capacitor.build.gradle` y `capacitor.settings.gradle` solo con
  cambios de fin de línea: descartarlos con `git restore`.
- Para una versión nueva: subir `versionCode`/`versionName` en `android/app/build.gradle`,
  generar la APK y crear otro Release (`v1.1`, …).

### 2.7 Figma y mockups
- Archivo `RodApp Híbrido — Mockups`:
  https://www.figma.com/design/qJRAjknoNxqzfxprOmTeJI (7 frames + prototipo).
- `mockups/`: `VISTAS.md` (inventario de ~50 vistas), exportaciones PDF/PNG de
  Figma por flujo (inicio de sesión, registro de moto y documentos, combustible
  y tareas) e `informe/`.
- `docs/capturas/`: capturas web y Android usadas en el README de la entrega.

### 2.8 Arranque y sesión (2026-12-13)
Problemas que había en `AuthService.init()` y en los guards:
- Si `getSession()` lanzaba un error, el `APP_INITIALIZER` fallaba y la app no
  arrancaba (pantalla en blanco). Sin red y con un token vencido, el SDK
  reintenta el refresco hasta ~30 s y la app quedaba en blanco todo ese tiempo.
- El perfil (`users`) se pedía dos o tres veces en paralelo al abrir la app
  (eventos `SIGNED_IN` e `INITIAL_SESSION` + `getSession()`) y dos veces en el
  login con correo (evento `SIGNED_IN` + consulta de suspensión).
- `authGuard`, `guestGuard` y `esperarPerfil()` tenían cada uno su propio
  `setInterval` de 50 ms con tope de 5 s.

Cambios:
- `init()` ya no rechaza: captura errores y tiene un tope de 8 s
  (`INIT_TIMEOUT_MS`). Pasado el tope, arranca sin sesión y `onAuthStateChange`
  toma el control cuando Supabase responda.
- `aplicarSesion()` es el único punto que cambia la sesión. `asegurarPerfil()`
  nunca lanza dos consultas a la vez y reutiliza la carga cuando la misma
  sesión llega por varios caminos. `loginWithEmail()` reutiliza la carga de
  `SIGNED_IN` para revisar la suspensión. `TOKEN_REFRESHED` y `SIGNED_IN` sí
  revalidan el perfil (así se sigue detectando una cuenta suspendida en uso).
  Si la carga falla, reintenta en el siguiente evento. Una respuesta que llega
  después de cerrar sesión se descarta.
- Los guards esperan `esperarInicio()`: una sola promesa, ya resuelta después
  del arranque.
- **Verificado:** `auth.service.spec.ts` (13 pruebas; se comprobó que fallan
  si se quita la deduplicación o la revalidación) y una prueba en Chrome con
  Supabase inaccesible y una sesión vencida guardada: la v1.0 queda en blanco
  26 s y la rama nueva muestra el login a los 9 s.

---

## 3. Lo que está PENDIENTE

### 3.1 Abierto
1. **Recuperar contraseña: probar de punta a punta tras el arreglo.** El
   2026-11-16 el enlace del correo terminó en `/auth/callback` y de ahí en
   `/login` con *"Ocurrió un error inesperado"*. Arreglos aplicados:
   - `AuthService.init()` se suscribe a `onAuthStateChange` **antes** de leer
     la sesión, para no perder el evento `PASSWORD_RECOVERY` que el SDK emite
     al canjear el `?code=` en el arranque. Nueva señal `enRecuperacion`.
   - `/auth/callback` lee errores también del *hash*, registra el error en la
     consola y, si es una recuperación, lleva a `/auth/restablecer`.
   - `mensajeErrorAuth` traduce enlace vencido o usado y "abre el enlace en el
     mismo navegador" (PKCE), y registra en la consola los errores sin traducción.
   Si vuelve a fallar: copiar el error de la consola (F12) y *Supabase > Logs > Auth*.
2. **PlacApi:** decidir si se compran créditos o se deja `PLACAPI_MODE=mock`.
3. **Repo original:** quitar colaboradores, poner el aviso y archivarlo (§1).

### 3.2 Próximas mejoras (en este orden)
1. **Seguridad en Supabase:** revisar RLS de cada tabla, las RPC de admin y los
   avisos del *Security Advisor*.
2. **ESLint y pruebas:** configurar `@angular-eslint` para que `npm run lint`
   funcione; pruebas de guards, servicios de datos y páginas clave.
3. **Estilos:** presupuestos de SCSS (`map.page.scss`, `admin-users.page.scss`)
   y consistencia visual con Figma.

### 3.3 Para más adelante
- Quitar la ruta temporal `/mapa-demo` (`app.routes.ts`).
- **Android:** APK publicada (§2.6). Falta confirmar en el celular el login con Google
  y el enlace de recuperar contraseña (dependen del deep link `com.rodapp.hibrido://`).
- **iOS:** no generado (`npx cap add ios`, requiere macOS).
- **Producción web:** al publicar, agregar su URL en Supabase (Site URL y
  Redirect URLs) y en Google Cloud; activar la confirmación de correo y
  publicar la app de Google (salir del modo Prueba).
- **MCP de Supabase:** `.mcp.json` se queda local. El intento de 2026-10-12
  falló por un bug de OAuth con query string en la URL; la alternativa es un
  Personal Access Token en una variable de entorno (`SUPABASE_ACCESS_TOKEN`)
  referenciada desde el archivo.
- **Vistas por construir:** ver `mockups/VISTAS.md`.

---

## 4. Cómo retomar

1. Abrir el proyecto en VS Code y verificar la rama: `git branch` → **`Oscar`**.
2. Traer cambios: `git pull`. Si alguien trabajó en otra rama:
   `git fetch origin` y `git merge origin/<rama>`.
3. `npm ci` (por si llegaron dependencias nuevas).
4. `npm start` en una terminal dedicada → `http://localhost:8100`.
5. Si cambió algo en `supabase/migrations/`: `npx supabase db push --dry-run`
   y luego `npm run db:push` (o `--include-all` si la CLI lo pide).
6. Si la app dice *"Sin conexión con el servidor"*, revisar primero que el
   proyecto siga vivo:
   `curl -i https://smkhwldylnztluitsciz.supabase.co/auth/v1/health`.

## 5. Estructura del código

```
src/app/
├── core/            # servicios singleton (supabase, auth, motos, garaje-datos, runt,
│                    # recordatorios, notification, theme, admin), guards, models
├── shared/          # app-icons, utils (validators, auth-error, garaje)
└── features/
    ├── auth/        # login · register · callback · sso · forgot/reset password
    ├── admin/       # panel de usuarios
    └── shell/       # tabs + inicio · garaje · mapa · historial · perfil y formularios
supabase/            # config.toml, migrations/, functions/consulta-runt
android/             # proyecto nativo Capacitor (Cristian)
mockups/             # VISTAS.md + exportaciones de Figma
docs/capturas/       # capturas para el README de la entrega
CLAUDE.md            # guía técnica del proyecto (también para Claude Code)
CONTRIBUTING.md      # flujo de trabajo del equipo
```
