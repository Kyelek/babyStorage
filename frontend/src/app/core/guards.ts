import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { Plan, SessionStore } from './session.store';

// Estas comprobaciones solo eligen qué pantalla enseñar: quien protege los datos es el backend.

export const authGuard: CanActivateFn = async () => {
  const router = inject(Router);
  return (await inject(SessionStore).load()) ? true : router.parseUrl('/entrar');
};

/** Lo que se espera por la sesión antes de enseñar el registro o la entrada. */
const GUEST_WAIT_MS = 2000;

export const guestGuard: CanActivateFn = async () => {
  const router = inject(Router);
  // Con el servidor dormido no se puede dejar la pantalla en blanco
  const waited = new Promise<null>((resolve) => setTimeout(() => resolve(null), GUEST_WAIT_MS));
  return (await Promise.race([inject(SessionStore).load(), waited])) ? router.parseUrl('/inicio') : true;
};

/** Para las futuras partes de pago: `canActivate: [planGuard('PREMIUM')]`. */
export const planGuard = (plan: Plan): CanActivateFn => async () => {
  const router = inject(Router);
  const account = await inject(SessionStore).load();
  if (!account) return router.parseUrl('/entrar');
  return plan === 'FREE' || account.plan === plan ? true : router.parseUrl('/inicio');
};
