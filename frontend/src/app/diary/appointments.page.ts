import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { daysBetween, todayIso } from '../core/dates';
import { Appointment, dayText, Diary, timeText } from '../core/diary';
import { Live } from '../core/live';
import { Submission } from '../core/submission';
import { clock } from '../ui/clock';
import { Sheet } from '../ui/sheet';

/** Las citas del médico: cuánto falta para la próxima, las que vienen y las pasadas. */
@Component({
  selector: 'app-appointments',
  imports: [RouterLink, Sheet],
  template: `
    <app-sheet active="citas" heading="Citas del médico" [submission]="submission" [ready]="!!appointments()" (retry)="load()">
      <section class="marco">
        @if (upcoming()[0]; as next) {
          <p class="gris text-[15px]">La próxima</p>
          <p class="dato">{{ until(next) }}</p>
          <p class="gris mt-0.5">{{ next.title }}, {{ day(next.startsAt).toLowerCase() }} a las {{ time(next.startsAt) }}</p>
        } @else {
          <p class="gris">No tienes ninguna cita pendiente.</p>
        }
      </section>
      @for (group of groups(); track group.title) {
        <h2 class="subtitulo">{{ group.title }}</h2>
        @for (appointment of group.items; track appointment.id) {
          <a [routerLink]="'/citas/' + appointment.id" class="flex gap-3 rounded-[20px] bg-white px-3 py-2.5 leading-snug">
            <span class="grid w-14 shrink-0 place-content-center self-start rounded-2xl py-1.5 text-center leading-none" [class]="group.color">
              <span class="font-titulo text-2xl font-extrabold leading-none text-[#8a4a58]">{{ number(appointment) }}</span><span class="text-[13px]">{{ month(appointment) }}</span></span>
            <span class="min-w-0 break-words"><b class="block">{{ appointment.title }}</b>
              <span class="block text-sm text-azul-texto">{{ day(appointment.startsAt) }}, {{ time(appointment.startsAt) }}</span>
              @if (appointment.place) { <span class="gris block text-sm">{{ appointment.place }}</span> }
              @if (appointment.notes) { <span class="gris block text-sm">{{ appointment.notes }}</span> }
            </span>
          </a>
        }
      }
      <div opciones class="contents">
        @if (upcoming()[0]; as next) { <a [routerLink]="'/citas/' + next.id" class="secundario">Cambiar la próxima</a> }
        <a routerLink="/citas/nueva" class="principal">+ Nueva cita</a>
      </div>
    </app-sheet>
  `,
})
export class AppointmentsPage implements OnInit {
  private readonly diary = inject(Diary);
  private readonly now = clock();
  protected readonly submission = new Submission();
  protected readonly appointments = signal<Appointment[] | null>(null);
  protected readonly day = dayText;
  protected readonly time = timeText;

  protected readonly upcoming = computed(() => (this.appointments() ?? []).filter((a) => Date.parse(a.startsAt) >= this.now().getTime()));
  protected readonly groups = computed(() => [
    { title: 'Próximas', color: 'bg-[#f9dde1]', items: this.upcoming() },
    { title: 'Pasadas', color: 'bg-[#e6f0f7]', items: (this.appointments() ?? []).filter((a) => !this.upcoming().includes(a)).reverse() },
  ].filter((group) => group.items.length));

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

  protected until({ startsAt }: Appointment): string {
    const days = daysBetween(todayIso(this.now()), todayIso(new Date(startsAt)));
    return days === 0 ? 'Hoy' : days === 1 ? 'Mañana' : `En ${days} días`;
  }

  protected number({ startsAt }: Appointment): number {
    return new Date(startsAt).getDate();
  }

  protected month({ startsAt }: Appointment): string {
    return new Date(startsAt).toLocaleDateString('es-ES', { month: 'short' });
  }
}
