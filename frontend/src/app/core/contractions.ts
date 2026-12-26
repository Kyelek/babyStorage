import { computed, inject, Injectable, signal } from '@angular/core';
import { SessionStore } from './session.store';

export interface Contraction {
  /** Milisegundos. */
  start: number;
  /** null mientras dura. */
  end: number | null;
}

export interface Pregnancy {
  /** ¿Es el primer parto? null si no se ha dicho. */
  first: boolean | null;
  /** Semanas cumplidas, o null si no se sabe la fecha prevista. */
  weeks: number | null;
}

/** De menos a más: con `close` ya vienen lo bastante seguidas, con `labour` llevan así una hora y con `urgent` hay que llamar ya. */
export type Level = 'none' | 'few' | 'stopped' | 'irregular' | 'rhythm' | 'close' | 'labour' | 'urgent';

export interface Assessment {
  level: Level;
  title: string;
  text: string;
}

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

// De dónde sale cada número: docs/ideas/contracciones.md. No se cambian sin una fuente sanitaria.
const TERM_WEEKS = 37;
const EVERY_FIRST = 5 * MINUTE;
const EVERY_OTHER = 10 * MINUTE;
const TOO_LONG = 2 * MINUTE;
const TOO_MANY = 6;
const TOO_MANY_IN = 10 * MINUTE;

/** Nadie toca el botón en el segundo exacto. */
const MARGIN = 1.1;
/** Se puede olvidar apuntar una sin que se pierda la cuenta de la hora. */
const FORGOTTEN = 2.2;
/** Lo que se pueden apartar de la media, en proporción, y seguir llevando un ritmo. */
const REGULAR = 0.3;

const mean = (list: number[]): number => list.reduce((a, b) => a + b, 0) / list.length;

/** De principio a principio, que es como se mide cada cuánto vienen. */
const gaps = (list: Contraction[]): number[] => list.slice(1).map((c, i) => c.start - list[i].start);

/** Las de la última hora, contada hacia atrás desde la más reciente. `list` va de la más antigua a la más nueva. */
export function lastHour(list: Contraction[]): Contraction[] {
  const last = list.at(-1);
  return last ? list.filter((c) => c.start >= last.start - HOUR) : [];
}

/** Cada cuánto vienen y cuánto duran, de media, en la última hora. null si no hay bastantes. */
export function averages(list: Contraction[]): { every: number | null; lasts: number | null } {
  const recent = lastHour(list);
  const between = gaps(recent);
  const lengths = recent.filter((c) => c.end).map((c) => c.end! - c.start);
  return { every: between.length ? mean(between) : null, lasts: lengths.length ? mean(lengths) : null };
}

/** Cuánto llevan viniendo sin un parón, en milisegundos. */
export function lasting(list: Contraction[]): number {
  const last = list.at(-1);
  if (!last) return 0;
  let first = list.length - 1;
  while (first && list[first].start - list[first - 1].start <= EVERY_OTHER * FORGOTTEN) first--;
  return last.start - list[first].start;
}

/** Los tramos de frecuencia que enseña la pantalla: 0, más de 10 min; 1, de 5 a 10; 2, cada 5 o menos. */
export function zone(every: number): number {
  return every <= EVERY_FIRST * MARGIN ? 2 : every <= EVERY_OTHER * MARGIN ? 1 : 0;
}

/** ¿Llevan una hora viniendo cada `every` o menos? */
function sustained(list: Contraction[], every: number): boolean {
  const last = list.at(-1)!;
  const from = list.filter((c) => c.start <= last.start - HOUR).length - 1;
  if (from < 0) return false;
  const between = gaps(list.slice(from));
  return mean(between) <= every * MARGIN && Math.max(...between) <= every * FORGOTTEN;
}

function regular(list: Contraction[]): boolean {
  const between = gaps(lastHour(list));
  if (between.length < 3) return false;
  const middle = mean(between);
  return mean(between.map((gap) => Math.abs(gap - middle))) / middle <= REGULAR;
}

export const minutesText = (ms: number): string => `${Math.max(1, Math.round(ms / MINUTE))} min`;

/**
 * Compara lo apuntado con las pautas generales para llamar o ir al hospital. No diagnostica: ante la
 * duda avisa antes, y nunca dice que no se está de parto.
 */
export function assess(list: Contraction[], now: number, { first, weeks }: Pregnancy): Assessment {
  const last = list.at(-1);
  if (!last) {
    return { level: 'none', title: 'Cuenta las contracciones', text: 'Toca el botón cuando empiece una y otra vez cuando pare.' };
  }
  const quiet = now - last.start;

  if (quiet < 12 * HOUR && weeks !== null && weeks < TERM_WEEKS) {
    return {
      level: 'urgent', title: 'Llama ya al hospital',
      text: `Según la fecha prevista son ${weeks} semanas. Con contracciones antes de la ${TERM_WEEKS} hay que llamar, sin esperar a que lleven un ritmo.`,
    };
  }
  if (quiet < HOUR && lastHour(list).some((c) => (c.end ?? now) - c.start > TOO_LONG)) {
    return {
      level: 'urgent', title: 'Llama ya al hospital',
      text: 'Una contracción de más de 2 minutos hay que consultarla enseguida. Si es que se te olvidó pararla, bórrala de la lista.',
    };
  }
  // Seis en cualquier rato de 10 minutos de la última hora, aunque después se espacien
  const recent = lastHour(list);
  if (quiet < HOUR && recent.some((c, i) => recent[i + TOO_MANY - 1]?.start - c.start <= TOO_MANY_IN)) {
    return { level: 'urgent', title: 'Llama ya al hospital', text: 'Has tenido 6 o más en 10 minutos. Son demasiado seguidas: hay que consultarlo enseguida.' };
  }
  if (quiet >= HOUR) {
    return { level: 'stopped', title: 'Parece que han parado', text: 'Hace más de una hora de la última. Si vuelven, sigue contando.' };
  }

  // Sin saber si es el primero, se avisa con la pauta que avisa antes
  const limit = first ? EVERY_FIRST : EVERY_OTHER;
  const every = averages(list).every;
  if (sustained(list, limit)) {
    return { level: 'labour', title: 'Puede que estés de parto', text: `Llevan una hora viniendo cada ${minutesText(every!)}. Llama al hospital o ve.` };
  }
  if (recent.length < 3) {
    return { level: 'few', title: 'Sigue contando', text: 'Con unas cuantas más se verá cada cuánto vienen.' };
  }
  if (every! <= limit * MARGIN) {
    return { level: 'close', title: 'Puede estar empezando', text: `Ya vienen cada ${minutesText(every!)}. Si siguen así una hora, llama al hospital o ve.` };
  }
  return regular(list)
    ? { level: 'rhythm', title: 'Van cogiendo ritmo', text: `Aún están separadas. Lo que indica parto es que vengan cada ${minutesText(limit)} o menos durante una hora.` }
    : { level: 'irregular', title: 'Sin un ritmo claro', text: 'Suele pasar con las de ensayo (Braxton Hicks). Prueba a descansar o a cambiar de postura: muchas veces paran.' };
}

interface Saved {
  first: boolean | null;
  list: Contraction[];
}

const EMPTY: Saved = { first: null, list: [] };
const MAX = 300;

/**
 * Las contracciones apuntadas. Se guardan solo en este dispositivo: así el contador responde al
 * instante y funciona sin cobertura y con el servidor dormido.
 */
@Injectable({ providedIn: 'root' })
export class Contractions {
  private readonly session = inject(SessionStore);
  /** Lo guardado de cada cuenta, también aquí por si el navegador no deja guardar. */
  private readonly saved = signal<Record<string, Saved>>({});
  private readonly key = computed(() => keyOf(this.session.account()?.id));
  private readonly current = computed(() => this.saved()[this.key()] ?? read(this.key()));

  readonly first = computed(() => this.current().first);
  /** De la más antigua a la más nueva. */
  readonly list = computed(() => this.current().list);
  /** La que está pasando ahora. */
  readonly running = computed(() => {
    const last = this.list().at(-1);
    return last && !last.end ? last : null;
  });

  setFirst(first: boolean): void {
    this.write({ ...this.current(), first });
  }

  start(now = Date.now()): void {
    if (!this.running()) this.setList([...this.list(), { start: now, end: null }].slice(-MAX));
  }

  stop(now = Date.now()): void {
    const running = this.running();
    if (running) this.change(running.start, { end: now });
  }

  change(start: number, changes: Partial<Contraction>): void {
    this.setList(this.list().map((c) => (c.start === start ? { ...c, ...changes } : c)));
  }

  remove(start: number): void {
    this.setList(this.list().filter((c) => c.start !== start));
  }

  clear(): void {
    this.setList([]);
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

  private setList(list: Contraction[]): void {
    this.write({ ...this.current(), list });
  }

  private write(value: Saved): void {
    const key = this.key();
    this.saved.update((saved) => ({ ...saved, [key]: value }));
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Sin almacenamiento se recuerdan hasta cerrar la app
    }
  }
}

const keyOf = (account?: number) => `contracciones:${account}`;

function read(key: string): Saved {
  try {
    return { ...EMPTY, ...JSON.parse(localStorage.getItem(key) ?? '{}') };
  } catch {
    return EMPTY;
  }
}
