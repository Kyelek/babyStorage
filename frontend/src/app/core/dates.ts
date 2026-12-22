// Fechas `AAAA-MM-DD` como días de calendario, sin horas ni zonas horarias.

const DAY = 86_400_000;

const toDays = (iso: string): number => {
  const [y, m, d] = iso.split('-').map(Number);
  return Date.UTC(y, m - 1, d) / DAY;
};

export function todayIso(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function addDays(iso: string, days: number): string {
  return new Date((toDays(iso) + days) * DAY).toISOString().slice(0, 10);
}

/** Días de `from` a `to`; negativo si `to` es anterior. */
export function daysBetween(from: string, to: string): number {
  return toDays(to) - toDays(from);
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** "Faltan 83 días" hasta la fecha prevista. */
export function untilText(dueDate: string, today: string): string {
  const days = daysBetween(today, dueDate);
  if (days > 1) return `Faltan ${days} días`;
  if (days === 1) return 'Falta 1 día';
  if (days === 0) return '¡Es hoy!';
  return 'Ya ha pasado la fecha';
}

/** "12 días", "3 meses" o "1 año y 2 meses". */
export function ageText(birthDate: string, today: string): string {
  const days = daysBetween(birthDate, today);
  if (days <= 0) return 'Hoy';
  if (days < 60) return plural(days, 'día', 'días');
  const [by, bm, bd] = birthDate.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  const months = (ty - by) * 12 + (tm - bm) - (td < bd ? 1 : 0);
  if (months < 24) return plural(months, 'mes', 'meses');
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return plural(years, 'año', 'años') + (rest ? ` y ${plural(rest, 'mes', 'meses')}` : '');
}
