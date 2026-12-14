import { TestBed, fakeAsync, flushMicrotasks, tick } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { AuthChangeEvent, Session } from '@supabase/supabase-js';

import { AuthService, INIT_TIMEOUT_MS } from './auth.service';
import { SupabaseService } from './supabase.service';

type Oyente = (event: AuthChangeEvent, session: Session | null) => void;

/** Sesion minima con lo que usa AuthService. */
function sesion(id = 'u1'): Session {
  return { user: { id, email: `${id}@rodapp.co`, user_metadata: {} } } as unknown as Session;
}

/** Doble de SupabaseService: solo lo que toca el arranque y el login. */
function crearSupabaseFalso() {
  let oyente: Oyente = () => undefined;
  const auth = {
    onAuthStateChange: jasmine.createSpy('onAuthStateChange').and.callFake((cb: Oyente) => {
      oyente = cb;
      return { data: { subscription: { unsubscribe: () => undefined } } };
    }),
    getSession: jasmine
      .createSpy('getSession')
      .and.resolveTo({ data: { session: null }, error: null }),
    signInWithPassword: jasmine.createSpy('signInWithPassword'),
    signOut: jasmine.createSpy('signOut').and.resolveTo({ error: null }),
  };
  return {
    client: { auth },
    getPerfil: jasmine
      .createSpy('getPerfil')
      .and.resolveTo({ data: { id: 'u1', name: 'Ana', rol: 'user' }, error: null }),
    upsertPerfil: jasmine.createSpy('upsertPerfil'),
    /** Simula un evento del SDK (INITIAL_SESSION, SIGNED_IN, TOKEN_REFRESHED...). */
    emitir: (event: AuthChangeEvent, s: Session | null) => oyente(event, s),
  };
}

describe('AuthService (arranque)', () => {
  let supa: ReturnType<typeof crearSupabaseFalso>;
  let auth: AuthService;

  beforeEach(() => {
    supa = crearSupabaseFalso();
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: SupabaseService, useValue: supa }],
    });
    auth = TestBed.inject(AuthService);
    spyOn(console, 'error');
    spyOn(console, 'warn');
  });

  it('arranca sin sesion si getSession lanza un error', async () => {
    supa.client.auth.getSession.and.rejectWith(new TypeError('Failed to fetch'));

    await expectAsync(auth.init()).toBeResolved();

    expect(auth.isReady()).toBeTrue();
    expect(auth.isAuthenticated()).toBeFalse();
    await expectAsync(auth.esperarInicio()).toBeResolved();
  });

  it('arranca sin sesion si getSession devuelve un error', async () => {
    supa.client.auth.getSession.and.resolveTo({
      data: { session: null },
      error: { message: 'servidor caido' },
    });

    await auth.init();

    expect(auth.isReady()).toBeTrue();
    expect(auth.isAuthenticated()).toBeFalse();
  });

  it('arranca sin sesion si onAuthStateChange lanza al suscribirse', async () => {
    supa.client.auth.onAuthStateChange.and.throwError('cliente sin configurar');

    await expectAsync(auth.init()).toBeResolved();
    expect(auth.isReady()).toBeTrue();
  });

  it('no se queda esperando si Supabase no responde (tope de arranque)', fakeAsync(() => {
    supa.client.auth.getSession.and.returnValue(new Promise(() => undefined));
    let termino = false;
    void auth.init().then(() => (termino = true));

    tick(INIT_TIMEOUT_MS - 1);
    expect(termino).toBeFalse();
    tick(1);
    flushMicrotasks();

    expect(termino).toBeTrue();
    expect(auth.isReady()).toBeTrue();
  }));

  it('al arrancar pide el perfil una sola vez (SIGNED_IN + INITIAL_SESSION + getSession)', async () => {
    const s = sesion();
    let responder!: (r: unknown) => void;
    supa.getPerfil.and.returnValue(new Promise((r) => (responder = r)));
    supa.client.auth.getSession.and.callFake(async () => {
      supa.emitir('SIGNED_IN', s); // _recoverAndRefresh del SDK
      supa.emitir('INITIAL_SESSION', s);
      return { data: { session: s }, error: null };
    });

    const arranque = auth.init();
    await Promise.resolve();
    supa.emitir('TOKEN_REFRESHED', s); // llega mientras la consulta sigue en vuelo
    responder({ data: { id: 'u1', name: 'Ana', rol: 'user' }, error: null });
    await arranque;

    expect(supa.getPerfil).toHaveBeenCalledTimes(1);
    expect(auth.perfil()?.name).toBe('Ana');
  });

  it('INITIAL_SESSION repetido no vuelve a pedir el perfil', async () => {
    await auth.init();
    supa.emitir('INITIAL_SESSION', sesion());
    await auth.esperarPerfil();
    supa.emitir('INITIAL_SESSION', sesion());
    supa.emitir('USER_UPDATED', sesion());
    await auth.esperarPerfil();

    expect(supa.getPerfil).toHaveBeenCalledTimes(1);
  });

  it('TOKEN_REFRESHED revalida el perfil y expulsa una cuenta suspendida en uso', async () => {
    await auth.init();
    supa.emitir('SIGNED_IN', sesion());
    await auth.esperarPerfil();
    expect(auth.isAuthenticated()).toBeTrue();

    supa.getPerfil.and.resolveTo({
      data: { id: 'u1', name: 'Ana', rol: 'user', suspendido: true, suspendido_motivo: null },
      error: null,
    });
    supa.emitir('TOKEN_REFRESHED', sesion());
    await auth.esperarPerfil();

    expect(supa.getPerfil).toHaveBeenCalledTimes(2);
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.consumirAvisoSuspension()).toBe('');
  });

  it('ignora un perfil que llega despues de cerrar sesion', async () => {
    let responder!: (r: unknown) => void;
    supa.getPerfil.and.returnValue(new Promise((r) => (responder = r)));
    await auth.init();
    supa.emitir('SIGNED_IN', sesion());
    supa.emitir('SIGNED_OUT', null);
    responder({ data: { id: 'u1', name: 'Ana', rol: 'user' }, error: null });
    await new Promise((r) => setTimeout(r)); // deja terminar la carga pendiente

    expect(supa.getPerfil).toHaveBeenCalledTimes(1);
    expect(auth.perfil()).toBeNull();
  });

  it('vuelve a pedir el perfil si cambia el usuario', async () => {
    await auth.init();
    supa.emitir('SIGNED_IN', sesion('u1'));
    supa.emitir('SIGNED_OUT', null);
    supa.emitir('SIGNED_IN', sesion('u2'));
    await auth.esperarPerfil();

    expect(supa.getPerfil).toHaveBeenCalledTimes(2);
  });

  it('reintenta el perfil en el siguiente evento si la carga fallo', async () => {
    supa.getPerfil.and.resolveTo({ data: null, error: { code: '500', message: 'caido' } });
    await auth.init();
    supa.emitir('SIGNED_IN', sesion());
    await auth.esperarPerfil();

    supa.getPerfil.and.resolveTo({ data: { id: 'u1', name: 'Ana', rol: 'user' }, error: null });
    supa.emitir('INITIAL_SESSION', sesion()); // cualquier evento con sesion reintenta
    await auth.esperarPerfil();

    expect(supa.getPerfil).toHaveBeenCalledTimes(2);
    expect(auth.perfil()?.name).toBe('Ana');
  });

  it('el login con correo reutiliza la carga de perfil de SIGNED_IN', async () => {
    await auth.init();
    const s = sesion();
    supa.client.auth.signInWithPassword.and.callFake(async () => {
      supa.emitir('SIGNED_IN', s);
      return { data: { user: s.user, session: s }, error: null };
    });

    await auth.loginWithEmail('u1@rodapp.co', 'secreta');

    expect(supa.getPerfil).toHaveBeenCalledTimes(1);
  });

  it('el login con correo rechaza una cuenta suspendida', async () => {
    await auth.init();
    const s = sesion();
    supa.getPerfil.and.resolveTo({
      data: { id: 'u1', name: 'Ana', rol: 'user', suspendido: true, suspendido_motivo: 'spam' },
      error: null,
    });
    supa.client.auth.signInWithPassword.and.resolveTo({
      data: { user: s.user, session: s },
      error: null,
    });

    await expectAsync(auth.loginWithEmail('u1@rodapp.co', 'secreta')).toBeRejectedWithError(
      'cuenta_suspendida',
    );
    expect(auth.isAuthenticated()).toBeFalse();
    expect(auth.consumirAvisoSuspension()).toBe('spam');
  });

  it('esperarInicio devuelve siempre la misma promesa', () => {
    expect(auth.esperarInicio()).toBe(auth.esperarInicio());
  });
});
