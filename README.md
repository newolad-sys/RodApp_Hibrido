# RodApp Híbrido

> ## 🎥 Video demostrativo
> **[▶ Video RodApp Hibrido.mp4 — Web + Android](https://unipanamericanaeduco-my.sharepoint.com/:v:/r/personal/cdavidcollazos_ucompensar_edu_co/_layouts/15/stream.aspx?id=%2Fpersonal%2Fcdavidcollazos_ucompensar_edu_co%2FDocuments%2FVideo%20RodApp%20Hibrido.mp4&share=cQoxGRQsap9_S6UfW4GW-ST7EgUDyp_l3OUXENOnMIT69epPOA&nav=eyJyZWZlcnJhbEluZm8iOnsicmVmZXJyYWxBcHAiOiJPbmVEcml2ZUZvckJ1c2luZXNzIiwicmVmZXJyYWxBcHBQbGF0Zm9ybSI6IldlYiIsInJlZmVycmFsTW9kZSI6InZpZXciLCJyZWZlcnJhbFZpZXciOiJNeUZpbGVzTGlua0NvcHkifX0)**
>
> En el video se muestra: ejecución en el navegador (`ionic serve`), ejecución en Android
> (emulador / dispositivo real), inicio de sesión (JWT y Google), consumo de APIs de terceros
> (mapa, rutas, clima y consulta al RUNT) y el CRUD operativo.
>
> _Alojado en el OneDrive institucional de Compensar: se abre con una cuenta @ucompensar.edu.co._

> ## 📱 Descargar la app para Android
> **[⬇ RodApp.apk (v1.0, 6 MB)](https://github.com/newolad-sys/RodApp_Hibrido/releases/download/v1.0/RodApp.apk)**
> — compatible con **Android 5.1 a 14** (incluido **Android 12**). Pasos de instalación en la
> [sección 5.6](#56-instalar-la-apk-en-un-celular).

**Aplicación híbrida para la gestión de motocicletas** (garaje, documentos SOAT y
Tecnomecánica, combustible, mantenimiento, mapa con rutas y clima). Un único código base
que corre como **web** y como **app Android** gracias a Capacitor.

Proyecto final — **Desarrollo de Aplicaciones Móviles Híbridas**
Fundación Universitaria Compensar · Ingeniería de Software · VII semestre · Corte 3

---

## 1. Identificación del equipo

| | |
|---|---|
| **Título de la solución** | RodApp Híbrido — gestión integral de motocicletas |
| **Integrante 1** | _Oscar Leonardo Andrade Diaz_ |
| **Integrante 2** | _Diego Alejandro Cala Espitia_ |
| **Integrante 3** | _Cristian David Collazos Bocanegra_ |

### Alcance logrado frente al planteamiento inicial

RodApp nació como una app nativa Android y una versión web. En esta tercera iteración se
unificó en **una sola base de código híbrida** (Ionic + Angular + Capacitor) con backend en
Supabase. Frente al planteamiento inicial se logró:

- Autenticación completa (registro, login, recuperación de contraseña, Google, logout).
- Gestión del garaje: motos, SOAT, Tecnomecánica, combustible y mantenimiento, con
  datos reales persistidos en Postgres.
- Registro de moto **autocompletado desde el RUNT** (placa + documento del propietario):
  trae marca, modelo, cilindraje, SOAT y Tecnomecánica vigentes.
- Alertas de vencimiento mediante notificaciones locales.
- Mapa con búsqueda de lugares, trazado de rutas y pronóstico del clima.
- Panel de administración (suspender / habilitar usuarios).
- Ejecución verificada en navegador y en Android.

---

## 2. Tecnologías

| Capa | Tecnología |
|---|---|
| UI | **Ionic 8** (componentes standalone) + **Angular 18** |
| Capa nativa | **Capacitor 6** (Android) |
| Backend | **Supabase** (Auth + Postgres + RLS + Edge Functions) — ver [`supabase/README.md`](supabase/README.md) |
| Estado | Angular **signals** |
| Mapas | **MapLibre GL** con teselas de OpenStreetMap |

### APIs y servicios de terceros

| Servicio | Uso en la app |
|---|---|
| **Google (OAuth)** vía Supabase | Inicio de sesión social |
| **OSRM** (`router.project-osrm.org`) | Cálculo de rutas entre origen y destino |
| **Nominatim** (OpenStreetMap) | Búsqueda de direcciones y lugares |
| **Open-Meteo** | Pronóstico del clima en la ruta |
| **OpenStreetMap** | Teselas del mapa |
| **Geolocalización** (`@capacitor/geolocation`) | Ubicación actual del usuario |
| **PlacApi** (consulta al RUNT) | Ficha del vehículo, SOAT y Tecnomecánica a partir de la placa. Se consume desde la Edge Function `consulta-runt` para no exponer la API key; incluye caché de 24 h y tope diario por usuario |

---

## 3. Cómo se cumple cada requisito

| Requisito de la entrega | Implementación | Dónde verlo |
|---|---|---|
| Login y registro con **JWT** | Supabase Auth emite un JWT (access token + refresh token) al iniciar sesión | `src/app/core/services/auth.service.ts`, `src/app/features/auth/` |
| **Recuperar contraseña** | Enlace por correo (PKCE) que abre la pantalla de nueva contraseña | `src/app/features/auth/forgot-password/`, `reset-password/` |
| **Acceso social** (Google) | OAuth con PKCE; en web por redirección, en Android por deep link `com.rodapp.hibrido://` | `auth.service.ts` (`loginWithGoogle`) |
| **Consumo de APIs** de terceros | Mapas, rutas, geocodificación y clima | `src/app/features/shell/map/` |
| **Consumo de API** con clave privada | Consulta al RUNT vía PlacApi a través de una Edge Function (la clave nunca llega al navegador) | `supabase/functions/consulta-runt/`, `src/app/core/services/runt.service.ts` |
| **Sesión persistente** | `@capacitor/preferences` en nativo y `localStorage` en web | `src/app/core/storage/` |
| **Protección de vistas privadas** | `authGuard`, `guestGuard` y `adminGuard` | `src/app/core/guards/`, `app.routes.ts` |
| **Logout seguro** | `signOut` de Supabase: elimina la sesión y los tokens del almacenamiento | Pestaña *Perfil* |
| **CRUD operativo** | Documentos SOAT/RTM: crear, consultar, editar y eliminar. Motos: crear, consultar y eliminar (borra en cascada sus documentos y registros). Altas de combustible y mantenimiento | `src/app/features/shell/document-detail/`, `soat-form/`, `rtm-form/`, `moto-form/`, `moto-detail/` |
| **Capacitor / Android** | `npx cap sync android`, ejecución nativa y **APK instalable** publicada en *Releases* | carpeta `android/`, [RodApp.apk](https://github.com/newolad-sys/RodApp_Hibrido/releases/download/v1.0/RodApp.apk) |
| **Historial colaborativo** | Commits de los tres integrantes | pestaña *Commits* del repositorio |

### Seguridad

- Las contraseñas las gestiona Supabase Auth (hash + salt); nunca se guardan en tablas propias.
- Cada tabla tiene **Row Level Security**: un usuario solo accede a sus propios datos.
- En el código solo se incluye la clave pública (*anon / publishable*); no hay claves de servicio.

---

## 4. Evidencias

> Las capturas están en `docs/capturas/`. _Reemplazar los nombres si cambian._

### 4.1 Aplicación en el navegador (Web)

| Login | Inicio | Mapa |
|---|---|---|
| ![Login web](docs/capturas/web-login.png) | ![Inicio web](docs/capturas/web-inicio.png) | ![Mapa web](docs/capturas/web-mapa.png) |

### 4.2 Aplicación en Android

| Login | Inicio | Mapa |
|---|---|---|
| ![Login Android](docs/capturas/android-login.png) | ![Inicio Android](docs/capturas/android-inicio.png) | ![Mapa Android](docs/capturas/android-mapa.png) |

![Proyecto abierto en Android Studio](docs/capturas/android-studio.png)

### 4.3 Pruebas de autenticación y de servicios

| Evidencia | Captura |
|---|---|
| Registro de usuario | ![Registro](docs/capturas/auth-registro.png) |
| Inicio de sesión con Google | ![Google](docs/capturas/auth-google.png) |
| Usuario creado en Supabase (*Authentication > Users*) | ![Usuarios](docs/capturas/supabase-usuarios.png) |
| Ruta calculada y clima (OSRM + Open-Meteo) | ![Ruta y clima](docs/capturas/api-ruta-clima.png) |
| CRUD de documentos (crear / editar / eliminar) | ![CRUD](docs/capturas/crud-documentos.png) |

---

## 5. Instrucciones de despliegue y ejecución

### Requisitos

- **Node.js 20** (ver `.nvmrc`) y npm 10+
- **Android Studio** con un emulador (AVD) o un celular con depuración USB
- Git

### 5.1 Clonar e instalar

```bash
git clone https://github.com/newolad-sys/RodApp_Hibrido.git
cd RodApp_Hibrido
npm install
```

### 5.2 Configurar el backend (Supabase)

> ℹ️ Las credenciales commiteadas apuntan al proyecto Supabase
> `smkhwldylnztluitsciz`, que ya tiene aplicadas todas las migraciones de
> `supabase/migrations/` y la Edge Function desplegada: **para ejecutar la app no hace
> falta configurar nada**. Los pasos de abajo son solo para montar un proyecto propio.
> Si la app muestra *"Sin conexión con el servidor"*, revisa primero que el
> proyecto siga vivo: `curl -i https://smkhwldylnztluitsciz.supabase.co/auth/v1/health`.

1. Edita `src/environments/environment.ts` (y `environment.prod.ts`) con la **URL** y la
   clave pública *anon* de tu proyecto Supabase.
2. Aplica las migraciones de `supabase/migrations/` (tablas, RLS, trigger de perfil, panel
   de administración y caché del RUNT):

   ```bash
   npx supabase link --project-ref TU_PROJECT_REF
   npm run db:push
   ```

3. En **Authentication > URL Configuration**, deja la *Site URL* en
   `http://localhost:8100` y agrega estas *Redirect URLs*:
   - `http://localhost:8100/auth/callback`
   - `http://localhost:8100/auth/restablecer`
   - `com.rodapp.hibrido://auth/callback`
   - `com.rodapp.hibrido://auth/restablecer`
4. En **Authentication > Sign In / Providers** habilita **Google** con el *Client ID* y el
   *Client Secret* de un cliente OAuth "Aplicación web" de Google Cloud, cuya URI de
   redirección autorizada sea `https://TU_PROJECT_REF.supabase.co/auth/v1/callback`.
5. Despliega la consulta al RUNT. Sin secretos funciona en **modo `mock`** (datos de
   prueba); para datos reales se necesita una API key de [PlacApi](https://placapi.com):

   ```bash
   npx supabase functions deploy consulta-runt
   npx supabase secrets set PLACAPI_MODE=live PLACAPI_KEY=pk_live_...   # opcional
   ```

> **Nota:** si *Confirm email* está activo, el registro envía un correo de confirmación. Con
> el correo por defecto de Supabase el envío es limitado; para pruebas se puede desactivar
> esa opción o configurar un SMTP propio.

### 5.3 Ejecutar en el navegador

```bash
ionic serve          # → http://localhost:8100 (requiere `npm i -g @ionic/cli`)
npm start            # alternativa sin la CLI de Ionic, mismo puerto
```

### 5.4 Compilar

```bash
npm run build        # genera la carpeta /www
```

### 5.5 Ejecutar en Android

```bash
npm run build
npx cap sync android     # copia /www y los plugins al proyecto nativo
npx cap open android     # abre Android Studio
```

En Android Studio espera el *Gradle sync*, elige el emulador o el dispositivo y presiona ▶.
Atajo equivalente: `npm run android`.

El `AndroidManifest.xml` ya incluye:

- el *intent-filter* del deep link `com.rodapp.hibrido://auth` (retorno del login con Google);
- los permisos de **ubicación** y de **notificaciones**.

**Generar la APK desde la terminal** (Windows / PowerShell, sin abrir Android Studio):

```powershell
npm run build
npx cap sync android
$env:JAVA_HOME = "C:\Program Files\Android\Android Studio\jbr"   # Java 21 de Android Studio
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
cd android
.\gradlew.bat assembleDebug
cd ..
# Resultado: android\app\build\outputs\apk\debug\app-debug.apk
```

El proyecto usa **Gradle 8.9**, que requiere Java 17 a 22: si el Java del sistema es más
nuevo, hay que apuntar `JAVA_HOME` al que trae Android Studio, como arriba.

### 5.6 Instalar la APK en un celular

| | |
|---|---|
| **Descarga** | [RodApp.apk (v1.0)](https://github.com/newolad-sys/RodApp_Hibrido/releases/download/v1.0/RodApp.apk) — también en la sección *Releases* del repositorio |
| **Versiones de Android** | 5.1 (API 22) a 14 (API 34), incluida Android 12 (API 31) |
| **Tipo** | APK de depuración (*debug*), firmada con la clave de desarrollo; no se distribuye por Play Store |

1. Descarga la APK en el celular (o cópiala por cable USB).
2. Ábrela desde *Archivos* / *Descargas*. Android pedirá **permitir instalar apps de esta
   fuente**: actívalo.
3. Si **Play Protect** advierte que la app es desconocida, elige **Instalar de todas formas**.
4. Al abrir la app, acepta los permisos de **ubicación** (mapa) y **notificaciones**
   (recordatorios de vencimiento).

> El inicio de sesión con Google solo admite las cuentas registradas como *usuarios de
> prueba* en Google Cloud (ver [Limitaciones](#7-limitaciones-conocidas-y-trabajo-futuro)).
> El registro con correo y contraseña funciona para cualquier cuenta.

---

## 6. Estructura del código

```
src/app/
├── core/                      # Servicios singleton, sin UI
│   ├── models/                  # Interfaces de dominio
│   ├── services/                # supabase, auth, motos, admin, notificaciones…
│   ├── storage/                 # Adaptador de sesión (web / nativo)
│   └── guards/                  # authGuard, guestGuard, adminGuard
├── shared/                    # Componentes, iconos y utilidades reutilizables
└── features/
    ├── auth/                    # login · registro · recuperar · callback OAuth
    ├── admin/                   # panel de administración de usuarios
    └── shell/                   # tabs: inicio · garaje · mapa · historial · perfil
                                 # + formularios (moto, SOAT, RTM, combustible, mantenimiento)
supabase/                      # migraciones SQL, configuración y Edge Function consulta-runt
android/                       # proyecto nativo generado por Capacitor
```

---

## 7. Limitaciones conocidas y trabajo futuro

- El servidor público de OSRM y Nominatim son de uso moderado; en producción conviene un
  servidor propio o un proveedor de pago.
- La consulta al RUNT con datos reales consume créditos de PlacApi (1 por consulta); sin
  créditos se usa el modo `mock`, que devuelve datos de prueba marcados como ficticios.
- El inicio de sesión con Google está en modo *Prueba* en Google Cloud: solo pueden entrar
  las cuentas registradas como usuarios de prueba hasta publicar la aplicación.
- Versión iOS no probada (no se dispuso de macOS).
- Pruebas automáticas limitadas.

---

## 8. Documentación adicional

- [`supabase/README.md`](supabase/README.md) — esquema de base de datos y políticas RLS.
- [`AVANCES.md`](AVANCES.md) — registro de avances del proyecto.
- [`CONTRIBUTING.md`](CONTRIBUTING.md) — flujo de ramas y guía para colaborar.
