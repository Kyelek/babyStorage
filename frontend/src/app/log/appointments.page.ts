import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Option, Question } from '../ask/question';
import { Appointment, AppointmentData, dayText, Diary, timeText } from '../core/diary';
import { Live } from '../core/live';
import { Submission } from '../core/submission';

const DAY = 24 * 60;
const QUARTER = 15;

interface Answers {
  /** La cita elegida en la lista, o la que se está cambiando. */
  id: number;
  editing: boolean;
  title: string;
  /** Días desde hoy. */
  day: number;
  /** Minutos desde las 00:00. */
  minutes: number;
  place: string;
  notes: string;
}

const BLANK: Answers = { id: 0, editing: false, title: '', day: 7, minutes: 600, place: '', notes: '' };

const inDays = (days: number): Date => {
  const date = new Date();
  date.setHours(0, 0, 0, 0);
  date.setDate(date.getDate() + days);
  return date;
};
const longDay = (days: number) => inDays(days).toLocaleDateString('es-ES', { weekday: 'long', day: 'numeric', month: 'long' }).replace(',', '');
const hourText = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
/** El lunes de la semana de ese día, sin pasar de hoy. */
const monday = (day: number) => Math.max(0, day - ((inDays(day).getDay() + 6) % 7));

/** Las citas del médico: las próximas primero y después las pasadas. */
@Component({
  selector: 'app-appointments',
  imports: [Ask],
  template: `
    <app-ask [view]="view()" [trail]="flow.trail()" [submission]="submission" [problem]="problem()" [ready]="!!appointments()"
      [canBack]="flow.step() !== 'hecho'" (back)="back()" (retry)="load()" />
  `,
})
export class AppointmentsPage implements OnInit {
  private readonly diary = inject(Diary);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  protected readonly appointments = signal<Appointment[] | null>(null);
  protected readonly flow = new Flow<Answers>('lista', BLANK, () => '/dia');
  private readonly saved = signal<{ text: string; when: string; undo: () => Promise<unknown> } | null>(null);

  private readonly sorted = computed(() => {
    const now = Date.now();
    const list = this.appointments() ?? [];
    const next = list.filter((a) => Date.parse(a.startsAt) >= now);
    return [...next, ...list.filter((a) => Date.parse(a.startsAt) < now).reverse()];
  });
  private readonly current = computed(() => this.sorted().find((a) => a.id === this.flow.data().id) ?? this.sorted()[0]);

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

  protected back(): void {
    this.problem.set('');
    this.flow.back();
  }

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const data = flow.data();
    const title = data.editing ? 'Cambiar la cita' : 'Nueva cita';
    const ask = (question: string, options: Option[], note?: string): Question => ({ title, icon: 'citas', question, options, note });
    const adjust = (value: string, question: string, less: Partial<Answers>, more: Partial<Answers>, option: Option): Question =>
      ({ title, value, question, less: () => flow.set(less), more: () => flow.set(more), options: [option] });
    const write = (question: string, key: 'title' | 'place' | 'notes', max: number, options: Option[]): Question => ({
      title, question, options,
      field: { value: data[key], placeholder: 'Escríbelo o díctalo', max, set: (value) => flow.set({ [key]: value }) },
    });
    const toWeek = (text: string) => () => flow.go('semana', { title: text }, text);

    switch (flow.step()) {
      case 'nueva':
        return ask('¿Para qué es?', [
          { label: 'Otra cosa', act: () => flow.go('titulo', { title: '' }) },
          { label: 'Revisión', act: toWeek('Revisión') },
          { label: 'Vacunas', act: toWeek('Vacunas') },
        ]);
      case 'titulo':
        return write('¿Para qué es la cita?', 'title', 80, [{
          label: 'Seguir', act: () => this.needs(data.title, 'Escribe para qué es.', () => flow.go('semana', {}, data.title.trim())),
        }]);
      case 'semana': {
        const start = monday(data.day);
        return adjust(start ? `Semana del ${longDay(start).replace(/^\S+ /, '')}` : 'Esta semana', '¿Qué semana?',
          { day: Math.max(0, start - 7) }, { day: monday(start + 7) },
          { label: 'En esa semana', act: () => flow.go('dia', { day: start }) });
      }
      case 'dia':
        return adjust(longDay(data.day), '¿Qué día?', { day: Math.max(0, data.day - 1) }, { day: data.day + 1 },
          { label: 'Ese día', act: () => flow.go(data.editing ? 'hora' : 'parte', {}, longDay(data.day)) });
      case 'parte':
        return ask('¿Mañana o tarde?', [
          { label: 'Por la tarde', act: () => flow.go('hora', { minutes: 17 * 60 }) },
          { label: 'Por la mañana', act: () => flow.go('hora', { minutes: 10 * 60 }) },
        ]);
      case 'hora':
        return adjust(hourText(data.minutes), '¿A qué hora?', { minutes: (data.minutes - QUARTER + DAY) % DAY }, { minutes: (data.minutes + QUARTER) % DAY },
          data.editing ? { label: 'Guardar', act: () => this.save() } : { label: 'A esa hora', act: () => flow.go('sitio', {}, hourText(data.minutes)) });
      case 'sitio': {
        const usual = this.sorted().find((a) => a.place)?.place ?? 'Centro de salud';
        return ask(`¿En «${usual}»?`, [
          { label: 'En otro sitio', act: () => flow.go('otroSitio', { place: '' }) },
          { label: 'Sí', act: () => this.save({ place: usual }) },
        ]);
      }
      case 'otroSitio':
        return write('¿Dónde es?', 'place', 120, [{ label: 'Guardar', act: () => this.save() }]);
      case 'cambiar':
        return {
          ...ask('¿Qué cambiamos?', [
            { label: 'Borrarla', danger: true, act: () => flow.go('borrar') },
            { label: 'La nota', act: () => flow.go('nota') },
            { label: 'El día y la hora', act: () => flow.go('semana') },
          ], `${dayText(this.current().startsAt)}, ${timeText(this.current().startsAt)}`),
          title: this.current().title,
        };
      case 'nota':
        return write('¿Qué hay que recordar?', 'notes', 500, [{ label: 'Guardar', act: () => this.save() }]);
      case 'borrar':
        return ask('¿Seguro que la borramos?', [
          { label: 'Sí, borrar', danger: true, act: () => this.remove(this.current()) },
          { label: 'No', act: () => flow.back() },
        ], this.current()?.title);
      case 'hecho':
        return {
          title: 'Guardado', icon: 'ok', question: this.saved()?.text ?? '', note: this.saved()?.when,
          options: [{ label: 'Deshacer', act: () => this.undo() }, { label: 'Listo', act: () => flow.leave('/inicio') }],
        };
      default: {
        const list = this.sorted();
        const at = list.indexOf(this.current());
        const create = { label: 'Nueva cita', act: () => flow.go('nueva', BLANK) };
        if (!list.length) return { title: 'Citas del médico', icon: 'citas', question: 'Todavía no hay ninguna cita', options: [create] };
        return {
          title: 'Citas del médico', question: '¿Qué hacemos?',
          rows: list.map((a, i) => ({
            id: a.id, title: a.title, on: i === at, pick: () => flow.set({ id: a.id }),
            detail: [
              `${Date.parse(a.startsAt) < Date.now() ? 'Pasada · ' : ''}${dayText(a.startsAt)}, ${timeText(a.startsAt)}`, a.place, a.notes,
            ].filter(Boolean).join(' · '),
          })),
          options: [
            ...(list.length > 1 ? [{ label: 'Siguiente', act: () => flow.set({ id: list[(at + 1) % list.length].id }) }] : []),
            { label: 'Cambiar esta', act: () => this.edit(list[at]) },
            create,
          ],
        };
      }
    }
  });

  private edit(appointment: Appointment): void {
    const start = new Date(appointment.startsAt);
    const midnight = new Date(start).setHours(0, 0, 0, 0);
    this.flow.go('cambiar', {
      id: appointment.id, editing: true, title: appointment.title, place: appointment.place ?? '', notes: appointment.notes ?? '',
      // Con el cambio de hora un día no tiene siempre 24 horas
      day: Math.max(0, Math.round((midnight - inDays(0).getTime()) / 86_400_000)),
      minutes: start.getHours() * 60 + start.getMinutes(),
    });
  }

  private needs(text: string, problem: string, action: () => void): void {
    this.problem.set(text.trim() ? '' : problem);
    if (text.trim()) action();
  }

  private save(changes: Partial<Answers> = {}): Promise<void> {
    const data = { ...this.flow.data(), ...changes };
    const before = data.editing ? this.current() : undefined;
    const start = inDays(data.day);
    start.setHours(Math.floor(data.minutes / 60), data.minutes % 60);
    const appointment: AppointmentData = {
      title: data.title.trim(),
      // Al cambiar solo la nota, la fecha no se toca: puede ser una cita pasada
      startsAt: before && this.flow.step() === 'nota' ? before.startsAt : start.toISOString(),
      place: data.place.trim() || null,
      notes: data.notes.trim() || null,
    };
    return this.submission.run(async () => {
      const { id } = await this.diary.saveAppointment(appointment, before?.id);
      this.done(appointment, before ? () => this.diary.saveAppointment(plain(before), id) : () => this.diary.deleteAppointment(id));
    });
  }

  private remove(appointment: Appointment): Promise<void> {
    return this.submission.run(async () => {
      await this.diary.deleteAppointment(appointment.id);
      await this.refresh();
      await this.flow.reset('lista', BLANK);
    });
  }

  private done(appointment: AppointmentData, undo: () => Promise<unknown>): void {
    this.saved.set({ text: `Cita · ${appointment.title}`, when: `${dayText(appointment.startsAt)}, ${timeText(appointment.startsAt)}`, undo });
    this.flow.finish('hecho');
  }

  private undo(): Promise<void> {
    return this.submission.run(async () => {
      await this.saved()!.undo();
      await this.refresh();
      await this.flow.reset('lista', BLANK);
    });
  }
}

const plain = ({ title, startsAt, place, notes }: Appointment): AppointmentData => ({ title, startsAt, place, notes });
