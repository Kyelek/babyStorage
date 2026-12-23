import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { firstValueFrom } from 'rxjs';
import { addDays, todayIso } from './dates';

export type Kind = 'FEEDING' | 'SLEEP' | 'DIAPER' | 'WEIGHT';

export interface RecordData {
  kind: Kind;
  startedAt: string;
  endedAt: string | null;
  detail: string | null;
  /** Minutos (pecho), ml (biberón) o gramos (peso). */
  amount: number | null;
  notes: string | null;
}

export interface LogRecord extends RecordData {
  id: number;
}

export interface Summary {
  feedings: number;
  diapers: number;
  sleepMinutes: number;
  sleepingSince: string | null;
  latest: LogRecord[];
}

export interface AppointmentData {
  title: string;
  startsAt: string;
  place: string | null;
  notes: string | null;
}

export interface Appointment extends AppointmentData {
  id: number;
}

export const DETAILS: Partial<Record<Kind, { value: string; label: string }[]>> = {
  FEEDING: [
    { value: 'BREAST_LEFT', label: 'Pecho izquierdo' },
    { value: 'BREAST_RIGHT', label: 'Pecho derecho' },
    { value: 'BOTTLE', label: 'Biberón' },
    { value: 'SOLIDS', label: 'Comida' },
  ],
  DIAPER: [
    { value: 'WET', label: 'Pis' },
    { value: 'DIRTY', label: 'Caca' },
    { value: 'BOTH', label: 'Las dos' },
  ],
};

const pad = (n: number) => String(n).padStart(2, '0');

/** Lo que entiende un campo de fecha y hora, en la hora del dispositivo. */
export function toLocalInput(date: Date): string {
  return `${todayIso(date)}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export const fromLocalInput = (value: string): string => new Date(value).toISOString();

export function timeText(iso: string): string {
  const date = new Date(iso);
  return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** "Hoy", "Ayer" o "lun, 21 dic". Lleva el año si no es el actual. */
export function dayText(iso: string, now = new Date()): string {
  const date = new Date(iso);
  const day = todayIso(date);
  const today = todayIso(now);
  if (day === today) return 'Hoy';
  if (day === addDays(today, -1)) return 'Ayer';
  if (day === addDays(today, 1)) return 'Mañana';
  const year = date.getFullYear() === now.getFullYear() ? undefined : 'numeric';
  return date.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short', year });
}

/** "45 min", "2 h" o "1 h 20 min". */
export function durationText(minutes: number): string {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export const minutesBetween = (from: string, to: string | Date): number =>
  Math.max(0, Math.floor((new Date(to).getTime() - new Date(from).getTime()) / 60_000));

/** "3,45 kg" */
export const weightText = (grams: number): string =>
  `${(grams / 1000).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 3 })} kg`;

/** Los gramos de un peso escrito en kilos, con coma o con punto; null si no es un número. */
export function parseKilos(text: string): number | null {
  const clean = text.trim().replace(',', '.');
  return /^\d+(\.\d+)?$/.test(clean) ? Math.round(Number(clean) * 1000) : null;
}

/** Un apunte en pocas palabras: "Biberón · 120 ml". */
export function recordText(record: RecordData): string {
  const detail = DETAILS[record.kind]?.find((d) => d.value === record.detail)?.label;
  switch (record.kind) {
    case 'FEEDING': {
      const unit = record.detail === 'BOTTLE' ? 'ml' : record.detail === 'SOLIDS' ? '' : 'min';
      return record.amount && unit ? `${detail} · ${record.amount} ${unit}` : detail!;
    }
    case 'DIAPER':
      return `Pañal · ${detail}`;
    case 'WEIGHT':
      return `Peso · ${weightText(record.amount!)}`;
    case 'SLEEP':
      return record.endedAt ? `Sueño · ${durationText(minutesBetween(record.startedAt, record.endedAt))}` : 'Durmiendo';
  }
}

/** Reúne por días una lista ya ordenada. */
export function byDay<T>(list: T[], date: (item: T) => string): { day: string; items: T[] }[] {
  const days: { day: string; items: T[] }[] = [];
  for (const item of list) {
    const day = dayText(date(item));
    if (days.at(-1)?.day === day) days.at(-1)!.items.push(item);
    else days.push({ day, items: [item] });
  }
  return days;
}

/** Los apuntes del bebé y sus citas. */
@Injectable({ providedIn: 'root' })
export class Diary {
  private readonly http = inject(HttpClient);

  summary(): Promise<Summary> {
    // El servidor no sabe cuándo empieza el día de quien mira
    const midnight = new Date();
    midnight.setHours(0, 0, 0, 0);
    return firstValueFrom(this.http.get<Summary>('/api/log/summary', { params: { since: midnight.toISOString() } }));
  }

  records(kind: Kind): Promise<LogRecord[]> {
    return firstValueFrom(this.http.get<LogRecord[]>('/api/log', { params: { kind } }));
  }

  save(record: RecordData, id?: number): Promise<LogRecord> {
    return firstValueFrom(
      id ? this.http.put<LogRecord>(`/api/log/${id}`, record) : this.http.post<LogRecord>('/api/log', record),
    );
  }

  delete(id: number): Promise<unknown> {
    return firstValueFrom(this.http.delete(`/api/log/${id}`));
  }

  appointments(): Promise<Appointment[]> {
    return firstValueFrom(this.http.get<Appointment[]>('/api/appointments'));
  }

  saveAppointment(data: AppointmentData, id?: number): Promise<Appointment> {
    return firstValueFrom(
      id
        ? this.http.put<Appointment>(`/api/appointments/${id}`, data)
        : this.http.post<Appointment>('/api/appointments', data),
    );
  }

  deleteAppointment(id: number): Promise<unknown> {
    return firstValueFrom(this.http.delete(`/api/appointments/${id}`));
  }
}
