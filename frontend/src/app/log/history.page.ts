import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Option, Question } from '../ask/question';
import { dayText, DETAILS, Diary, durationText, Kind, LogRecord, minutesBetween, RecordData, recordText, timeText, weightText } from '../core/diary';
import { Live } from '../core/live';
import { Submission } from '../core/submission';
import { lessMinutes, moreMinutes } from './log.page';

type Changes = Partial<RecordData>;
const KINDS: Kind[] = ['FEEDING', 'SLEEP', 'DIAPER', 'WEIGHT'];
const STEP = 5 * 60_000;

const moved = (iso: string, by: number): string => new Date(Math.min(Date.now(), Date.parse(iso) + by)).toISOString();

/** Todo lo apuntado, lo último primero. Para mirar, corregir o borrar. */
@Component({
  selector: 'app-history',
  imports: [Ask],
  template: `
    <app-ask [view]="view()" [submission]="submission" [ready]="!!records()" (back)="flow.back()" (retry)="load()" />
  `,
})
export class HistoryPage implements OnInit {
  private readonly diary = inject(Diary);
  protected readonly submission = new Submission();
  protected readonly records = signal<LogRecord[] | null>(null);
  protected readonly flow = new Flow<{ id: number; changes: Changes }>('lista', { id: 0, changes: {} }, () => '/dia');

  private readonly current = computed(() => {
    const list = this.records() ?? [];
    return list.find((r) => r.id === this.flow.data().id) ?? list[0];
  });
  /** El apunte con lo que se está cambiando. */
  private readonly draft = computed(() => ({ ...this.current(), ...this.flow.data().changes }));

  constructor() {
    inject(Live).on('log', () => this.refresh());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(() => this.refresh());
  }

  private async refresh(): Promise<void> {
    const lists = await Promise.all(KINDS.map((kind) => this.diary.records(kind)));
    this.records.set(lists.flat().sort((a, b) => Date.parse(b.startedAt) - Date.parse(a.startedAt)));
  }

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const title = 'Lo apuntado';
    const records = this.records() ?? [];
    const record = this.current();
    if (!record) {
      return { title, question: 'Todavía no has apuntado nada', icon: 'ok', options: [{ label: 'Volver', act: () => flow.back() }] };
    }
    const draft = this.draft();
    const set = (changes: Changes) => flow.set({ changes: { ...flow.data().changes, ...changes } });
    const head = { title: recordText(record), note: `${dayText(record.startedAt)}, ${timeText(record.startedAt)}` };
    const adjust = (value: string, question: string, less: Changes, more: Changes): Question =>
      ({ ...head, value, question, less: () => set(less), more: () => set(more), options: [{ label: 'Guardar', act: () => this.save() }] });

    switch (flow.step()) {
      case 'cambiar':
        return { ...head, question: '¿Qué cambiamos?', icon: 'ok', options: this.changes(record) };
      case 'hora': {
        const start = draft.startedAt;
        return adjust(`${dayText(start)}, ${timeText(start)}`, record.kind === 'SLEEP' ? '¿Cuándo se durmió?' : '¿Cuándo fue?',
          this.shift(draft, -STEP), this.shift(draft, STEP));
      }
      case 'cantidad': {
        const amount = draft.amount ?? (draft.detail === 'BOTTLE' ? 90 : 15);
        const [by, text] = record.kind === 'WEIGHT' ? [10, weightText(amount)] : draft.detail === 'BOTTLE' ? [5, `${amount} ml`] : [1, `${amount} min`];
        const [min, max] = record.kind === 'WEIGHT' ? [300, 40_000] : [1, 1000];
        return adjust(text, '¿Cuánto fue?', { amount: Math.max(min, amount - by) }, { amount: Math.min(max, amount + by) });
      }
      case 'duracion': {
        const slept = minutesBetween(draft.startedAt, draft.endedAt!);
        const end = (minutes: number): Changes => ({ endedAt: new Date(Math.min(Date.now(), Date.parse(draft.startedAt) + minutes * 60_000)).toISOString() });
        return adjust(durationText(slept), '¿Cuánto durmió?', end(lessMinutes(slept)), end(moreMinutes(slept)));
      }
      case 'detalle':
        return {
          ...head, question: '¿Qué había?', icon: 'panales', equal: true,
          options: DETAILS.DIAPER!.map(({ value, label }) => ({ label, act: () => { set({ detail: value }); return this.save(); } })),
        };
      case 'borrar':
        return {
          ...head, question: '¿Seguro que lo borramos?', icon: 'ok',
          options: [{ label: 'Sí, borrar', danger: true, act: () => this.remove(record) }, { label: 'No', act: () => flow.back() }],
        };
      default: {
        const at = records.indexOf(record);
        const day = dayText(record.startedAt);
        const older = records.findIndex((r, i) => i > at && dayText(r.startedAt) !== day);
        const pick = (to: LogRecord) => () => flow.set({ id: to.id });
        return {
          title, question: '¿Cuál quieres?',
          rows: records.map((r) => ({
            id: r.id, title: recordText(r), detail: `${dayText(r.startedAt)}, ${timeText(r.startedAt)}${r.notes ? ` · ${r.notes}` : ''}`,
            on: r === record, pick: pick(r),
          })),
          options: [
            ...(older > 0 ? [{ label: 'Otro día', act: pick(records[older]) }] : []),
            { label: 'Cambiar este', act: () => flow.go('cambiar', { id: record.id, changes: {} }) },
            { label: 'Siguiente', act: pick(records[(at + 1) % records.length]) },
          ],
        };
      }
    }
  });

  private changes(record: LogRecord): Option[] {
    const go = (step: string) => () => this.flow.go(step);
    const second: Option[] =
      record.kind === 'DIAPER' ? [{ label: 'Lo que había', act: go('detalle') }]
      : record.kind === 'SLEEP' ? (record.endedAt ? [{ label: 'Cuánto durmió', act: go('duracion') }] : [])
      : record.detail === 'SOLIDS' ? []
      : [{ label: record.kind === 'WEIGHT' ? 'El peso' : 'La cantidad', act: go('cantidad') }];
    return [{ label: 'Borrarlo', danger: true, act: go('borrar') }, ...second, { label: 'La hora', act: go('hora') }];
  }

  /** Mover un sueño ya terminado mueve también su final: dura lo mismo. */
  private shift(draft: RecordData, by: number): Changes {
    if (!draft.endedAt) return { startedAt: moved(draft.startedAt, by) };
    const endedAt = moved(draft.endedAt, by);
    return { endedAt, startedAt: moved(draft.startedAt, Date.parse(endedAt) - Date.parse(draft.endedAt)) };
  }

  private save(): Promise<void> {
    const { id, ...record } = this.draft();
    return this.submission.run(async () => {
      await this.diary.save(record, id);
      await this.refresh();
      await this.flow.reset('lista', { id, changes: {} });
    });
  }

  private remove(record: LogRecord): Promise<void> {
    return this.submission.run(async () => {
      await this.diary.delete(record.id);
      await this.refresh();
      await this.flow.reset('lista', { id: 0, changes: {} });
    });
  }
}
