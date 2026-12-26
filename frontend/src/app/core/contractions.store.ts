import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { firstValueFrom, timeout } from 'rxjs';
import { Contraction } from './contractions';
import { Live } from './live';
import { SessionStore } from './session.store';

/** La cuenta tal como la tiene el servidor, de la más antigua a la más nueva. */
interface Labour {
  firstBirth: boolean | null;
  contractions: Contraction[];
}

/** Algo hecho aquí que el servidor todavía no ha confirmado. Repetirlo no hace daño. */
type Change =
  | { kind: 'put'; start: number; end: number | null }
  | { kind: 'delete'; start: number }
  | { kind: 'clear' }
  | { kind: 'first'; first: boolean };

interface Saved {
  base: Labour;
  pending: Change[];
}

const URL = '/api/contractions';
const EMPTY: Saved = { base: { firstBirth: null, contractions: [] }, pending: [] };
/** Dos que empiezan casi a la vez son la misma, marcada en los dos móviles. Igual que en el servidor. */
const SAME = 30_000;
const DAY = 86_400_000;
/** El servidor gratuito tarda casi un minuto en despertar. */
const PATIENCE = 90_000;
const FIRST_RETRY = 3000;
const MAX_RETRY = 60_000;

/**
 * Las contracciones, compartidas con la otra persona. Lo que se toca cuenta al instante, aunque no
 * haya cobertura o el servidor esté dormido: se guarda aquí y se manda en orden cuando se puede.
 */
@Injectable({ providedIn: 'root' })
export class Contractions {
  private readonly http = inject(HttpClient);
  private readonly session = inject(SessionStore);
  /** Lo guardado de cada cuenta, también aquí por si el navegador no deja guardar. */
  private readonly saved = signal<Record<string, Saved>>({});
  private readonly key = computed(() => keyOf(this.session.account()?.id));
  private readonly labour = computed(() => {
    const { base, pending } = this.read(this.key());
    return pending.reduce(apply, base);
  });
  private readonly failed = signal(false);
  private syncing = false;
  /** Ha llegado un aviso mientras se estaba mandando: hay que volver a preguntar. */
  private again = false;
  private wait = FIRST_RETRY;
  private retry?: ReturnType<typeof setTimeout>;

  readonly first = computed(() => this.labour().firstBirth);
  /** De la más antigua a la más nueva. */
  readonly list = computed(() => this.labour().contractions);
  /** La que está pasando ahora. */
  readonly running = computed(() => {
    const last = this.list().at(-1);
    return last && !last.end ? last : null;
  });
  /** Hay algo apuntado que la otra persona aún no ve. */
  readonly waiting = computed(() => this.failed() && this.read(this.key()).pending.length > 0);

  constructor() {
    const now = () => {
      this.wait = FIRST_RETRY;
      return this.sync();
    };
    inject(Live).on('contractions', now);
    window.addEventListener('online', now);
  }

  setFirst(first: boolean): void {
    this.add({ kind: 'first', first });
  }

  start(now = Date.now()): void {
    if (!this.running()) this.add({ kind: 'put', start: now, end: null });
  }

  stop(now = Date.now()): void {
    const running = this.running();
    // El otro móvil puede ir unos segundos adelantado. Y si se quedó abierta de ayer, que se pueda cerrar
    if (running) this.add({ kind: 'put', start: running.start, end: Math.min(Math.max(now, running.start), running.start + DAY) });
  }

  remove(start: number): void {
    this.add({ kind: 'delete', start });
  }

  clear(): void {
    this.add({ kind: 'clear' });
  }

  /** Ahora se comparte con otra persona: lo que tenía el servidor ya no vale. */
  renew(): void {
    this.write(this.key(), { ...this.read(this.key()), base: EMPTY.base });
    void this.sync();
  }

  /** Al borrar la cuenta. */
  forget(account: number): void {
    const key = keyOf(account);
    this.saved.update(({ [key]: _, ...rest }) => rest);
    try {
      localStorage.removeItem(key);
    } catch {
      // No había nada guardado
    }
  }

  /** Manda lo pendiente y trae lo de la otra persona. Si no se puede, lo vuelve a intentar solo. */
  async sync(): Promise<void> {
    if (this.syncing) {
      this.again = true;
      return;
    }
    if (!this.session.account()) return;
    clearTimeout(this.retry);
    this.syncing = true;
    const key = this.key();
    try {
      let asked = false;
      while (key === this.key()) {
        const change = this.read(key).pending[0];
        if (!change && asked && !this.again) break;
        this.again = false;
        const base = await this.send(change);
        asked = true;
        if (!this.session.account()) break;
        this.write(key, { base: base ?? this.read(key).base, pending: this.read(key).pending.slice(change ? 1 : 0) });
      }
      this.failed.set(false);
      this.wait = FIRST_RETRY;
    } catch {
      this.failed.set(true);
      this.retry = setTimeout(() => void this.sync(), this.wait);
      this.wait = Math.min(this.wait * 2, MAX_RETRY);
    } finally {
      this.syncing = false;
    }
  }

  /** Lo que responde el servidor, o null si rechaza el cambio: insistir no serviría de nada. */
  private async send(change: Change | undefined): Promise<Labour | null> {
    try {
      return await firstValueFrom(this.request(change).pipe(timeout(PATIENCE)));
    } catch (error) {
      if (change && error instanceof HttpErrorResponse && error.status === 400) return null;
      throw error;
    }
  }

  private request(change: Change | undefined) {
    switch (change?.kind) {
      case 'put':
        return this.http.put<Labour>(`${URL}/${change.start}`, { end: change.end });
      case 'delete':
        return this.http.delete<Labour>(`${URL}/${change.start}`);
      case 'clear':
        return this.http.delete<Labour>(URL);
      case 'first':
        return this.http.put<Labour>(`${URL}/first-birth`, { firstBirth: change.first });
      default:
        return this.http.get<Labour>(URL);
    }
  }

  private add(change: Change): void {
    const saved = this.read(this.key());
    this.write(this.key(), { ...saved, pending: [...saved.pending, change] });
    void this.sync();
  }

  private read(key: string): Saved {
    return this.saved()[key] ?? stored(key);
  }

  private write(key: string, value: Saved): void {
    this.saved.update((saved) => ({ ...saved, [key]: value }));
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Sin almacenamiento se recuerdan hasta cerrar la app
    }
  }
}

/** Lo mismo que hará el servidor con el cambio. */
function apply(labour: Labour, change: Change): Labour {
  const list = labour.contractions;
  switch (change.kind) {
    case 'first':
      return { ...labour, firstBirth: change.first };
    case 'clear':
      return { ...labour, contractions: [] };
    case 'delete':
      return { ...labour, contractions: list.filter((c) => c.start !== change.start) };
    case 'put': {
      const exact = list.find((c) => c.start === change.start);
      const same = exact ?? list.find((c) => Math.abs(c.start - change.start) <= SAME);
      if (!same) {
        const added = [...list, { start: change.start, end: change.end }];
        return { ...labour, contractions: added.sort((a, b) => a.start - b.start) };
      }
      if (change.end === null || (!exact && same.end)) return labour;
      const end = Math.max(same.start, change.end);
      return { ...labour, contractions: list.map((c) => (c === same ? { ...c, end } : c)) };
    }
  }
}

const keyOf = (account?: number) => `contracciones:${account}`;

function stored(key: string): Saved {
  try {
    const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
    if (!saved.list) return { ...EMPTY, ...saved };
    // De cuando solo se guardaban en este dispositivo: ahora se mandan
    const pending: Change[] = saved.list.map((c: Contraction) => ({ kind: 'put', ...c }));
    return { ...EMPTY, pending: saved.first === null ? pending : [...pending, { kind: 'first', first: saved.first }] };
  } catch {
    return EMPTY;
  }
}
