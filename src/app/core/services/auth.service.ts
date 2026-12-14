import { Injectable, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

import { environment } from '@env/environment';
import { SupabaseService } from './supabase.service';
import { Perfil, RegistroPayload, SesionActual } from '../models/models';

/**
 * Tope de espera del arranque. Si Supabase no responde (sin red, servidor
 * caido, refresco de token que reintenta hasta 30 s) la app se muestra igual,
 * sin sesion, en vez de quedarse en blanco.
 */
export const INIT_TIMEOUT_MS = 8000;

/**
 * Servicio de autenticacion de RodApp.
 *
 * Centraliza TODO lo relacionado con la identidad del usuario:
 *   - registro con correo + contrasena
 *   - inicio de sesion con correo + contrasena
 *   - inicio de sesion con Google (OAuth), tanto en web como en movil
 *   - cierre de sesion
 *   - estado reactivo de la sesion (signals) para guards y plantillas
 *
 * Reglas de uso correcto de la BD (Supabase):
 *   - La contrasena NUNCA se guarda en tablas: la gestiona `auth.users` (hash + salt).
 *   - Tras crear el usuario, se crea/actualiza su fila en la tabla `users`
 *     (perfil de negocio) usando el MISMO id que `auth.users.id`.
 *   - La sesion se persiste con el adaptador de almacenamiento del cliente
 *     (Preferences en nativo, localStorage en web); no la guardamos nosotros.
 */
@Injectable({ providedIn: 'root' })
export class AuthService {
  private readonly supabase = inject(SupabaseService);
  private readonly router = inject(Router);

  /** Sesion actual de Supabase (o null si no hay). Signal -> reactivo en templates. */
  private readonly _session = signal<Session | null>(null);
  /** Perfil de negocio (tabla `users`) del usuario actual. */
  private readonly _perfil = signal<Perfil | null>(null);
  /** Indica que ya se resolvio la sesion inicial (evita parpadeos en los guards). */
  private readonly _ready = signal(false);
  /**
   * Motivo de suspension pendiente de mostrar en el login (cadena vacia si el
   * admin no dio motivo; null si no hay aviso).
   */
  private readonly _avisoSuspension = signal<string | null>(null);
  /**
   * Carga de perfil en curso o terminada (para `esperarPerfil`). Resuelve
   * `false` si el perfil resulto suspendido y se cerro la sesion.
   */
  private perfilEnCurso: Promise<boolean> = Promise.resolve(true);
  /**
   * Usuario cuyo perfil ya se pidio. Evita repetir la consulta cuando la misma
   * sesion llega por varios caminos (INITIAL_SESSION, `getSession()` en
   * `init()`, `loginWithEmail()` tras SIGNED_IN).
   */
  private perfilPedidoPara: string | null = null;
  /** true mientras hay una consulta de perfil en vuelo (nunca se lanzan dos a la vez). */
  private perfilEnVuelo = false;
  /** Se resuelve una sola vez, cuando `init()` termina (bien, con error o por tope). */
  private resolverInicio!: () => void;
  private readonly inicio = new Promise<void>((resolve) => (this.resolverInicio = resolve));
  /**
   * true desde que Supabase canjea un enlace de "recuperar contrasena"
   * (evento PASSWORD_RECOVERY) hasta que el usuario fija la nueva clave.
   * Permite llevarlo a `/auth/restablecer` aunque el enlace aterrice en otra ruta.
   */
  private readonly _enRecuperacion = signal(false);
  readonly enRecuperacion = this._enRecuperacion.asReadonly();

  /** true cuando hay un usuario autenticado. */
  readonly isAuthenticated = computed(() => this._session() !== null);
  /** true cuando `init()` ya termino la primera comprobacion. */
  readonly isReady = this._ready.asReadonly();
  readonly perfil = this._perfil.asReadonly();
  /** true si el perfil actual es administrador (habilita el panel de admin). */
  readonly isAdmin = computed(() => this._perfil()?.rol === 'admin' && !this._perfil()?.suspendido);
  readonly avisoSuspension = this._avisoSuspension.asReadonly();

  /** Vista compacta de la sesion para plantillas (perfil, header, etc.). */
  readonly sesion = computed<SesionActual | null>(() => {
    const s = this._session();
    if (!s) return null;
    const p = this._perfil();
    const meta: Record<string, unknown> = s.user.user_metadata ?? {};
    return {
      userId: s.user.id,
      email: s.user.email ?? null,
      nombre: p?.name ?? (meta['full_name'] as string) ?? (meta['name'] as string) ?? null,
      avatarUrl: p?.avatar_url ?? (meta['avatar_url'] as string) ?? null,
    };
  });

  /**
   * Inicializa el estado de sesion. Se llama una sola vez al arrancar la app
   * (ver el proveedor `APP_INITIALIZER` en app.config.ts).
   *
   * Nunca rechaza: si Supabase falla o tarda mas de `INIT_TIMEOUT_MS`, la app
   * arranca sin sesion (los guards llevan a /login) en lugar de quedar en blanco.
   */
  async init(): Promise<void> {
    try {
      // 1. Suscripcion a cambios (login, logout, refresh de token, OAuth...).
      //    Va ANTES de leer la sesion: si la URL trae un `?code=` de un enlace de
      //    recuperacion, el SDK lo canjea al arrancar y emite PASSWORD_RECOVERY
      //    una sola vez; suscribirse despues hacia que ese evento se perdiera.
      this.supabase.client.auth.onAuthStateChange((event: AuthChangeEvent, session) => {
        if (event === 'PASSWORD_RECOVERY') this._enRecuperacion.set(true);
        if (event === 'SIGNED_OUT') this._enRecuperacion.set(false);
        // TOKEN_REFRESHED (cada hora) y SIGNED_IN (tambien al volver a la
        // pestana) revalidan el perfil: asi se detecta una cuenta suspendida
        // mientras esta en uso. Los demas eventos reutilizan la carga hecha.
        this.aplicarSesion(session, event === 'TOKEN_REFRESHED' || event === 'SIGNED_IN');
      });

      // 2. Sesion ya persistida (usuario que vuelve a abrir la app), con tope.
      let tope: ReturnType<typeof setTimeout> | undefined;
      const seAgotoElTiempo = await Promise.race([
        this.restaurarSesion().then(() => false),
        new Promise<boolean>((resolve) => (tope = setTimeout(() => resolve(true), INIT_TIMEOUT_MS))),
      ]);
      clearTimeout(tope);
      if (seAgotoElTiempo) {
        console.warn(`[AuthService] Supabase no respondio en ${INIT_TIMEOUT_MS} ms; se arranca sin sesion.`);
      }
    } catch (error) {
      console.error('[AuthService] Fallo al iniciar la sesion; se arranca sin sesion.', error);
    } finally {
      this._ready.set(true);
      this.resolverInicio();
    }
  }

  /**
   * Resuelve cuando `init()` termino. Los guards la usan: es una sola promesa
   * compartida, asi que despues del arranque no esperan nada.
   */
  esperarInicio(): Promise<void> {
    return this.inicio;
  }

  /** Resuelve cuando la sesion inicial y el perfil del usuario ya estan cargados. */
  async esperarPerfil(): Promise<void> {
    await this.inicio;
    await this.perfilEnCurso;
  }

  /** Lee y limpia el aviso de cuenta suspendida (lo muestra el login una vez). */
  consumirAvisoSuspension(): string | null {
    const aviso = this._avisoSuspension();
    this._avisoSuspension.set(null);
    return aviso;
  }

  /* ===================== Registro con correo ===================== */

  /**
   * Crea la cuenta en `auth.users` y su fila de perfil en `users`.
   * @returns `{ needsEmailConfirmation }` -> si el proyecto exige confirmar el correo,
   *          no habra sesion hasta que el usuario haga clic en el enlace.
   */
  async registerWithEmail(payload: RegistroPayload): Promise<{ needsEmailConfirmation: boolean }> {
    const { data, error } = await this.supabase.client.auth.signUp({
      email: payload.email.trim(),
      password: payload.password,
      options: {
        // Se guarda en `auth.users.user_metadata`; util antes de tener fila en `users`.
        data: { 
          nombre: payload.nombre.trim(),
          apellido: payload.apellido?.trim() || null,
          full_name: [payload.nombre, payload.apellido].filter(Boolean).join(' ').trim(),
        },
        emailRedirectTo: this.redirectUrl(),
      },
    });

    if (error) throw error;

    // Si ya hay usuario, sembramos su perfil de negocio.
    if (data.user) {
      const perfil: Perfil = {
        id: data.user.id,
        name: payload.nombre.trim(),
        lastname: payload.apellido?.trim() || null,
        correo: payload.email.trim(),
        rol: 'user',
      };
      const { error: perfilError } = await this.supabase.upsertPerfil(perfil);
      // No abortamos el registro por un fallo de perfil (se puede reintentar al entrar).
      if (perfilError) console.warn('[AuthService] No se pudo crear el perfil:', perfilError.message);
    }

    return { needsEmailConfirmation: !data.session };
  }

  /* ================== Inicio de sesion con correo ================== */

  async loginWithEmail(email: string, password: string): Promise<void> {
    const { data, error } = await this.supabase.client.auth.signInWithPassword({
      email: email.trim(),
      password,
    });
    if (error) throw error;

    // Una cuenta suspendida por un admin no puede entrar aunque la clave sea
    // correcta. Se reutiliza la carga de perfil que ya disparo el evento
    // SIGNED_IN (misma promesa): no se consulta la tabla `users` dos veces.
    // `aplicarSesion` es idempotente; cubre el caso de que el evento no llegue.
    this.aplicarSesion(data.session);
    const permitido = await this.perfilEnCurso;
    if (!permitido) throw new Error('cuenta_suspendida');
    // `onAuthStateChange` actualiza los signals automaticamente.
  }

  /* ================== Inicio de sesion con Google ================= */

  /**
   * Login con Google (OAuth 2.0 / OpenID Connect via Supabase).
   *
   * - WEB: `signInWithOAuth` redirige el navegador a Google y luego a
   *   `redirectWeb`. El SDK (detectSessionInUrl) intercambia el `code` por
   *   la sesion al cargar `/auth/callback`.
   * - NATIVO: abrimos la URL de Google en el navegador del sistema
   *   (`@capacitor/browser`). Google redirige al deep link
   *   `com.rodapp.hibrido://auth/callback`, que capturamos en AppComponent y
   *   pasamos a `completeOAuthFromUrl()`.
   */
  async loginWithGoogle(): Promise<void> {
    const isNative = Capacitor.isNativePlatform();

    const { data, error } = await this.supabase.client.auth.signInWithOAuth({
      provider: 'google',
      options: {
        redirectTo: this.redirectUrl(),
        skipBrowserRedirect: isNative,
        queryParams: { access_type: 'offline', prompt: 'select_account' },
      },
    });

    if (error) throw error;

    if (isNative && data?.url) {
      await Browser.open({ url: data.url, presentationStyle: 'popover' });
    }
    // En web el navegador ya se esta redirigiendo; no hay mas que hacer aqui.
  }

  /**
   * Completa el login con Google en NATIVO: recibe la URL del deep link
   * (`com.rodapp.hibrido://auth/callback?code=...`) e intercambia el codigo
   * por una sesion valida.
   */
  async completeOAuthFromUrl(url: string): Promise<void> {
    try {
      await Browser.close();
    } catch {
      /* En algunas plataformas el navegador ya esta cerrado; se ignora. */
    }

    await this.canjearCodigoDeUrl(url);
  }

  /* ===================== Recuperar contrasena ===================== */

  /**
   * Paso 1: envia al correo un enlace de recuperacion (Supabase Auth).
   * Con PKCE el enlace vuelve a `/auth/restablecer?code=...` (web) o al deep
   * link `com.rodapp.hibrido://auth/restablecer?code=...` (nativo); ese `code`
   * se canjea por una sesion temporal que permite fijar la nueva contrasena.
   *
   * Supabase responde igual exista o no el correo, para no revelar que
   * cuentas estan registradas (la UI debe mostrar un mensaje neutro).
   */
  async solicitarRecuperacion(email: string): Promise<void> {
    const { error } = await this.supabase.client.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: this.resetRedirectUrl(),
    });
    if (error) throw error;
  }

  /**
   * Paso 2: con la sesion de recuperacion ya activa, guarda la nueva contrasena.
   * Supabase la almacena con hash en `auth.users`; nunca pasa por nuestras tablas.
   */
  async actualizarPassword(nuevaPassword: string): Promise<void> {
    const { error } = await this.supabase.client.auth.updateUser({ password: nuevaPassword });
    if (error) throw error;
    this._enRecuperacion.set(false);
  }

  /**
   * Canjea el `code` de un deep link nativo (OAuth o recuperacion) por sesion.
   * Devuelve false si la URL no trae codigo.
   */
  async canjearCodigoDeUrl(url: string): Promise<boolean> {
    const code = new URL(url).searchParams.get('code');
    if (!code) return false;
    const { error } = await this.supabase.client.auth.exchangeCodeForSession(code);
    if (error) throw error;
    return true;
  }

  /* ============================ Perfil ============================= */

  /** Actualiza nombre/apellido del perfil actual (tabla `users`) y refresca el signal local. */
  async actualizarPerfil(cambios: { name: string; lastname?: string | null }): Promise<void> {
    const userId = this._session()?.user.id;
    if (!userId) throw new Error('No hay sesion activa.');

    const { error } = await this.supabase.updatePerfil(userId, cambios);
    if (error) throw error;

    this._perfil.update((perfil) => (perfil ? { ...perfil, ...cambios } : perfil));
  }

  /* ========================= Cerrar sesion ======================== */

  /**
   * Cierra la sesion: revoca el token en Supabase y limpia el almacenamiento
   * local (lo hace el propio SDK a traves del storage adapter).
   */
  async logout(): Promise<void> {
    const { error } = await this.supabase.client.auth.signOut();
    if (error) throw error;
    this.aplicarSesion(null);
  }

  /* ============================ Internos ========================== */

  /**
   * Lee la sesion persistida al arrancar. Errores y fallos de red se registran
   * y se tratan como "sin sesion"; nunca se propagan a `init()`.
   */
  private async restaurarSesion(): Promise<void> {
    try {
      const { data, error } = await this.supabase.client.auth.getSession();
      if (error) throw error;
      // Si llega tarde (ya se agoto el tope), manda `onAuthStateChange`.
      if (this._ready()) return;
      this.aplicarSesion(data.session);
      if (data.session) await this.perfilEnCurso;
    } catch (error) {
      console.error('[AuthService] No se pudo restaurar la sesion:', error);
    }
  }

  /**
   * Unico punto que actualiza la sesion local y dispara (o limpia) el perfil.
   * @param revalidar true para volver a pedir el perfil aunque ya se tenga
   *   (si no hay otra consulta en vuelo).
   */
  private aplicarSesion(session: Session | null, revalidar = false): void {
    this._session.set(session);
    if (session) {
      void this.asegurarPerfil(session, revalidar);
    } else {
      this.perfilPedidoPara = null;
      this.perfilEnVuelo = false;
      this.perfilEnCurso = Promise.resolve(true);
      this._perfil.set(null);
    }
  }

  /**
   * Pide el perfil sin duplicar consultas: si ya se pidio para ese usuario
   * devuelve la misma promesa, salvo que `revalidar` sea true y no haya otra
   * en vuelo. Si la carga falla, se olvida el id para reintentar con el
   * siguiente evento de sesion.
   * @returns false si la cuenta esta suspendida (y ya se cerro la sesion).
   */
  private asegurarPerfil(session: Session, revalidar = false): Promise<boolean> {
    const userId = session.user.id;
    if (this.perfilPedidoPara === userId && (!revalidar || this.perfilEnVuelo)) {
      return this.perfilEnCurso;
    }

    this.perfilPedidoPara = userId;
    this.perfilEnVuelo = true;
    const carga = this.cargarPerfil(session)
      .catch((error) => {
        console.error('[AuthService] No se pudo cargar el perfil:', error);
        if (this.perfilPedidoPara === userId) this.perfilPedidoPara = null;
        return true;
      })
      .finally(() => {
        if (this.perfilEnCurso === carga) this.perfilEnVuelo = false;
      });
    this.perfilEnCurso = carga;
    return carga;
  }

  /**
   * Carga (o crea si falta) la fila de perfil del usuario en la tabla `users`.
   * @returns false si el perfil esta suspendido.
   */
  private async cargarPerfil(session: Session): Promise<boolean> {
    const { data, error } = await this.supabase.getPerfil(session.user.id);

    // La sesion cambio mientras llegaba la respuesta (logout u otro usuario):
    // no se pisa el perfil del estado actual.
    if (this._session()?.user.id !== session.user.id) return true;

    if (data) {
      if ((data as Perfil).suspendido) {
        await this.cerrarPorSuspension(data as Perfil, this._ready());
        return false;
      }
      this._perfil.set(data as Perfil);
      return true;
    }

    // Error real (red, RLS, servidor): se propaga para poder reintentar.
    if (error && error.code !== 'PGRST116' /* no rows */) throw error;

    // No existe fila de perfil (p. ej. primer login con Google) -> la creamos.
    const meta: Record<string, unknown> = session.user.user_metadata ?? {};
    const nombreCompleto = ((meta['full_name'] ?? meta['name'] ?? '') as string).trim();
    const [name, ...rest] = nombreCompleto.split(' ');
    const nuevo: Perfil = {
      id: session.user.id,
      name: name || session.user.email?.split('@')[0] || 'Motero',
      lastname: rest.join(' ') || null,
      correo: session.user.email ?? null,
      avatar_url: (meta['avatar_url'] as string) ?? null,
      rol: 'user',
    };
    const { data: creado } = await this.supabase.upsertPerfil(nuevo);
    this._perfil.set((creado as Perfil) ?? nuevo);
    return true;
  }

  /**
   * Saca de la app a un usuario suspendido: cierra la sesion local y deja un
   * aviso para el login. `navegar` es false durante el arranque (los guards
   * ya lo mandan a /login). En el login con correo la pagina ya esta en
   * /login, asi que navegar no cambia de vista y la pagina muestra el error.
   */
  private async cerrarPorSuspension(perfil: Perfil, navegar: boolean): Promise<void> {
    this._avisoSuspension.set(perfil.suspendido_motivo ?? '');
    await this.supabase.client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    this.aplicarSesion(null);
    if (navegar) {
      // Un fallo de navegacion no debe ocultar que la cuenta esta suspendida.
      await this.router
        .navigateByUrl('/login', { replaceUrl: true })
        .catch((error) => console.error('[AuthService] No se pudo volver a /login:', error));
    }
  }

  /**
   * Devuelve el redirect OAuth correcto segun la plataforma.
   * En web se usa el origen real donde corre la app (localhost:8100 en
   * desarrollo, el dominio desplegado en produccion), asi no depende de un
   * valor fijo en `environment` que puede quedar desactualizado.
   */
  private redirectUrl(): string {
    return Capacitor.isNativePlatform()
      ? environment.auth.redirectNative
      : `${window.location.origin}/auth/callback`;
  }

  /** Destino del enlace de recuperacion de contrasena segun la plataforma. */
  private resetRedirectUrl(): string {
    return Capacitor.isNativePlatform()
      ? environment.auth.redirectNativeReset
      : `${window.location.origin}/auth/restablecer`;
  }
}
