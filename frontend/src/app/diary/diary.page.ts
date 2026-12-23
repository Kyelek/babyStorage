import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import {
  byDay, DETAILS, Diary, fromLocalInput, Kind, LogRecord, minutesBetween, parseKilos, RecordData,
  recordText, timeText, toLocalInput,
} from '../core/diary';
import { Live } from '../core/live';
import { Submission } from '../core/submission';
import { Screen } from '../screen';

const TEXTS: Record<Kind, { title: string; add: string; empty: string }> = {
  FEEDING: { title: 'Tomas', add: 'Apuntar una toma', empty: 'Todavía no has apuntado ninguna toma.' },
  SLEEP: { title: 'Sueño', add: 'Apuntar un sueño que ya acabó', empty: 'Todavía no has apuntado ningún sueño.' },
  DIAPER: { title: 'Pañales', add: 'Apuntar un pañal', empty: 'Todavía no has apuntado ningún pañal.' },
  WEIGHT: { title: 'Peso', add: 'Apuntar el peso', empty: 'Todavía no has apuntado ningún peso.' },
};

interface Form {
  id?: number;
  detail: string | null;
  start: string;
  end: string;
  amount: string;
  notes: string;
}

/** Tomas, sueño, pañales o peso: apuntar arriba y el historial debajo. */
@Component({
  selector: 'app-diary',
  imports: [Screen],
  template: `
    <app-screen [heading]="texts().title" [submission]="submission" [ready]="!!records()" (retry)="load()">
      @if (kind() === 'SLEEP' && !form().id) {
        <section class="flex flex-col gap-2 rounded-[20px] border-[5px] border-azul bg-white p-3.5 text-center shadow-[inset_0_0_0_4px_#f8dcdf]">
          @if (sleeping(); as sleep) {
            <b class="font-titulo text-[22px] text-[#8a4a58]">Durmiendo desde las {{ time(sleep.startedAt) }}</b>
            <button type="button" (click)="wake(sleep)" [disabled]="submission.busy()" [class]="primary">Se ha despertado</button>
          } @else {
            <button type="button" (click)="asleep()" [disabled]="submission.busy()" [class]="primary">Se ha dormido ahora</button>
          }
        </section>
      }

      <form (submit)="save($event)" class="flex flex-col gap-3 rounded-[20px] border border-[#f4d3d6] bg-white p-4" novalidate>
        <h2 class="font-titulo text-xl font-extrabold">{{ form().id ? 'Cambiar el apunte' : texts().add }}</h2>
        @if (details(); as options) {
          <div role="radiogroup" [attr.aria-label]="texts().title" class="grid gap-2" [class]="options.length === 3 ? 'grid-cols-3' : 'grid-cols-2'">
            @for (option of options; track option.value) {
              <button type="button" role="radio" [attr.aria-checked]="form().detail === option.value" (click)="set('detail', option.value)"
                class="min-h-12 rounded-full border-2 px-2 font-bold"
                [class]="form().detail === option.value ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : 'border-azul bg-white'">{{ option.label }}</button>
            }
          </div>
        }
        @if (amountLabel()) {
          <label class="flex flex-col gap-1 text-sm font-bold">{{ amountLabel() }}
            <input [value]="form().amount" (input)="set('amount', value($event))" [attr.inputmode]="kind() === 'WEIGHT' ? 'decimal' : 'numeric'"
              [placeholder]="kind() === 'WEIGHT' ? 'Por ejemplo: 3,45' : 'Opcional'" autocomplete="off" [class]="field">
          </label>
        }
        <label class="flex flex-col gap-1 text-sm font-bold">{{ kind() === 'SLEEP' ? 'Se durmió' : 'Cuándo' }}
          <input type="datetime-local" [value]="form().start" (change)="set('start', value($event))" [class]="field">
        </label>
        @if (kind() === 'SLEEP') {
          <label class="flex flex-col gap-1 text-sm font-bold">Se despertó
            <input type="datetime-local" [value]="form().end" (change)="set('end', value($event))" [class]="field">
          </label>
        }
        <label class="flex flex-col gap-1 text-sm font-bold">Notas
          <input [value]="form().notes" (input)="set('notes', value($event))" maxlength="300" placeholder="Opcional" autocomplete="off" [class]="field">
        </label>
        @if (problem()) {
          <p role="alert" class="text-center text-sm text-red-700">{{ problem() }}</p>
        }
        <button type="submit" [disabled]="submission.busy()" [class]="primary">Guardar</button>
        @if (form().id) {
          <div class="grid grid-cols-2 gap-2">
            <button type="button" (click)="reset()" class="min-h-11 font-bold text-azul-texto">Cancelar</button>
            <button type="button" (click)="remove()" [disabled]="submission.busy()" class="min-h-11 font-bold text-red-700">
              {{ confirming() ? 'Confirmar borrado' : 'Borrar' }}
            </button>
          </div>
        }
      </form>

      @for (group of days(); track group.day) {
        <section class="flex flex-col gap-2">
          <h2 class="font-titulo text-xl font-extrabold">{{ group.day }}</h2>
          @for (record of group.items; track record.id) {
            <button type="button" (click)="edit(record)" [attr.aria-label]="'Cambiar ' + text(record) + ', ' + time(record.startedAt)"
              class="flex min-h-[56px] items-center gap-3 rounded-2xl border border-[#f4d3d6] bg-white px-4 py-2 text-left">
              <b class="w-12 shrink-0 tabular-nums">{{ time(record.startedAt) }}</b>
              <span class="flex min-w-0 flex-1 flex-col">
                <span class="font-semibold">{{ text(record) }}</span>
                @if (change(record); as difference) {
                  <span class="text-[13px] text-[#5f5866]">{{ difference }}</span>
                }
                @if (record.notes) {
                  <span class="truncate text-[13px] text-[#5f5866]">{{ record.notes }}</span>
                }
              </span>
            </button>
          }
        </section>
      } @empty {
        <p class="mt-2 text-center text-[#5f5866]">{{ texts().empty }}</p>
      }
    </app-screen>
  `,
})
export class DiaryPage implements OnInit {
  private readonly diary = inject(Diary);
  /** Llega de la ruta. */
  readonly kind = input.required<Kind>();

  protected readonly submission = new Submission();
  protected readonly field = 'min-h-[46px] w-full rounded-full border-2 border-azul bg-white px-4 text-base font-normal';
  protected readonly primary = 'min-h-[50px] rounded-full bg-[#8a4a58] text-lg font-bold text-white disabled:opacity-60';
  protected readonly records = signal<LogRecord[] | null>(null);
  protected readonly form = signal<Form>({ detail: null, start: '', end: '', amount: '', notes: '' });
  protected readonly problem = signal('');
  protected readonly confirming = signal(false);

  protected readonly texts = computed(() => TEXTS[this.kind()]);
  protected readonly details = computed(() => DETAILS[this.kind()]);
  protected readonly days = computed(() => byDay(this.records() ?? [], (r) => r.startedAt));
  protected readonly sleeping = computed(() => this.records()?.find((r) => r.kind === 'SLEEP' && !r.endedAt));
  protected readonly amountLabel = computed(() => {
    if (this.kind() === 'WEIGHT') return 'Peso en kilos';
    if (this.kind() !== 'FEEDING') return '';
    const detail = this.form().detail;
    return detail === 'BOTTLE' ? 'Cantidad en ml' : detail === 'SOLIDS' ? '' : 'Minutos';
  });

  protected readonly time = timeText;
  protected readonly text = recordText;

  constructor() {
    inject(Live).on('log', () => this.refresh());
  }

  ngOnInit(): void {
    this.reset();
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(() => this.refresh());
  }

  private async refresh(): Promise<void> {
    this.records.set(await this.diary.records(this.kind()));
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  set<K extends keyof Form>(key: K, value: Form[K]): void {
    this.form.update((form) => ({ ...form, [key]: value }));
    // Los ml de un biberón no son los minutos de un pecho
    if (key === 'detail') this.form.update((form) => ({ ...form, amount: '' }));
  }

  reset(): void {
    const now = toLocalInput(new Date());
    this.form.set({ detail: this.details()?.[0].value ?? null, start: now, end: this.kind() === 'SLEEP' ? now : '', amount: '', notes: '' });
    this.problem.set('');
    this.confirming.set(false);
  }

  edit(record: LogRecord): void {
    this.problem.set('');
    this.confirming.set(false);
    this.form.set({
      id: record.id,
      detail: record.detail,
      start: toLocalInput(new Date(record.startedAt)),
      end: record.endedAt ? toLocalInput(new Date(record.endedAt)) : '',
      amount: record.amount === null ? '' : record.kind === 'WEIGHT' ? String(record.amount / 1000).replace('.', ',') : String(record.amount),
      notes: record.notes ?? '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  /** "+120 g desde el anterior", en el peso. */
  change(record: LogRecord): string {
    if (record.kind !== 'WEIGHT') return '';
    const list = this.records()!;
    const previous = list[list.indexOf(record) + 1];
    if (!previous) return '';
    const grams = record.amount! - previous.amount!;
    return `${grams > 0 ? '+' : grams < 0 ? '−' : ''}${Math.abs(grams)} g desde el anterior`;
  }

  asleep(): Promise<void> {
    return this.store({ kind: 'SLEEP', startedAt: new Date().toISOString(), endedAt: null, detail: null, amount: null, notes: null });
  }

  wake(sleep: LogRecord): Promise<void> {
    const { id, ...record } = sleep;
    return this.store({ ...record, endedAt: new Date().toISOString() }, id);
  }

  async save(event: Event): Promise<void> {
    event.preventDefault();
    const record = this.checked();
    if (record) await this.store(record, this.form().id);
  }

  async remove(): Promise<void> {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.diary.delete(this.form().id!);
      this.reset();
      await this.refresh();
    });
  }

  private store(record: RecordData, id?: number): Promise<void> {
    return this.submission.run(async () => {
      await this.diary.save(record, id);
      this.reset();
      await this.refresh();
    });
  }

  /** El apunte del formulario, o null si algo no cuadra. Son los mismos límites del backend. */
  private checked(): RecordData | null {
    const form = this.form();
    const kind = this.kind();
    const problem = (text: string) => {
      this.problem.set(text);
      return null;
    };
    if (!form.start) return problem('Pon la fecha y la hora.');
    if (new Date(form.start) > new Date()) return problem('Esa hora todavía no ha llegado.');

    let amount: number | null = null;
    if (kind === 'WEIGHT') {
      amount = parseKilos(form.amount);
      if (amount === null || amount < 300 || amount > 40_000) return problem('Escribe el peso en kilos, por ejemplo 3,45.');
    } else if (this.amountLabel() && form.amount.trim()) {
      amount = /^\d+$/.test(form.amount.trim()) ? Number(form.amount) : null;
      if (!amount || amount > 1000) return problem('La cantidad tiene que ser un número entre 1 y 1000.');
    }

    // Un sueño sin acabar se puede cambiar y dejar sin acabar; uno nuevo del formulario ya acabó
    const open = kind === 'SLEEP' && !form.end && form.id === this.sleeping()?.id && !!form.id;
    if (kind === 'SLEEP' && !open) {
      if (!form.end) return problem('Pon a qué hora se despertó.');
      if (form.end < form.start) return problem('Se despertó antes de dormirse: revisa las horas.');
      if (new Date(form.end) > new Date()) return problem('Esa hora todavía no ha llegado.');
      if (minutesBetween(form.start, form.end) > 24 * 60) return problem('Un sueño no puede durar más de un día.');
    }
    this.problem.set('');
    return {
      kind,
      startedAt: fromLocalInput(form.start),
      endedAt: kind === 'SLEEP' && form.end ? fromLocalInput(form.end) : null,
      detail: form.detail,
      amount,
      notes: form.notes.trim() || null,
    };
  }
}
