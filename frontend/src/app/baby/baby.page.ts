import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Option, Question } from '../ask/question';
import { Baby, BabyStore, Sex } from '../core/baby.store';
import { addDays, daysBetween, todayIso } from '../core/dates';
import { Exit } from '../core/exit';
import { Submission } from '../core/submission';

/** Los mismos límites que comprueba el backend: días desde hoy. */
const LIMITS = { birth: [1 - 365 * 3, 0], due: [-60, 300] } as const;

interface Answers {
  born: boolean;
  /** La fecha de nacimiento o la prevista, según lo anterior. */
  date: string;
  sex: Sex;
  name: string;
}

const clamp = (iso: string, born: boolean): string => {
  const [min, max] = born ? LIMITS.birth : LIMITS.due;
  return addDays(todayIso(), Math.min(max, Math.max(min, daysBetween(todayIso(), iso))));
};

/** El mismo día de otro mes; si ese mes es más corto, su último día. */
export const addMonths = (iso: string, months: number): string => {
  const [year, month, day] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(year, month - 1 + months + 1, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
};

const text = (iso: string, options: Intl.DateTimeFormatOptions) => {
  const [year, month, day] = iso.split('-').map(Number);
  return new Date(year, month - 1, day).toLocaleDateString('es-ES', options);
};

/** Los datos del bebé: se piden antes del primer inicio y se cambian desde los ajustes. */
@Component({
  selector: 'app-baby',
  imports: [Ask],
  template: `
    <app-ask [view]="view()" [submission]="submission" [problem]="problem()" [canBack]="editing() || flow.step() !== 'nacido'" (back)="flow.back()" />
  `,
})
export class BabyPage implements OnInit {
  private readonly store = inject(BabyStore);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  protected readonly editing = computed(() => !!this.store.baby());
  protected readonly flow = new Flow<Answers>('nacido', { born: false, date: '', sex: 'UNKNOWN', name: '' }, () => '/cuenta');

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const data = flow.data();
    const title = this.store.baby()?.name || 'Tu bebé';
    const date = (iso: string) => clamp(iso, data.born);
    const start = (born: boolean): Option['act'] => () => {
      const baby = this.store.baby();
      const known = born ? baby?.birthDate : baby?.dueDate;
      flow.go('mes', { born, date: known ?? (born ? todayIso() : addDays(todayIso(), 90)), sex: baby?.sex ?? 'UNKNOWN', name: baby?.name ?? '' });
    };

    switch (flow.step()) {
      case 'nacido':
        return {
          title: this.editing() ? 'Datos del bebé' : 'Háblanos de tu bebé', logo: true, question: '¿Ya ha nacido?', equal: true,
          options: [
            ...(this.editing() ? [] : [{ label: 'Salir', act: () => this.submission.run(() => this.exit.logout()) }]),
            { label: 'Todavía no', act: start(false) }, { label: 'Sí', act: start(true) },
          ],
        };
      case 'mes':
        return {
          title, value: text(data.date, { month: 'long', year: 'numeric' }), question: data.born ? '¿En qué mes nació?' : '¿Para qué mes lo esperas?',
          less: () => flow.set({ date: date(addMonths(data.date, -1)) }), more: () => flow.set({ date: date(addMonths(data.date, 1)) }),
          options: [{ label: 'Ese mes', act: () => flow.go('dia') }],
        };
      case 'dia':
        return {
          title, value: text(data.date, { day: 'numeric', month: 'long' }), question: '¿Qué día?',
          less: () => flow.set({ date: date(addDays(data.date, -1)) }), more: () => flow.set({ date: date(addDays(data.date, 1)) }),
          options: [{ label: 'Ese día', act: () => flow.go('sexo') }],
        };
      case 'sexo': {
        const sex = (value: Sex, label: string): Option => ({ label, act: () => flow.go('nombre', { sex: value }) });
        return { title, logo: true, question: '¿Niña o niño?', equal: true, options: [sex('UNKNOWN', 'No lo sé'), sex('BOY', 'Niño'), sex('GIRL', 'Niña')] };
      }
      default:
        return {
          title, question: '¿Cómo se llama?',
          field: { value: data.name, placeholder: 'Su nombre', max: 40, set: (name) => flow.set({ name }) },
          options: [
            { label: 'Aún no tiene nombre', act: () => this.save('') },
            { label: 'Guardar', act: () => { this.problem.set(data.name.trim() ? '' : 'Escribe su nombre.'); return data.name.trim() ? this.save(data.name) : undefined; } },
          ],
        };
    }
  });

  ngOnInit(): void {
    // Sin servidor se rellena de cero; al guardar se verá el error
    void this.store.load().catch(() => null);
  }

  private save(name: string): Promise<void> {
    const { born, date, sex } = this.flow.data();
    const baby: Baby = {
      born, sex, name: name.trim() || null,
      dueDate: born ? (this.store.baby()?.dueDate ?? null) : date,
      birthDate: born ? date : null,
    };
    return this.submission.run(async () => {
      await this.store.save(baby);
      await this.flow.leave('/inicio');
    });
  }
}
