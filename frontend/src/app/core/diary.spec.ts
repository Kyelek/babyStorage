import { byDay, dayText, durationText, fromLocalInput, parseKilos, recordText, toLocalInput, weightText } from './diary';

const blank = { startedAt: '2026-12-21T10:00:00Z', endedAt: null, detail: null, amount: null, notes: null };

describe('diario', () => {
  it('resume cada apunte', () => {
    expect(recordText({ ...blank, kind: 'FEEDING', detail: 'BOTTLE', amount: 120 })).toBe('Biberón · 120 ml');
    expect(recordText({ ...blank, kind: 'FEEDING', detail: 'BREAST_LEFT', amount: 15 })).toBe('Pecho izquierdo · 15 min');
    expect(recordText({ ...blank, kind: 'FEEDING', detail: 'SOLIDS' })).toBe('Comida');
    expect(recordText({ ...blank, kind: 'DIAPER', detail: 'WET' })).toBe('Pañal · Pis');
    expect(recordText({ ...blank, kind: 'WEIGHT', amount: 3450 })).toBe('Peso · 3,45 kg');
    expect(recordText({ ...blank, kind: 'SLEEP' })).toBe('Durmiendo');
    expect(recordText({ ...blank, kind: 'SLEEP', endedAt: '2026-12-21T11:20:00Z' })).toBe('Sueño · 1 h 20 min');
  });

  it('escribe duraciones y pesos', () => {
    expect(durationText(0)).toBe('0 min');
    expect(durationText(120)).toBe('2 h');
    expect(weightText(3455)).toBe('3,455 kg');
    expect(weightText(4000)).toBe('4,00 kg');
  });

  it('entiende los kilos con coma o con punto', () => {
    expect(parseKilos('3,45')).toBe(3450);
    expect(parseKilos(' 3.455 ')).toBe(3455);
    expect(parseKilos('4')).toBe(4000);
    expect(parseKilos('')).toBeNull();
    expect(parseKilos('3,4,5')).toBeNull();
    expect(parseKilos('mucho')).toBeNull();
  });

  it('nombra y agrupa los días', () => {
    const now = new Date(2026, 11, 23, 9);
    expect(dayText(new Date(2026, 11, 23, 1).toISOString(), now)).toBe('Hoy');
    expect(dayText(new Date(2026, 11, 22, 23).toISOString(), now)).toBe('Ayer');
    expect(dayText(new Date(2026, 11, 24, 1).toISOString(), now)).toBe('Mañana');
    expect(dayText(new Date(2025, 0, 5).toISOString(), now)).toContain('2025');
    const today = new Date().toISOString();
    expect(byDay([today, today, '2020-01-01T10:00:00Z'], (d) => d).map((g) => g.items.length)).toEqual([2, 1]);
  });

  it('va y vuelve a la hora del dispositivo', () => {
    const date = new Date(2026, 11, 23, 9, 5);
    expect(toLocalInput(date)).toBe('2026-12-23T09:05');
    expect(fromLocalInput('2026-12-23T09:05')).toBe(date.toISOString());
  });
});
