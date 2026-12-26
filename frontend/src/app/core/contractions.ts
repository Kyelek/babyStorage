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

/** De menos a más: con `close` ya vienen lo bastante seguidas, con `labour` llevan así una hora y con `call` conviene llamar sin esperar al ritmo. */
export type Level = 'none' | 'few' | 'stopped' | 'irregular' | 'rhythm' | 'close' | 'labour' | 'call';

export interface Assessment {
  level: Level;
  title: string;
  text: string;
}

/** Lo que indica parto: el ritmo y la duración de la última hora, y cuánto llevan así. */
export interface Signs {
  /** Cada cuánto tienen que venir como mucho. */
  limit: number;
  every: number | null;
  lasts: number | null;
  /** Cuánto llevan seguido a ese ritmo. */
  time: number;
  /** Cuáles de las tres se cumplen ya, en ese orden. */
  met: [boolean, boolean, boolean];
}

const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;

// De dónde sale cada número: docs/ideas/contracciones.md. No se cambian sin una fuente sanitaria.
const TERM_WEEKS = 37;
const EVERY_FIRST = 5 * MINUTE;
const EVERY_OTHER = 10 * MINUTE;
/** Las de parto van de 45 segundos a algo más de un minuto. */
export const LONG = 45_000;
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

/** Las que dicen el ritmo de ahora: tras un parón largo, solo las de después, si ya son al menos tres. */
function current(list: Contraction[]): Contraction[] {
  const recent = lastHour(list);
  const pause = gaps(recent).map((gap) => gap > EVERY_OTHER * FORGOTTEN).lastIndexOf(true);
  const after = recent.slice(pause + 1);
  return after.length < 3 ? recent : after;
}

export function signs(list: Contraction[], first: boolean | null): Signs {
  // Sin saber si es el primero, se avisa con la pauta que avisa antes
  const limit = first ? EVERY_FIRST : EVERY_OTHER;
  const recent = current(list);
  const between = gaps(recent);
  const lengths = recent.filter((c) => c.end).map((c) => c.end! - c.start);
  const every = between.length ? mean(between) : null;
  const lasts = lengths.length ? mean(lengths) : null;
  const often = every !== null && every <= limit * MARGIN;
  const time = often ? sustained(list, limit) : 0;
  return { limit, every, lasts, time, met: [often, lasts !== null && lasts >= LONG, time >= HOUR] };
}

/** Cuánto llevan viniendo, sin un parón, cada `every` o menos. */
function sustained(list: Contraction[], every: number): number {
  const last = list.length - 1;
  let time = 0;
  for (let i = last - 1; i >= 0 && list[i + 1].start - list[i].start <= every * FORGOTTEN; i--) {
    const total = list[last].start - list[i].start;
    if (total / (last - i) <= every * MARGIN) time = total;
  }
  return time;
}

function regular(list: Contraction[]): boolean {
  const between = gaps(lastHour(list));
  if (between.length < 3) return false;
  const middle = mean(between);
  return mean(between.map((gap) => Math.abs(gap - middle))) / middle <= REGULAR;
}

export const minutesText = (ms: number): string => `${Math.max(1, Math.round(ms / MINUTE))} min`;

/** "45 s" o "1 min 5 s" */
export function lengthText(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  return seconds % 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds / 60} min`;
}

/**
 * Compara lo apuntado con las pautas generales para llamar o ir al hospital. No diagnostica: ante la
 * duda avisa antes, y nunca dice que no se está de parto.
 */
export function assess(list: Contraction[], now: number, { first, weeks }: Pregnancy): Assessment {
  const last = list.at(-1);
  if (!last) {
    return { level: 'none', title: 'Cuenta las contracciones', text: 'Toca el botón cuando empiece una y otra vez cuando pare. Con unas cuantas se ve el ritmo.' };
  }
  const quiet = now - last.start;
  const recent = lastHour(list);

  if (quiet < 12 * HOUR && weeks !== null && weeks < TERM_WEEKS) {
    return {
      level: 'call', title: 'Llama a tu hospital',
      text: `Según la fecha prevista son ${weeks} semanas. Antes de la ${TERM_WEEKS} hay que consultarlas, aunque no lleven un ritmo.`,
    };
  }
  // Una sin cerrar solo sigue en marcha si es la última
  if (quiet < HOUR && recent.some((c) => (c.end ?? (c === last ? now : c.start)) - c.start > TOO_LONG)) {
    return {
      level: 'call', title: 'Llama a tu hospital',
      text: 'Una contracción de más de 2 minutos hay que consultarla. Si es que se olvidó pararla, bórrala de la lista.',
    };
  }
  // Seis en cualquier rato de 10 minutos de la última hora, aunque después se espacien
  if (quiet < HOUR && recent.some((c, i) => recent[i + TOO_MANY - 1]?.start - c.start <= TOO_MANY_IN)) {
    return { level: 'call', title: 'Llama a tu hospital', text: 'Han venido 6 o más en 10 minutos. Son muy seguidas y hay que consultarlo.' };
  }
  if (quiet >= HOUR) {
    return { level: 'stopped', title: 'Parece que han parado', text: 'Hace más de una hora de la última. Si vuelven, sigue contando.' };
  }

  const { limit, every, lasts, met: [often, long, hour] } = signs(list, first);
  if (hour) {
    return {
      level: 'labour', title: 'Puede que estés de parto',
      text: `Llevan una hora viniendo cada ${minutesText(every!)}${lasts ? ` y duran ${lengthText(lasts)}` : ''}. Es el momento de llamar al hospital.`,
    };
  }
  if (recent.length < 3) {
    return { level: 'few', title: 'Sigue contando', text: 'Con unas cuantas más se verá si llevan un ritmo.' };
  }
  if (often) {
    return {
      level: 'close', title: 'Puede estar empezando',
      text: `Ya vienen seguidas${lasts && !long ? ', aunque aún son cortas' : ''}. Si siguen así una hora, llama al hospital.`,
    };
  }
  return regular(list)
    ? { level: 'rhythm', title: 'Van cogiendo ritmo', text: `Vienen a intervalos parecidos, aún separadas. En el parto se van juntando hasta venir cada ${minutesText(limit)} o menos.` }
    : { level: 'irregular', title: 'Sin un ritmo claro', text: 'Suele pasar con las de ensayo (Braxton Hicks): ni se juntan ni se alargan. Prueba a descansar o a cambiar de postura.' };
}
