import { addMonths } from './baby.page';

describe('cambiar de mes', () => {
  it('conserva el día, o el último del mes si es más corto', () => {
    expect(addMonths('2026-03-15', 1)).toBe('2026-04-15');
    expect(addMonths('2027-01-31', 1)).toBe('2027-02-28');
    expect(addMonths('2027-01-05', -1)).toBe('2026-12-05');
  });
});
