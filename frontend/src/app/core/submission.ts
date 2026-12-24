import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';

const MESSAGES: Record<string, string> = {
  INVALID_DATA: 'Revisa los datos.',
  INVALID_CODE: 'El código no es correcto o ha caducado.',
  INVALID_CREDENTIALS: 'El usuario o la contraseña no son correctos.',
  USERNAME_TAKEN: 'Ese usuario ya está cogido. Prueba con otro.',
  TOO_MANY_ATTEMPTS: 'Demasiados intentos. Espera unos minutos.',
  EMAIL_UNAVAILABLE: 'No hemos podido enviar el correo. Prueba más tarde.',
  BABY_NOT_FOUND: 'Todavía no hay datos del bebé.',
  UNAUTHENTICATED: 'Tu sesión ha caducado. Vuelve a entrar.',
  NOT_FOUND: 'Eso ya no existe. Recarga la página.',
  ALREADY_SLEEPING: 'Ya hay un sueño sin terminar. Márcalo como despierto primero.',
  INVITATION_INVALID: 'Ese enlace ya se ha usado, ha caducado o se ha anulado. Pide otro.',
  OWN_INVITATION: 'Este enlace lo has creado tú: envíaselo a la otra persona.',
  ALREADY_SHARING: 'Ya compartes un bebé. Para aceptar otra invitación, deja de compartir antes, en Más y Compartir.',
  FAMILY_FULL: 'Ese bebé ya lo comparten dos personas, que es el máximo.',
  WRONG_PASSWORD: 'La contraseña no es correcta.',
  SECTION_EXISTS: 'Ya hay una lista con ese nombre.',
};

export function errorMessage(error: unknown): string {
  if (error instanceof Notice) return error.message;
  const code = error instanceof HttpErrorResponse ? error.error?.error : undefined;
  return MESSAGES[code] ?? 'No hemos podido conectar. Inténtalo de nuevo.';
}

/** Un error con un texto que ya se puede enseñar. */
export class Notice extends Error {}

/** El estado de un envío: ocupado, lento o con error. */
export class Submission {
  readonly busy = signal(false);
  /** Render, en su plan gratuito, tarda en despertar. */
  readonly slow = signal(false);
  readonly error = signal('');

  async run(action: () => Promise<unknown>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    const timer = setTimeout(() => this.slow.set(true), 4000);
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessage(error));
    } finally {
      clearTimeout(timer);
      this.busy.set(false);
      this.slow.set(false);
    }
  }

  /** Lo que no tiene que esperar ni hacer esperar: varios toques seguidos o algo en segundo plano. */
  async quick(action: () => Promise<unknown>): Promise<void> {
    this.error.set('');
    try {
      await action();
    } catch (error) {
      this.error.set(errorMessage(error));
    }
  }
}
