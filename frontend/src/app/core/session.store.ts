import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export type Role = 'USER' | 'ADMIN';
export type Plan = 'FREE' | 'PREMIUM';

export interface Account {
  id: number;
  username: string;
  role: Role;
  plan: Plan;
}

export interface Registration {
  username: string;
  email: string;
  password: string;
  acceptedTerms: boolean;
  acceptsNews: boolean;
}

/** El pase del registro a medias. No da acceso a nada sin el código del correo. */
export const PENDING_KEY = 'registro-pendiente';

/** Quién ha entrado. La sesión en sí va en una cookie que el código no puede leer. */
export const SessionStore = signalStore(
  { providedIn: 'root' },
  withState<{ account: Account | null; checked: boolean }>({ account: null, checked: false }),
  withMethods((store, http = inject(HttpClient)) => {
    const signIn = (account: Account | null) => patchState(store, { account, checked: true });
    // Varias pantallas o comprobaciones pueden preguntar a la vez: comparten la misma petición
    let asking: Promise<void> | null = null;

    return {
      /** Pregunta al servidor una sola vez si ya había una sesión. */
      async load(): Promise<Account | null> {
        if (!store.checked()) {
          asking ??= firstValueFrom(http.get<Account>('/api/me')).then(
            (account) => signIn(account),
            (error) => {
              // Un 401 es definitivo. Sin servidor, se volverá a preguntar en la siguiente pantalla.
              if (error instanceof HttpErrorResponse && error.status === 401) signIn(null);
            },
          ).finally(() => (asking = null));
          await asking;
        }
        return store.account();
      },

      async register(registration: Registration): Promise<void> {
        const { registrationToken } = await firstValueFrom(
          http.post<{ registrationToken: string }>('/api/auth/register', registration),
        );
        sessionStorage.setItem(PENDING_KEY, registrationToken);
      },

      async confirm(code: string): Promise<void> {
        const registrationToken = sessionStorage.getItem(PENDING_KEY);
        signIn(await firstValueFrom(http.post<Account>('/api/auth/register/confirm', { registrationToken, code })));
        sessionStorage.removeItem(PENDING_KEY);
      },

      async login(username: string, password: string): Promise<void> {
        signIn(await firstValueFrom(http.post<Account>('/api/auth/login', { username, password })));
      },

      /** Pide el código para cambiar la contraseña y devuelve el pase que lo acompaña. */
      async forgotPassword(email: string): Promise<string> {
        const { recoveryToken } = await firstValueFrom(
          http.post<{ recoveryToken: string }>('/api/auth/password/forgot', { email }),
        );
        return recoveryToken;
      },

      async resetPassword(recoveryToken: string, code: string, password: string): Promise<void> {
        signIn(await firstValueFrom(http.post<Account>('/api/auth/password/reset', { recoveryToken, code, password })));
      },

      async deleteAccount(password: string): Promise<void> {
        await firstValueFrom(http.post('/api/me/delete', { password }));
        signIn(null);
      },

      async logout(): Promise<void> {
        await firstValueFrom(http.post('/api/auth/logout', null));
        signIn(null);
      },
    };
  }),
);
