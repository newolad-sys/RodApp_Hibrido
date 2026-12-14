# Guía para contribuir

Este documento es para el equipo: cómo levantar el proyecto, cómo está
organizado el trabajo y qué falta por hacer. Las reglas técnicas del código
(arquitectura, convenciones, problemas conocidos) están en
[`CLAUDE.md`](CLAUDE.md).

## 1. Poner el proyecto a andar

Requisitos: Node 20 (`.nvmrc`), Git y Google Chrome (para las pruebas).

```bash
git clone https://github.com/newolad-sys/RodApp_Hibrido.git
cd RodApp_Hibrido
git checkout Oscar        # rama de integración
npm ci                    # instala exactamente lo de package-lock.json
npm start                 # http://localhost:8100
```

> El repo antiguo `newolad/RodApp_Hibrido` ya no se usa. Si lo tenías
> clonado, apunta tu copia al nuevo:
> `git remote set-url origin https://github.com/newolad-sys/RodApp_Hibrido.git`.

La URL y la anon key del proyecto Supabase (`smkhwldylnztluitsciz`) ya están
en `src/environments/environment.ts`: la anon key es pública por diseño (RLS
protege los datos). Para tocar el esquema, la Edge Function o sus secretos,
pide acceso de colaborador al proyecto de Supabase
(`supabase/README.md` explica el flujo con `npx supabase`).

## 2. Flujo de ramas

- `main` — lo que ve el profesor. **No se hace push ni PR a `main`**: el
  responsable la adelanta con `git merge --ff-only Oscar` cuando corresponde.
- `Oscar` — rama de integración. Trabaja en una rama propia creada desde
  `Oscar` (`git checkout -b tu-nombre/lo-que-vayas-a-hacer`) y abre un PR
  contra `Oscar`.
- PRs pequeños y con un solo tema: son más fáciles de revisar.
- Commits en español y en imperativo ("Agrega...", "Corrige...").

## 3. Antes de abrir un PR

```bash
npm run build                                          # debe compilar sin errores
npx ng test --watch=false --browsers=ChromeHeadless    # todas las pruebas en verde
```

- Si cambias lógica en un servicio, agrega o ajusta su `*.spec.ts`. Usa un
  doble de `SupabaseService` (ver `src/app/core/services/auth.service.spec.ts`):
  las pruebas nunca deben llamar al proyecto real.
- Si tu cambio toca Supabase (tablas, RLS, funciones), crea una migración
  nueva en vez de editar el esquema a mano desde el Dashboard:

  ```bash
  npx supabase migration new nombre_de_tu_cambio
  npm run db:push
  ```

  (Ver [`supabase/README.md`](supabase/README.md) para el detalle del flujo.)
- Si corriste `npx cap sync`, descarta los cambios de fin de línea en
  `android/app/capacitor.build.gradle` y `android/capacitor.settings.gradle`
  con `git restore`.

## 4. Dónde mirar antes de empezar

| Quiero... | Mirar |
|---|---|
| Reglas del código, arquitectura y comandos | [`CLAUDE.md`](CLAUDE.md) |
| Entender qué hay hecho y qué falta | [`AVANCES.md`](AVANCES.md) |
| Ver el inventario de pantallas y su estado | [`mockups/VISTAS.md`](mockups/VISTAS.md) |
| Entender el esquema de base de datos, RLS y la Edge Function | [`supabase/README.md`](supabase/README.md) |
| Instalar o generar la APK | [`README.md`](README.md) §5.5 y §5.6 |
| Ver los mockups de Figma | enlace en `AVANCES.md` §2.7 |

## 5. Pendientes (buenos puntos de entrada)

En este orden:

1. **Seguridad en Supabase:** revisar las políticas RLS de cada tabla, las RPC
   de admin y los avisos del *Security Advisor* del Dashboard.
2. **ESLint y pruebas:** `npm run lint` aún no funciona (falta
   `@angular-eslint`). Hoy solo hay pruebas de `AuthService` y de
   `auth-error.util`: faltan guards, servicios de datos y páginas clave.
3. **Estilos:** `map.page.scss` y `admin-users.page.scss` superan el
   presupuesto de 6 kB. Revisar también la consistencia visual con Figma.

Otros:

- Probar en el celular el login con Google y el enlace de recuperar contraseña
  (deep link `com.rodapp.hibrido://`).
- Quitar la ruta temporal `/mapa-demo`.
- Pantallas del inventario que faltan (`mockups/VISTAS.md`).
- iOS: no generado (`npx cap add ios`, requiere macOS).

## 6. Convenciones del código

- Todo standalone (sin `NgModules`), estado con **signals** y `inject()`.
- Un solo cliente Supabase compartido (`core/services/supabase.service.ts`);
  no instancies otro.
- Iconos centralizados en `shared/ui/app-icons.ts`: no importes iconos de
  Ionicons sueltos en cada página.
- Los mensajes de error de Supabase se traducen en `shared/utils/`: si agregas
  un caso nuevo, mapéalo ahí en vez de mostrar el mensaje crudo.
- Los guards esperan `AuthService.esperarInicio()`; no agregues esperas
  propias con `setInterval`.
