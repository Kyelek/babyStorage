import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { IconName } from '../ask/icon';
import { Option, Question } from '../ask/question';
import { BabyStore } from '../core/baby.store';
import { daysBetween, todayIso } from '../core/dates';
import { dayText, Diary, durationText, Kind, LogRecord, minutesBetween, RecordData, recordText, timeText, weightText } from '../core/diary';
import { Live } from '../core/live';
import { Submission } from '../core/submission';

const TEXTS: Record<Kind, { title: string; icon: IconName; first: string }> = {
  FEEDING: { title: 'Toma', icon: 'tomas', first: 'toma' },
  SLEEP: { title: 'Sueño', icon: 'sueno', first: 'sueno' },
  DIAPER: { title: 'Pañal', icon: 'panales', first: 'panal' },
  WEIGHT: { title: 'Peso', icon: 'peso', first: 'peso' },
};

const DAY_MINUTES = 24 * 60;
/** Desde esta edad se ofrece también la comida. */
const SOLIDS_DAYS = 150;
const MIN_GRAMS = 300;
const MAX_GRAMS = 40_000;

/** De 5 en 5 minutos al principio y de 15 en 15 después. */
export const lessMinutes = (n: number, min = 5): number => Math.max(min, n - (n > 15 ? 15 : 5));
export const moreMinutes = (n: number, max = DAY_MINUTES): number => Math.min(max, n + (n < 15 ? 5 : 15));

interface Answers {
  detail: string | null;
  /** null mientras no se haya tocado: entonces vale lo de la última vez. */
  amount: number | null;
  ago: number;
  slept: number;
  /** El sueño que se está apuntando ya ha terminado. */
  over: boolean;
}

const BLANK: Answers = { detail: null, amount: null, ago: 15, slept: 60, over: false };

/** Apuntar una toma, un sueño, un pañal o el peso, a base de preguntas. */
@Component({
  selector: 'app-log',
  imports: [Ask],
  template: `
    <app-ask [view]="view()" [trail]="flow.trail()" [submission]="submission" [ready]="!!records()" [canBack]="flow.step() !== 'hecho'"
      (back)="flow.back()" (retry)="load()" />
  `,
})
export class LogPage implements OnInit {
  private readonly diary = inject(Diary);
  private readonly babies = inject(BabyStore);
  /** Llega de la ruta. */
  readonly kind = input.required<Kind>();

  protected readonly submission = new Submission();
  protected readonly records = signal<LogRecord[] | null>(null);
  protected readonly flow = new Flow<Answers>('primera', BLANK, () => (this.kind() === 'WEIGHT' ? '/dia' : '/inicio'));
  /** Lo que se acaba de guardar y cómo quitarlo. */
  private readonly saved = signal<{ text: string; when: string; undo: () => Promise<unknown> } | null>(null);

  private readonly sleeping = computed(() => this.records()?.find((r) => r.kind === 'SLEEP' && !r.endedAt));
  private readonly solids = computed(() => {
    const birth = this.babies.baby()?.birthDate;
    return (!!birth && daysBetween(birth, todayIso()) >= SOLIDS_DAYS) || !!this.records()?.some((r) => r.detail === 'SOLIDS');
  });

  constructor() {
    inject(Live).on('log', () => this.refresh());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(async () => {
      // La edad decide si se ofrece la comida; si no se sabe, no hace falta parar
      await this.babies.load().catch(() => null);
      await this.refresh();
    });
  }

  private async refresh(): Promise<void> {
    this.records.set(await this.diary.records(this.kind()));
  }

  private lastAmount(...details: string[]): number | null {
    return this.records()?.find((r) => r.amount && details.includes(r.detail ?? ''))?.amount ?? null;
  }

  private readonly amount = computed(() => {
    const { amount, detail } = this.flow.data();
    if (amount !== null) return amount;
    if (this.kind() === 'WEIGHT') return this.records()?.[0]?.amount ?? 3500;
    return detail === 'BOTTLE' ? (this.lastAmount('BOTTLE') ?? 90) : (this.lastAmount('BREAST_LEFT', 'BREAST_RIGHT') ?? 15);
  });

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const data = flow.data();
    const { title, icon, first } = TEXTS[this.kind()];
    const ask = (question: string, options: Option[], note?: string): Question => ({ title, icon, question, options, note });
    const adjust = (value: string, question: string, less: Partial<Answers>, more: Partial<Answers>, option: Option, note?: string): Question =>
      ({ title, value, question, note, less: () => flow.set(less), more: () => flow.set(more), options: [option] });
    const amount = this.amount();

    switch (flow.step() === 'primera' ? first : flow.step()) {
      // ---- Toma
      case 'toma':
        return ask('¿Qué ha tomado?', [
          ...(this.solids() ? [{ label: 'Comida', act: () => flow.go('cuando', { detail: 'SOLIDS' }, 'Comida') }] : []),
          { label: 'Pecho', act: () => flow.go('pecho', {}, 'Pecho') },
          { label: 'Biberón', act: () => flow.go(this.lastAmount('BOTTLE') ? 'igual' : 'cantidad', { detail: 'BOTTLE' }, 'Biberón') },
        ]);
      case 'igual':
        return ask(`¿${amount} ml, como la última vez?`, [
          { label: 'No, otra cantidad', act: () => flow.go('cantidad') },
          { label: `Sí, ${amount} ml`, act: () => flow.go('cuando', { amount }, `${amount} ml`) },
        ]);
      case 'cantidad':
        return adjust(`${amount} ml`, '¿Cuánto ha tomado?', { amount: Math.max(5, amount - 5) }, { amount: Math.min(1000, amount + 5) },
          { label: 'Así está bien', act: () => flow.go('cuando', { amount }, `${amount} ml`) });
      case 'pecho': {
        const last = this.records()?.find((r) => r.detail?.startsWith('BREAST'))?.detail;
        const left = { label: 'Izquierdo', act: () => flow.go('rato', { detail: 'BREAST_LEFT' }, 'Izquierdo') };
        const right = { label: 'Derecho', act: () => flow.go('rato', { detail: 'BREAST_RIGHT' }, 'Derecho') };
        // Abajo, el que toca
        return ask('¿Qué pecho?', last === 'BREAST_RIGHT' ? [right, left] : [left, right],
          last ? `La última vez fue el ${last === 'BREAST_RIGHT' ? 'derecho' : 'izquierdo'}.` : undefined);
      }
      case 'rato':
        return adjust(`${amount} min`, '¿Cuánto rato?', { amount: Math.max(1, amount - 1) }, { amount: Math.min(1000, amount + 1) },
          { label: 'Así está bien', act: () => flow.go('cuando', { amount }, `${amount} min`) });

      // ---- Pañal
      case 'panal':
        return ask('¿Qué había?', [
          { label: 'Caca', act: () => flow.go('ambas', { detail: 'DIRTY' }, 'Caca') },
          { label: 'Pis', act: () => flow.go('ambas', { detail: 'WET' }, 'Pis') },
        ]);
      case 'ambas': {
        const wet = data.detail === 'WET';
        return ask(wet ? '¿Y caca también?' : '¿Y pis también?', [
          { label: 'Sí, las dos', act: () => flow.go('cuando', { detail: 'BOTH' }, 'Las dos') },
          { label: wet ? 'No, solo pis' : 'No, solo caca', act: () => flow.go('cuando') },
        ]);
      }

      // ---- Cuándo, para todo lo que ya ha pasado
      case 'cuando':
        return ask(data.over ? '¿Se acaba de despertar?' : '¿Ha sido ahora?', [
          { label: 'No, antes', act: () => flow.go('hace') },
          { label: 'Sí, ahora', act: () => this.save(0) },
        ]);
      case 'hace':
        return adjust(`Hace ${durationText(data.ago)}`, '¿Hace cuánto?', { ago: lessMinutes(data.ago) }, { ago: moreMinutes(data.ago) },
          { label: 'Así está bien', act: () => this.save(data.ago) });

      // ---- Sueño
      case 'sueno': {
        const sleep = this.sleeping();
        if (!sleep) {
          return ask('¿Se ha dormido ahora?', [
            { label: 'No, antes', act: () => flow.go('sigue') },
            { label: 'Sí, ahora', act: () => this.save(0) },
          ]);
        }
        const since = `Durmiendo desde ${dayText(sleep.startedAt).toLowerCase()} a las ${timeText(sleep.startedAt)}.`;
        // Un sueño no puede pasar de un día: si se quedó sin cerrar, hay que decir cuánto duró
        if (minutesBetween(sleep.startedAt, new Date()) > DAY_MINUTES) {
          return ask('Ese sueño se quedó abierto. ¿Lo cerramos?', [
            { label: 'Borrarlo', danger: true, act: () => this.discard(sleep) },
            { label: 'Sí, cerrarlo', act: () => flow.go('duro') },
          ], since);
        }
        return ask('¿Se ha despertado ahora?', [
          { label: 'No, antes', act: () => flow.go('desperto') },
          { label: 'Sí, ahora', act: () => this.wake(sleep, new Date()) },
        ], since);
      }
      case 'sigue':
        return ask('¿Sigue dormido?', [
          { label: 'No, ya despertó', act: () => flow.go('durmio', { over: true }) },
          { label: 'Sí, sigue', act: () => flow.go('hace', { over: false }) },
        ]);
      case 'durmio':
        return adjust(durationText(data.slept), '¿Cuánto ha dormido?', { slept: lessMinutes(data.slept) }, { slept: moreMinutes(data.slept) },
          { label: 'Así está bien', act: () => flow.go('cuando', {}, durationText(data.slept)) });
      case 'duro':
        return adjust(durationText(data.slept), '¿Cuánto durmió?', { slept: lessMinutes(data.slept) }, { slept: moreMinutes(data.slept) },
          { label: 'Guardar', act: () => this.wake(this.sleeping()!, new Date(Date.parse(this.sleeping()!.startedAt) + data.slept * 60_000)) });
      case 'desperto': {
        const start = this.sleeping()?.startedAt ?? new Date().toISOString();
        const max = Math.max(1, minutesBetween(start, new Date()));
        const ago = Math.min(data.ago, max);
        return adjust(`Hace ${durationText(ago)}`, '¿Hace cuánto se despertó?', { ago: lessMinutes(ago, Math.min(5, max)) }, { ago: moreMinutes(ago, max) },
          { label: 'Así está bien', act: () => this.wake(this.sleeping()!, new Date(Date.now() - ago * 60_000)) });
      }

      // ---- Peso
      case 'peso': {
        const last = this.records()?.[0];
        return adjust(weightText(amount), '¿Cuánto pesa, más o menos?', { amount: Math.max(MIN_GRAMS, amount - 100) }, { amount: Math.min(MAX_GRAMS, amount + 100) },
          { label: 'Más o menos así', act: () => flow.go('gramos', { amount }) },
          last ? `La última vez, ${weightText(last.amount!)} (${dayText(last.startedAt).toLowerCase()}).` : 'De 100 en 100 gramos.');
      }
      case 'gramos':
        return adjust(weightText(amount), '¿Lo afinamos?', { amount: Math.max(MIN_GRAMS, amount - 10) }, { amount: Math.min(MAX_GRAMS, amount + 10) },
          { label: 'Guardar', act: () => this.save(0) }, 'De 10 en 10 gramos.');

      default:
        return {
          title: 'Apuntado', icon: 'ok', question: this.saved()?.text ?? '', note: this.saved()?.when,
          options: [{ label: 'Deshacer', act: () => this.undo() }, { label: 'Listo', act: () => flow.leave('/inicio') }],
        };
    }
  });

  /** Guarda lo contestado. `ago` son los minutos que hace que pasó o que terminó. */
  private save(ago: number): Promise<void> {
    const kind = this.kind();
    const { detail, slept, over } = this.flow.data();
    const moment = Date.now() - ago * 60_000;
    const finished = kind === 'SLEEP' && over;
    const record: RecordData = {
      kind,
      startedAt: new Date(finished ? moment - slept * 60_000 : moment).toISOString(),
      endedAt: finished ? new Date(moment).toISOString() : null,
      detail: kind === 'FEEDING' || kind === 'DIAPER' ? detail : null,
      amount: kind === 'WEIGHT' || (kind === 'FEEDING' && detail !== 'SOLIDS') ? this.amount() : null,
      notes: null,
    };
    return this.submission.run(async () => {
      const { id } = await this.diary.save(record);
      this.done(recordText(record), ago ? `Hace ${durationText(ago)}` : 'Ahora', () => this.diary.delete(id));
    });
  }

  private wake(sleep: LogRecord, end: Date): Promise<void> {
    const { id, ...record } = sleep;
    return this.submission.run(async () => {
      const ended = { ...record, endedAt: end.toISOString() };
      await this.diary.save(ended, id);
      this.done(recordText(ended), `Se despertó a las ${timeText(ended.endedAt)}`, () => this.diary.save(record, id));
    });
  }

  private discard(sleep: LogRecord): Promise<void> {
    const { id, ...record } = sleep;
    return this.submission.run(async () => {
      await this.diary.delete(id);
      this.done('Borrado', '', () => this.diary.save(record));
    });
  }

  private done(text: string, when: string, undo: () => Promise<unknown>): void {
    this.saved.set({ text, when, undo });
    this.flow.finish('hecho');
  }

  private undo(): Promise<void> {
    return this.submission.run(async () => {
      await this.saved()!.undo();
      await this.flow.leave('/inicio');
    });
  }
}
