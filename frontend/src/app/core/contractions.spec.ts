import { assess, averages, Contraction, lasting, Pregnancy, zone } from './contractions';

const MIN = 60_000;
const START = Date.UTC(2027, 0, 20, 10);
const first: Pregnancy = { first: true, weeks: 39 };
const other: Pregnancy = { first: false, weeks: 39 };

/** Una contracción de `seconds` en cada minuto de la lista. */
const at = (minutes: number[], seconds = 50): Contraction[] =>
  minutes.map((m) => ({ start: START + m * MIN, end: START + m * MIN + seconds * 1000 }));
const every = (gap: number, total: number) => at(Array.from({ length: Math.floor(total / gap) + 1 }, (_, i) => i * gap));
/** Lo que dice un minuto después de empezar la última. */
const level = (list: Contraction[], who: Pregnancy, after = 1) => assess(list, list.at(-1)!.start + after * MIN, who).level;

describe('las contracciones', () => {
  it('mide de principio a principio, y solo la última hora', () => {
    const { every: gap, lasts } = averages([...at([-300, -250]), ...at([0, 6, 10])]);
    expect(gap).toBe(5 * MIN);
    expect(lasts).toBe(50_000);
    expect(averages(at([0])).every).toBeNull();
  });

  it('primer parto: avisa con una hora cada 5 minutos, no antes', () => {
    expect(level(every(5, 55), first)).toBe('close');
    expect(level(every(5, 60), first)).toBe('labour');
    expect(level(every(3, 60), first)).toBe('labour');
    expect(level(every(7, 120), first)).toBe('rhythm');
  });

  it('la frecuencia dice en qué tramo está, y cuánto llevan sin un parón', () => {
    expect([12, 10, 7, 5, 3].map((m) => zone(m * MIN))).toEqual([0, 1, 1, 2, 2]);
    expect(lasting(at([0, 40, 48, 55]))).toBe(15 * MIN);
    expect(level(every(9, 27), first)).toBe('rhythm');
    expect(level(every(9, 27), other)).toBe('close');
  });

  it('si no es el primero, o no se sabe, avisa ya con una hora cada 10', () => {
    expect(level(every(10, 60), other)).toBe('labour');
    expect(level(every(10, 60), { first: null, weeks: null })).toBe('labour');
    expect(level(every(15, 90), other)).toBe('rhythm');
  });

  it('olvidarse de apuntar una no borra la cuenta, un parón sí', () => {
    const forgotten = every(5, 70).filter((_, i) => i !== 6);
    expect(level(forgotten, first)).toBe('labour');
    const paused = at([0, 5, 10, 15, 20, 45, 50, 55, 60, 65]);
    expect(level(paused, first)).not.toBe('labour');
  });

  it('sin ritmo, pocas o paradas', () => {
    expect(level(at([0, 4, 22, 27, 50]), first)).toBe('irregular');
    expect(level(at([0, 8]), first)).toBe('few');
    expect(level(at([0, 8, 16, 24]), first, 61)).toBe('stopped');
    expect(assess([], START, first).level).toBe('none');
  });

  it('antes de la semana 37 basta una, y a las 37 ya no', () => {
    expect(level(at([0]), { first: true, weeks: 36 })).toBe('urgent');
    expect(level(at([0]), { first: true, weeks: 36 }, 90)).toBe('urgent');
    expect(level(at([0]), { first: true, weeks: 37 })).toBe('few');
  });

  it('más de 2 minutos o seis en 10 minutos es urgente, aunque la contracción siga', () => {
    expect(level(at([0], 125), first, 3)).toBe('urgent');
    expect(level([{ start: START, end: null }], first, 2.1)).toBe('urgent');
    expect(level(at([0], 120), first, 3)).toBe('few');
    expect(level(at([0, 2, 4, 6, 8, 10]), first)).toBe('urgent');
    expect(level(at([0, 2, 4, 6, 8, 10, 25]), first)).toBe('urgent');
    expect(level(at([0, 2.5, 5, 7.5, 10]), first)).not.toBe('urgent');
  });
});
