import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Appointment, Diary } from '../core/diary';
import { Submission } from '../core/submission';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Sheet } from '../ui/sheet';
import { Stepper } from '../ui/stepper';

const DAY = 24 * 60;
const OTHER = '';
const HEALTH_CENTRE = 'Centro de salud';
const REASONS: Choice<string>[] = [
  { value: 'Vacunas', label: 'Vacunas' }, { value: 'Revisión', label: 'Revisión' },
  { value: 'Pediatra', label: 'Pediatra' }, { value: OTHER, label: 'Otra cosa' },
];

const inDays = (days: number): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};
const pad = (n: number) => String(n).padStart(2, '0');

/** Crear o cambiar una cita. */
@Component({
  selector: 'app-appointment',
  imports: [Sheet, Stepper, ChoiceGroup],
  template: `
    <app-sheet active="citas" [heading]="id() ? 'Cambiar la cita' : 'Nueva cita'" [submission]="submission" [ready]="loaded()" (retry)="load()">
      <section class="marco">
        <p class="break-words font-titulo text-[28px] font-extrabold leading-tight text-[#8a4a58]">{{ title() || 'Cita' }}</p>
        <p class="font-semibold">{{ longDay() }}, {{ hour() }}</p>
        <p class="gris break-words">{{ place() || 'Sin sitio' }}</p>
      </section>
      <h2 class="subtitulo">¿Para qué es?</h2>
      <app-choice label="Para qué es" [options]="reasons" [value]="customTitle() ? OTHER : title()" (pick)="pickTitle($event)" />
      @if (customTitle()) {
        <input aria-label="Para qué es la cita" [value]="title()" (input)="title.set($any($event.target).value)" maxlength="80" placeholder="Por ejemplo: ecografía" class="campo">
      }
      <h2 class="subtitulo">¿Dónde?</h2>
      <app-choice label="Dónde" [options]="places()" [value]="customPlace() ? OTHER : place()" (pick)="pickPlace($event)" />
      @if (customPlace()) {
        <input aria-label="Dónde es" [value]="place()" (input)="place.set($any($event.target).value)" maxlength="120" placeholder="Opcional" class="campo">
      }
      <h2 class="subtitulo">Nota</h2>
      <textarea aria-label="Nota" rows="2" [value]="notes()" (input)="notes.set($any($event.target).value)" maxlength="500" placeholder="Qué preguntar, qué llevar…"
        class="shrink-0 rounded-2xl border-2 border-azul bg-white px-4 py-2 outline-none focus:border-[#8a4a58]"></textarea>
      @if (id()) {
        <button type="button" (click)="remove()" [disabled]="submission.busy()" class="min-h-12 shrink-0 font-bold text-red-700">{{ confirming() ? '¿Seguro? Borrar la cita' : 'Borrar la cita' }}</button>
      }
      <div opciones class="contents">
        <app-stepper label="Semana" [value]="week()" (step)="move($event * 7)" />
        <app-stepper label="Día" [value]="shortDay()" (step)="move($event)" />
        <app-stepper label="Hora" [value]="hour()" (step)="minutes.set((minutes() + $event * 15 + 1440) % 1440)" />
        @if (problem()) { <p role="alert" class="px-1 font-semibold text-red-700">{{ problem() }}</p> }
        <button type="button" (click)="save()" [disabled]="submission.busy()" class="principal">Guardar</button>
      </div>
    </app-sheet>
  `,
})
export class AppointmentPage implements OnInit {
  private readonly diary = inject(Diary);
  private readonly router = inject(Router);
  /** Llega de la ruta al cambiar una que ya existe. */
  readonly id = input<string>();
  protected readonly submission = new Submission();
  protected readonly OTHER = OTHER;
  protected readonly reasons = REASONS;
  protected readonly loaded = signal(false);
  protected readonly problem = signal('');
  protected readonly confirming = signal(false);

  protected readonly title = signal('Vacunas');
  protected readonly customTitle = signal(false);
  protected readonly place = signal(HEALTH_CENTRE);
  protected readonly customPlace = signal(false);
  private readonly usualPlace = signal(HEALTH_CENTRE);
  protected readonly notes = signal('');
  /** Días desde hoy. */
  private readonly day = signal(7);
  /** Minutos desde las 00:00. */
  protected readonly minutes = signal(600);
  /** Una cita pasada se puede dejar en su día. */
  private minDay = 0;

  protected readonly places = computed<Choice<string>[]>(() => [
    { value: this.usualPlace(), label: this.usualPlace() }, { value: OTHER, label: 'Otro sitio' },
  ]);
  protected readonly hour = computed(() => `${pad(Math.floor(this.minutes() / 60))}:${pad(this.minutes() % 60)}`);
  protected readonly longDay = computed(() => {
    const text = inDays(this.day()).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
    return text[0].toUpperCase() + text.slice(1);
  });
  protected readonly shortDay = computed(() => inDays(this.day()).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }).replace(',', ''));
  protected readonly week = computed(() => {
    const monday = this.day() - ((inDays(this.day()).getDay() + 6) % 7);
    return monday <= 0 && monday > -7 ? 'Esta' : `Del ${inDays(monday).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  });

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(async () => {
      const list = await this.diary.appointments();
      const current = list.find((a) => String(a.id) === this.id());
      if (this.id() && !current) {
        await this.router.navigateByUrl('/citas', { replaceUrl: true });
        return;
      }
      const usual = list.filter((a) => a.place).at(-1)?.place;
      if (usual && usual.length <= 20) this.usualPlace.set(usual);
      this.place.set(this.usualPlace());
      if (current) this.fill(current);
      this.loaded.set(true);
    });
  }

  private fill(appointment: Appointment): void {
    const start = new Date(appointment.startsAt);
    this.title.set(appointment.title);
    this.customTitle.set(!REASONS.some((r) => r.value === appointment.title));
    this.place.set(appointment.place ?? '');
    this.customPlace.set(this.place() !== this.usualPlace());
    this.notes.set(appointment.notes ?? '');
    this.minutes.set(start.getHours() * 60 + start.getMinutes());
    // Con el cambio de hora un día no tiene siempre 24 horas
    this.day.set(Math.round((new Date(start).setHours(0, 0, 0, 0) - inDays(0).getTime()) / (DAY * 60_000)));
    this.minDay = Math.min(0, this.day());
  }

  protected move(days: number): void {
    this.day.update((day) => Math.max(this.minDay, day + days));
  }

  protected pickTitle(value: string): void {
    this.customTitle.set(value === OTHER);
    this.title.set(value);
  }

  protected pickPlace(value: string): void {
    this.customPlace.set(value === OTHER);
    this.place.set(value);
  }

  protected async save(): Promise<void> {
    this.problem.set(this.title().trim() ? '' : 'Escribe para qué es.');
    if (this.problem()) return;
    const start = inDays(this.day());
    start.setHours(Math.floor(this.minutes() / 60), this.minutes() % 60);
    await this.submission.run(async () => {
      await this.diary.saveAppointment({
        title: this.title().trim(), startsAt: start.toISOString(), place: this.place().trim() || null, notes: this.notes().trim() || null,
      }, this.id() ? Number(this.id()) : undefined);
      await this.router.navigateByUrl('/citas');
    });
  }

  protected async remove(): Promise<void> {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.diary.deleteAppointment(Number(this.id()));
      await this.router.navigateByUrl('/citas');
    });
  }
}
