import { HttpClient } from '@angular/common/http';
import { DestroyRef, effect, inject, Injectable } from '@angular/core';
import { firstValueFrom, Subject } from 'rxjs';
import { SessionStore } from './session.store';

/** Qué ha cambiado la otra persona. Los datos se vuelven a pedir por la API de siempre. */
export type Topic = 'inventory' | 'log' | 'appointments' | 'baby' | 'contractions' | 'family' | 'moved';

const FIRST_RETRY_MS = 2000;
const MAX_RETRY_MS = 60_000;

/** El aviso en directo de los cambios. Solo está conectado con la sesión abierta y la app a la vista. */
@Injectable({ providedIn: 'root' })
export class Live {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  /** `ready` al conectar: mientras no había conexión ha podido cambiar cualquier cosa. */
  private readonly messages = new Subject<Topic | 'ready'>();
  private socket?: WebSocket;
  private retry?: ReturnType<typeof setTimeout>;
  private wait = FIRST_RETRY_MS;
  /** Cambia al parar, para abandonar una conexión que estaba a medias. */
  private attempt = 0;

  constructor() {
    effect(() => {
      this.stop();
      if (this.session.account()) void this.start();
    });
    document.addEventListener('visibilitychange', () => {
      this.stop();
      if (this.session.account()) void this.start();
    });
  }

  /** Avisa de los cambios de un tema mientras la pantalla que lo pide esté abierta. */
  on(topic: Topic, action: () => unknown, destroy = inject(DestroyRef)): void {
    const subscription = this.messages.subscribe((message) => {
      // De "te han cambiado de inventario" solo se entera quien lo pide: no es un dato que recargar
      if (message === topic || (message === 'ready' && topic !== 'moved')) {
        // Es una recarga de fondo: si falla, la pantalla sigue con lo que tenía
        void Promise.resolve(action()).catch(() => undefined);
      }
    });
    destroy.onDestroy(() => subscription.unsubscribe());
  }

  private stop(): void {
    this.attempt++;
    clearTimeout(this.retry);
    this.wait = FIRST_RETRY_MS;
    this.socket?.close();
    this.socket = undefined;
  }

  private async start(): Promise<void> {
    if (document.hidden || typeof WebSocket === 'undefined') return;
    const attempt = this.attempt;
    const again = () => {
      if (attempt !== this.attempt) return;
      this.retry = setTimeout(() => void this.start(), this.wait);
      this.wait = Math.min(this.wait * 2, MAX_RETRY_MS);
    };
    try {
      const { ticket, url } = await firstValueFrom(
        this.http.post<{ ticket: string; url: string | null }>('/api/live/ticket', null),
      );
      if (attempt !== this.attempt) return;
      const socket = new WebSocket(url ?? `${location.origin.replace(/^http/, 'ws')}/api/live`);
      this.socket = socket;
      socket.onopen = () => socket.send(ticket);
      socket.onmessage = ({ data }) => {
        if (attempt !== this.attempt) return;
        if (data === 'ready') this.wait = FIRST_RETRY_MS;
        this.messages.next(data);
      };
      socket.onclose = again;
    } catch {
      again();
    }
  }
}
