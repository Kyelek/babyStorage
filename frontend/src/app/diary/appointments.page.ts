import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Appointment, AppointmentData, dayText, Diary, fromLocalInput, timeText, toLocalInput } from '../core/diary';
import { Live } from '../core/live';
import { Submission } from '../core/submission';
import { Screen } from '../screen';

const BLANK = { id: undefined as number | undefined, title: '', start: '', place: '', notes: '' };

/** Las citas del médico, con las próximas primero. */
@Component({
  selector: 'app-appointments',
  imports: [Screen],
  template: `
    <app-screen heading="Citas del médico" [submission]="submission" [ready]="!!appointments()" (retry)="load()">
      <form (submit)="save($event)" class="flex flex-col gap-3 rounded-[20px] border border-[#f4d3d6] bg-white p-4" novalidate>
        <h2 class="font-titulo text-xl font-extrabold">{{ form().id ? 'Cambiar la cita' : 'Nueva cita' }}</h2>
        <label class="flex flex-col gap-1 text-sm font-bold">Para qué es
          <input [value]="form().title" (input)="set('title', $event)" maxlength="80" placeholder="Por ejemplo: revisión o vacunas" autocomplete="off" [class]="field">
        </label>
        <label class="flex flex-col gap-1 text-sm font-bold">Cuándo
          <input type="datetime-local" [value]="form().start" (change)="set('start', $event)" [class]="field">
        </label>
        <label class="flex flex-col gap-1 text-sm font-bold">Dónde
          <input [value]="form().place" (input)="set('place', $event)" maxlength="120" placeholder="Opcional" autocomplete="off" [class]="field">
        </label>
        <label class="flex flex-col gap-1 text-sm font-bold">Notas
          <textarea rows="2" maxlength="500" [value]="form().notes" (input)="set('notes', $event)" placeholder="Qué preguntar, qué llevar…"
            class="rounded-2xl border-2 border-azul bg-white px-4 py-2 text-base font-normal"></textarea>
        </label>
        @if (problem()) {
          <p role="alert" class="text-center text-sm text-red-700">{{ problem() }}</p>
        }
        <button type="submit" [disabled]="submission.busy()" class="min-h-[50px] rounded-full bg-[#8a4a58] text-lg font-bold text-white disabled:opacity-60">Guardar</button>
        @if (form().id) {
          <div class="grid grid-cols-2 gap-2">
            <button type="button" (click)="reset()" class="min-h-11 font-bold text-azul-texto">Cancelar</button>
            <button type="button" (click)="remove()" [disabled]="submission.busy()" class="min-h-11 font-bold text-red-700">
              {{ confirming() ? 'Confirmar borrado' : 'Borrar' }}
            </button>
          </div>
        }
      </form>

      @for (group of groups(); track group.title) {
        <section class="flex flex-col gap-2">
          <h2 class="font-titulo text-xl font-extrabold">{{ group.title }}</h2>
          @for (appointment of group.items; track appointment.id) {
            <button type="button" (click)="edit(appointment)" [attr.aria-label]="'Cambiar ' + appointment.title"
              class="flex flex-col rounded-2xl border border-[#f4d3d6] bg-white px-4 py-2.5 text-left">
              <b>{{ appointment.title }}</b>
              <span class="text-sm text-azul-texto">{{ day(appointment.startsAt) }}, {{ time(appointment.startsAt) }}</span>
              @if (appointment.place) {
                <span class="text-sm text-[#5f5866]">{{ appointment.place }}</span>
              }
              @if (appointment.notes) {
                <span class="whitespace-pre-line text-sm text-[#5f5866]">{{ appointment.notes }}</span>
              }
            </button>
          }
        </section>
      } @empty {
        <p class="mt-2 text-center text-[#5f5866]">Todavía no has apuntado ninguna cita.</p>
      }
    </app-screen>
  `,
})
export class AppointmentsPage implements OnInit {
  private readonly diary = inject(Diary);
  protected readonly submission = new Submission();
  protected readonly field = 'min-h-[46px] w-full rounded-full border-2 border-azul bg-white px-4 text-base font-normal';
  protected readonly appointments = signal<Appointment[] | null>(null);
  protected readonly form = signal(BLANK);
  protected readonly problem = signal('');
  protected readonly confirming = signal(false);
  protected readonly day = dayText;
  protected readonly time = timeText;

  protected readonly groups = computed(() => {
    const now = Date.now();
    const list = this.appointments() ?? [];
    const next = list.filter((a) => Date.parse(a.startsAt) >= now);
    const past = list.filter((a) => Date.parse(a.startsAt) < now).reverse();
    return [{ title: 'Próximas', items: next }, { title: 'Pasadas', items: past }].filter((g) => g.items.length);
  });

  constructor() {
    inject(Live).on('appointments', () => this.refresh());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(() => this.refresh());
  }

  private async refresh(): Promise<void> {
    this.appointments.set(await this.diary.appointments());
  }

  set(key: 'title' | 'start' | 'place' | 'notes', event: Event): void {
    const { value } = event.target as HTMLInputElement;
    this.form.update((form) => ({ ...form, [key]: value }));
  }

  reset(): void {
    this.form.set(BLANK);
    this.problem.set('');
    this.confirming.set(false);
  }

  edit(appointment: Appointment): void {
    this.reset();
    this.form.set({
      id: appointment.id,
      title: appointment.title,
      start: toLocalInput(new Date(appointment.startsAt)),
      place: appointment.place ?? '',
      notes: appointment.notes ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    const form = this.form();
    this.problem.set(!form.title.trim() ? 'Escribe para qué es la cita.' : !form.start ? 'Pon la fecha y la hora.' : '');
    if (this.problem()) return;
    const data: AppointmentData = {
      title: form.title.trim(),
      startsAt: fromLocalInput(form.start),
      place: form.place.trim() || null,
      notes: form.notes.trim() || null,
    };
    await this.submission.run(async () => {
      await this.diary.saveAppointment(data, form.id);
      this.reset();
      await this.refresh();
    });
  }

  async remove(): Promise<void> {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.diary.deleteAppointment(this.form().id!);
      this.reset();
      await this.refresh();
    });
  }
}
