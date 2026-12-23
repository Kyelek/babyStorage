import { computed, inject, Injectable, signal } from '@angular/core';
import { SessionStore } from './session.store';

export type Side = 'derecha' | 'izquierda';

const KEY = 'mano';

/**
 * La mano con la que se usa el móvil: decide a qué lado salen los botones.
 * Cada cuenta tiene la suya, guardada en este dispositivo. Sin sesión vale la última elegida.
 */
@Injectable({ providedIn: 'root' })
export class Hand {
  private readonly session = inject(SessionStore);
  /** Lo elegido, también aquí por si el navegador no deja guardar. */
  private readonly saved = signal<Record<string, Side>>({});

  private readonly key = computed(() => `${KEY}:${this.session.account()?.id}`);
  /** Lo que ha elegido esta cuenta, o null si todavía no se le ha preguntado. */
  readonly chosen = computed(() => (this.session.account() ? this.read(this.key()) : null));
  readonly left = computed(() => (this.chosen() ?? this.read(KEY)) === 'izquierda');

  choose(side: Side): void {
    this.saved.update((saved) => ({ ...saved, [KEY]: side, [this.key()]: side }));
    try {
      localStorage.setItem(KEY, side);
      localStorage.setItem(this.key(), side);
    } catch {
      // Sin almacenamiento se recuerda hasta cerrar la app
    }
  }

  forget(account: number): void {
    const key = `${KEY}:${account}`;
    this.saved.update(({ [key]: _, ...rest }) => rest);
    try {
      localStorage.removeItem(key);
    } catch {
      // No había nada guardado
    }
  }

  private read(key: string): Side | null {
    const saved = this.saved()[key];
    if (saved) return saved;
    try {
      const value = localStorage.getItem(key);
      return value === 'derecha' || value === 'izquierda' ? value : null;
    } catch {
      return null;
    }
  }
}
