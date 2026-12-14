import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

import { AuthService } from '../services/auth.service';

/**
 * Protege las rutas privadas (todo lo que cuelga de `/app`).
 * Si no hay sesion, redirige a `/login`.
 *
 * Espera a que `AuthService.init()` termine para no rebotar al usuario
 * mientras se restaura la sesion persistida. Es una promesa compartida que
 * ya esta resuelta despues del arranque, asi que no repite ninguna espera.
 */
export const authGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.esperarInicio();
  return auth.isAuthenticated() ? true : router.createUrlTree(['/login']);
};
