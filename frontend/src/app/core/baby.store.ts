import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export type Sex = 'GIRL' | 'BOY' | 'UNKNOWN';

export interface Baby {
  name: string | null;
  sex: Sex;
  born: boolean;
  dueDate: string | null;
  birthDate: string | null;
}

/** El bebé del inventario, compartido por quienes lo editan. */
export const BabyStore = signalStore(
  { providedIn: 'root' },
  withState<{ baby: Baby | null; loaded: boolean }>({ baby: null, loaded: false }),
  withMethods((store, http = inject(HttpClient)) => ({
    /** El bebé, o null si aún no se han rellenado sus datos. Otros fallos se lanzan. */
    async load(): Promise<Baby | null> {
      if (!store.loaded()) {
        try {
          patchState(store, { baby: await firstValueFrom(http.get<Baby>('/api/baby')), loaded: true });
        } catch (error) {
          if (!(error instanceof HttpErrorResponse && error.status === 404)) throw error;
          patchState(store, { baby: null, loaded: true });
        }
      }
      return store.baby();
    },

    /** Vuelve a pedir el bebé cuando lo ha cambiado la otra persona. */
    async refresh(): Promise<void> {
      patchState(store, { baby: await firstValueFrom(http.get<Baby>('/api/baby')), loaded: true });
    },

    async save(baby: Baby): Promise<void> {
      patchState(store, { baby: await firstValueFrom(http.put<Baby>('/api/baby', baby)), loaded: true });
    },

    /** Al salir, para que la siguiente cuenta no vea este bebé. */
    clear(): void {
      patchState(store, { baby: null, loaded: false });
    },
  })),
);
