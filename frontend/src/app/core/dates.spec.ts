import { addDays, ageText, untilText } from './dates';

describe('fechas', () => {
  it('cuenta los días que faltan', () => {
    expect(untilText('2027-03-15', '2026-12-22')).toBe('Faltan 83 días');
    expect(untilText('2026-12-23', '2026-12-22')).toBe('Falta 1 día');
    expect(untilText('2026-12-22', '2026-12-22')).toBe('¡Es hoy!');
    expect(untilText('2026-12-20', '2026-12-22')).toBe('Ya ha pasado la fecha');
  });

  it('da la edad en días, meses o años', () => {
    expect(ageText('2026-12-22', '2026-12-22')).toBe('Hoy');
    expect(ageText('2026-12-21', '2026-12-22')).toBe('1 día');
    expect(ageText('2026-12-10', '2026-12-22')).toBe('12 días');
    expect(ageText('2026-09-10', '2026-12-22')).toBe('3 meses');
    expect(ageText('2026-09-23', '2026-12-22')).toBe('2 meses');
    expect(ageText('2025-12-22', '2026-12-22')).toBe('12 meses');
    expect(ageText('2024-10-22', '2026-12-22')).toBe('2 años y 2 meses');
    expect(ageText('2024-12-22', '2026-12-22')).toBe('2 años');
  });

  it('suma días aunque cambie el horario de verano', () => {
    expect(addDays('2027-03-27', 2)).toBe('2027-03-29');
  });
});
