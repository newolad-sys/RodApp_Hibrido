import { inject } from '@angular/core';
import { CanActivateFn, Router, UrlTree } from '@angular/router';

import { AuthService } from '../services/auth.service';

/**
 * Inverso de `authGuard`: impide ver login / registro si el usuario YA tiene
 * sesion activa. En ese caso lo manda directo al dashboard (`/app/inicio`).
 */
export const guestGuard: CanActivateFn = async (): Promise<boolean | UrlTree> => {
  const auth = inject(AuthService);
  const router = inject(Router);

  await auth.esperarInicio();
  return auth.isAuthenticated() ? router.createUrlTree(['/app/inicio']) : true;
};
