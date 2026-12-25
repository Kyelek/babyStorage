import { Component, computed, inject, input, OnDestroy, OnInit, signal } from '@angular/core';
import {
  byDay, dayText, DETAILS, Diary, durationText, Kind, LogRecord, minutesBetween, RecordData, recordText, timeText, weightText,
} from '../core/diary';
import { todayIso } from '../core/dates';
import { Live } from '../core/live';
import { Submission } from '../core/submission';
import { ChoiceGroup } from '../ui/choice';
import { clock } from '../ui/clock';
import { DayStrip } from '../ui/day-strip';
import { Icon } from '../ui/icon';
import { SectionName } from '../ui/section-menu';
import { Sheet } from '../ui/sheet';
import { Stepper } from '../ui/stepper';
import { WeightChart } from './weight-chart';

const TEXTS: Record<Kind, { title: string; section: SectionName; since: string; empty: string }> = {
  FEEDING: { title: 'Tomas', section: 'tomas', since: 'Desde la última', empty: 'Todavía no has apuntado ninguna toma.' },
  SLEEP: { title: 'Sueño', section: 'sueno', since: 'Lleva despierto', empty: 'Todavía no has apuntado ningún sueño.' },
  DIAPER: { title: 'Pañales', section: 'panales', since: 'Desde el último', empty: 'Todavía no has apuntado ningún pañal.' },
  WEIGHT: { title: 'Peso', section: 'peso', since: 'La última vez', empty: 'Todavía no has apuntado ningún peso.' },
};

const MINUTE = 60_000;
const DAY_MINUTES = 24 * 60;
const MIN_GRAMS = 300;
const MAX_GRAMS = 40_000;
/** Lo que se propone sin nada apuntado antes. */
const FIRST_BOTTLE = 90;
const FIRST_BREAST = 15;
const FIRST_WEIGHT = 3500;

interface Draft {
  /** Sin id, todavía no se ha guardado. */
  id?: number;
  /** Se acaba de apuntar: se puede deshacer. */
  fresh: boolean;
  record: RecordData;
  changed: boolean;
}

/** Tomas, sueño, pañales o peso: lo que ha pasado en el centro y, abajo, apuntar con un toque y ajustarlo después. */
@Component({
  selector: 'app-diary',
  imports: [Sheet, Icon, DayStrip, Stepper, ChoiceGroup, WeightChart],
  template: `
    <app-sheet [active]="texts().section" [heading]="texts().title" [submission]="submission" [ready]="!!records()" (retry)="load()">
      @if (records(); as list) {
        <section class="marco">
          @if (sleeping(); as sleep) {
            <p class="gris text-[15px]">Durmiendo desde {{ day(sleep.startedAt) === 'Hoy' ? '' : day(sleep.startedAt).toLowerCase() + ' a ' }}las {{ time(sleep.startedAt) }}</p>
            <p class="dato">{{ since(sleep.startedAt) }}</p>
          } @else if (list[0]) {
            @if (kind() === 'WEIGHT') {
              <p class="gris text-[15px]">La última vez, {{ day(list[0].startedAt).toLowerCase() }}</p>
              <p class="dato">{{ weight(list[0].amount!) }}</p>
              <p class="gris mt-0.5">{{ difference(list[0]) }}</p>
            } @else {
              <p class="gris text-[15px]">{{ texts().since }}</p>
              <p class="dato">{{ since(list[0].endedAt ?? list[0].startedAt) }}</p>
              <p class="gris mt-0.5">{{ kind() === 'SLEEP' ? 'Se despertó a las ' + time(list[0].endedAt!) : text(list[0]) + ', a las ' + time(list[0].startedAt) }}</p>
            }
          } @else {
            <p class="gris">{{ texts().empty }}</p>
          }
        </section>
        @if (kind() === 'WEIGHT') {
          @if (list.length > 1) { <app-weight-chart [records]="list" /> }
        } @else {
          <section class="tarjeta">
            <p class="mb-1 font-bold">{{ today() }}</p>
            <app-day-strip [records]="list" [now]="now()" />
          </section>
        }
        @for (group of days(); track group.day) {
          <section class="flex flex-col gap-1.5">
            <h2 class="subtitulo">{{ group.day }}</h2>
            @for (record of group.items; track record.id) {
              <button type="button" (click)="edit(record)" [attr.aria-label]="'Cambiar ' + text(record) + ', ' + time(record.startedAt)"
                [attr.aria-current]="draft()?.id === record.id || null" class="fila" [class]="draft()?.id === record.id ? 'outline outline-2 -outline-offset-2 outline-[#8a4a58]' : ''">
                <b class="w-[46px] shrink-0 tabular-nums">{{ time(record.startedAt) }}</b>
                <span class="flex min-w-0 flex-1 flex-col"><span class="font-semibold">{{ text(record) }}</span>
                  @if (note(record); as extra) { <span class="gris break-words text-[13px]">{{ extra }}</span> }
                </span>
              </button>
            }
          </section>
        }
      }

      <div opciones class="contents">
        @if (draft(); as d) {
          <p class="mx-0.5 font-bold">{{ d.fresh ? 'Apuntado. ¿Lo ajustas?' : d.id ? 'Cambiar el apunte' : 'Un sueño que ya acabó' }}</p>
          @if (!d.fresh && details(); as options) {
            <app-choice [label]="texts().title" [options]="options" [columns]="options.length === 3 ? 3 : 2" [value]="d.record.detail" (pick)="setDetail($event)" />
          }
          <app-stepper [label]="kind() !== 'SLEEP' ? 'Cuándo' : d.record.endedAt ? 'Se despertó' : 'Se durmió'" [value]="moment()" [words]="true" [names]="['Antes', 'Después']" (step)="move($event)" />
          @if (d.record.endedAt) {
            <app-stepper label="Ha dormido" [value]="slept()" (step)="stretch($event)" />
          }
          @if (kind() === 'WEIGHT') {
            <app-stepper label="Kilos" [value]="weight(d.record.amount!)" (step)="setGrams($event * 100)" />
            <app-stepper label="Gramos" value="de 10 en 10" (step)="setGrams($event * 10)" />
          } @else if (kind() === 'FEEDING' && d.record.detail !== 'SOLIDS') {
            <app-stepper [label]="d.record.detail === 'BOTTLE' ? 'Biberón' : 'Pecho'" [value]="amountText()" (step)="setAmount($event)" />
          }
          <input aria-label="Nota" [value]="d.record.notes ?? ''" (input)="setNotes($any($event.target).value)" maxlength="300" placeholder="Nota (opcional)" autocomplete="off" class="campo">
          <div class="grid grid-cols-2 gap-2">
            @if (d.id) {
              <button type="button" (click)="remove()" [disabled]="submission.busy()" class="secundario" [class.text-red-700]="!d.fresh">{{ d.fresh ? 'Deshacer' : confirming() ? '¿Seguro? Borrar' : 'Borrar' }}</button>
            } @else {
              <button type="button" (click)="draft.set(null)" class="secundario">Cancelar</button>
            }
            <button type="button" (click)="finish()" [disabled]="submission.busy()" class="principal min-h-[54px] text-[17px]">{{ d.fresh ? 'Listo' : 'Guardar' }}</button>
          </div>
        } @else {
          @switch (kind()) {
            @case ('FEEDING') {
              <p class="mx-0.5 font-bold">Toca y queda apuntado</p>
              <div class="grid grid-cols-2 gap-2">
                @for (option of feedings(); track option.detail) {
                  <button type="button" (click)="add(option.detail, option.amount)" [disabled]="submission.busy()" class="opcion" [class.opcion-principal]="option.detail === usual()">
                    {{ option.label }}@if (option.text) { <span class="text-sm font-normal">{{ option.text }}</span> }
                  </button>
                }
              </div>
            }
            @case ('DIAPER') {
              <p class="mx-0.5 font-bold">Toca y queda apuntado</p>
              <button type="button" (click)="add('BOTH')" [disabled]="submission.busy()" class="opcion min-h-[62px]">Las dos</button>
              <div class="grid grid-cols-2 gap-2">
                <button type="button" (click)="add('DIRTY')" [disabled]="submission.busy()" class="opcion">Caca</button>
                <button type="button" (click)="add('WET')" [disabled]="submission.busy()" class="opcion opcion-principal">Pis</button>
              </div>
            }
            @case ('SLEEP') {
              @if (stale(); as sleep) {
                <p class="mx-0.5 font-bold">Ese sueño se quedó abierto. Di cuánto duró.</p>
                <button type="button" (click)="close(sleep)" class="principal">Cerrarlo</button>
              } @else {
                <button type="button" (click)="past()" class="secundario">Apuntar uno que ya acabó</button>
                <button type="button" (click)="toggle()" [disabled]="submission.busy()" class="principal min-h-[96px] gap-3.5 rounded-[32px] text-[21px]">
                  <app-icon name="sueno" [size]="34" [weight]="1.8" />{{ sleeping() ? 'Se ha despertado' : 'Se ha dormido' }}
                </button>
              }
            }
            @case ('WEIGHT') {
              <app-stepper label="Kilos" [value]="weight(grams())" (step)="grams.set(limit(grams() + $event * 100))" />
              <app-stepper label="Gramos" value="de 10 en 10" (step)="grams.set(limit(grams() + $event * 10))" />
              <button type="button" (click)="add(null, grams())" [disabled]="submission.busy()" class="principal">Guardar {{ weight(grams()) }}</button>
            }
          }
        }
      </div>
    </app-sheet>
  `,
})
export class DiaryPage implements OnInit, OnDestroy {
  private readonly diary = inject(Diary);
  /** Llega de la ruta. */
  readonly kind = input.required<Kind>();

  protected readonly submission = new Submission();
  protected readonly now = clock();
  protected readonly records = signal<LogRecord[] | null>(null);
  protected readonly draft = signal<Draft | null>(null);
  protected readonly confirming = signal(false);
  protected readonly grams = signal(FIRST_WEIGHT);

  protected readonly texts = computed(() => TEXTS[this.kind()]);
  protected readonly details = computed(() => DETAILS[this.kind()]);
  protected readonly days = computed(() => byDay(this.records() ?? [], (r) => r.startedAt));
  protected readonly sleeping = computed(() => this.records()?.find((r) => r.kind === 'SLEEP' && !r.endedAt));
  /** Un sueño no puede pasar de un día: si se quedó sin cerrar, hay que decir cuánto duró. */
  protected readonly stale = computed(() => {
    const sleep = this.sleeping();
    return sleep && minutesBetween(sleep.startedAt, this.now()) > DAY_MINUTES ? sleep : undefined;
  });

  protected readonly today = computed(() => {
    const today = todayIso(this.now());
    const list = (this.records() ?? []).filter((r) => todayIso(new Date(r.startedAt)) === today);
    if (this.kind() === 'FEEDING') return list.length === 1 ? 'Hoy, 1 toma' : `Hoy, ${list.length} tomas`;
    if (this.kind() === 'DIAPER') {
      const count = (detail: string) => list.filter((r) => r.detail === detail).length;
      return `Hoy: ${count('WET')} pis, ${count('DIRTY')} caca, ${count('BOTH')} las dos`;
    }
    const midnight = new Date(this.now()).setHours(0, 0, 0, 0);
    const slept = (this.records() ?? []).reduce((total, r) => {
      const from = Math.max(midnight, Date.parse(r.startedAt));
      const to = r.endedAt ? Date.parse(r.endedAt) : this.now().getTime();
      return total + Math.max(0, to - from) / MINUTE;
    }, 0);
    return `Hoy, ${durationText(Math.floor(slept))}`;
  });

  /** Lo que se suele tomar: lo de la última vez, y al otro pecho. */
  protected readonly usual = computed(() => {
    const last = this.records()?.[0]?.detail;
    return last === 'BREAST_LEFT' ? 'BREAST_RIGHT' : last === 'BREAST_RIGHT' ? 'BREAST_LEFT' : (last ?? 'BOTTLE');
  });
  protected readonly feedings = computed(() => {
    const last = (...details: string[]) => this.records()?.find((r) => r.amount && details.includes(r.detail!))?.amount;
    const breast = last('BREAST_LEFT', 'BREAST_RIGHT') ?? FIRST_BREAST;
    const bottle = last('BOTTLE') ?? FIRST_BOTTLE;
    return [
      { detail: 'BREAST_LEFT', label: 'Pecho izq.', amount: breast, text: `${breast} min` },
      { detail: 'BREAST_RIGHT', label: 'Pecho dcho.', amount: breast, text: `${breast} min` },
      { detail: 'SOLIDS', label: 'Comida', amount: null, text: '' },
      { detail: 'BOTTLE', label: 'Biberón', amount: bottle, text: `${bottle} ml` },
    ];
  });

  protected readonly time = timeText;
  protected readonly text = recordText;
  protected readonly day = dayText;
  protected readonly weight = weightText;

  protected readonly moment = computed(() => {
    const { startedAt, endedAt } = this.draft()!.record;
    const iso = endedAt ?? startedAt;
    if (minutesBetween(iso, this.now()) < 1) return 'Ahora';
    return `${dayText(iso)}, ${timeText(iso)}`;
  });
  protected readonly slept = computed(() => {
    const { startedAt, endedAt } = this.draft()!.record;
    return durationText(minutesBetween(startedAt, endedAt!));
  });
  protected readonly amountText = computed(() => {
    const { amount, detail } = this.draft()!.record;
    return amount ? `${amount} ${detail === 'BOTTLE' ? 'ml' : 'min'}` : 'Sin apuntar';
  });

  constructor() {
    inject(Live).on('log', () => this.refresh());
  }

  ngOnInit(): void {
    void this.load();
  }

  /** Si se cambia de sección sin tocar "Listo", lo ajustado de un apunte recién hecho no se pierde. */
  ngOnDestroy(): void {
    const draft = this.draft();
    if (draft?.fresh && draft.changed) void this.diary.save(draft.record, draft.id).catch(() => undefined);
  }

  load(): Promise<void> {
    return this.submission.run(async () => {
      await this.refresh();
      this.grams.set(this.records()?.[0]?.amount ?? FIRST_WEIGHT);
    });
  }

  private async refresh(): Promise<void> {
    this.records.set(await this.diary.records(this.kind()));
  }

  protected since(iso: string): string {
    const minutes = minutesBetween(iso, this.now());
    if (minutes < 1) return 'Ahora mismo';
    return minutes < 2 * DAY_MINUTES ? durationText(minutes) : `${Math.floor(minutes / DAY_MINUTES)} días`;
  }

  /** "+120 g desde el anterior", en el peso. */
  protected difference(record: LogRecord): string {
    const list = this.records()!;
    const previous = list[list.indexOf(record) + 1];
    if (!previous) return '';
    const grams = record.amount! - previous.amount!;
    return `${grams > 0 ? '+' : grams < 0 ? '−' : ''}${Math.abs(grams)} g desde el anterior`;
  }

  protected note(record: LogRecord): string {
    return [record.kind === 'WEIGHT' && this.difference(record), record.notes].filter(Boolean).join(' · ');
  }

  // ---- Apuntar

  protected add(detail: string | null, amount: number | null = null): Promise<void> {
    return this.create({ kind: this.kind(), startedAt: new Date().toISOString(), endedAt: null, detail, amount, notes: null });
  }

  protected toggle(): Promise<void> {
    const sleep = this.sleeping();
    if (!sleep) return this.add(null);
    const { id, ...record } = sleep;
    return this.submission.run(async () => {
      await this.diary.save({ ...record, endedAt: new Date().toISOString() }, id);
      await this.refresh();
    });
  }

  private create(record: RecordData): Promise<void> {
    return this.submission.run(async () => {
      const { id, ...saved } = await this.diary.save(record);
      this.draft.set({ id, record: saved, fresh: true, changed: false });
      await this.refresh();
    });
  }

  protected past(): void {
    const end = Date.now();
    this.draft.set({
      fresh: false, changed: true,
      record: { kind: 'SLEEP', startedAt: new Date(end - 60 * MINUTE).toISOString(), endedAt: new Date(end).toISOString(), detail: null, amount: null, notes: null },
    });
  }

  protected close({ id, ...record }: LogRecord): void {
    this.draft.set({ id, fresh: false, changed: true, record: { ...record, endedAt: new Date(Date.parse(record.startedAt) + 60 * MINUTE).toISOString() } });
  }

  // ---- Ajustar

  protected edit({ id, ...record }: LogRecord): void {
    this.confirming.set(false);
    this.draft.set({ id, record, fresh: false, changed: false });
  }

  private set(changes: Partial<RecordData>): void {
    this.draft.update((draft) => draft && { ...draft, changed: true, record: { ...draft.record, ...changes } });
  }

  protected setDetail(detail: string): void {
    const before = this.draft()!.record.detail;
    if (detail === before) return;
    // Los ml de un biberón no son los minutos de un pecho
    const same = detail.startsWith('BREAST') && before?.startsWith('BREAST');
    this.set({ detail, ...(same ? {} : { amount: this.feedings().find((f) => f.detail === detail)?.amount ?? null }) });
  }

  /** Mueve el momento: de 5 en 5 minutos, y el peso de día en día. Un sueño acabado se mueve entero. */
  protected move(by: number): void {
    const { startedAt, endedAt } = this.draft()!.record;
    const last = Date.parse(endedAt ?? startedAt);
    const to = Math.min(Date.now(), last + by * (this.kind() === 'WEIGHT' ? DAY_MINUTES : 5) * MINUTE);
    const moved = new Date(Date.parse(startedAt) + to - last).toISOString();
    this.set(endedAt ? { startedAt: moved, endedAt: new Date(to).toISOString() } : { startedAt: moved });
  }

  protected stretch(by: number): void {
    const { startedAt, endedAt } = this.draft()!.record;
    const minutes = Math.min(DAY_MINUTES, Math.max(5, minutesBetween(startedAt, endedAt!) + by * 5));
    this.set({ startedAt: new Date(Date.parse(endedAt!) - minutes * MINUTE).toISOString() });
  }

  protected setAmount(by: number): void {
    const { amount, detail } = this.draft()!.record;
    const [step, first] = detail === 'BOTTLE' ? [5, FIRST_BOTTLE] : [1, FIRST_BREAST];
    this.set({ amount: amount ? Math.min(1000, Math.max(step, amount + by * step)) : first });
  }

  protected limit(grams: number): number {
    return Math.min(MAX_GRAMS, Math.max(MIN_GRAMS, grams));
  }

  protected setGrams(by: number): void {
    this.set({ amount: this.limit(this.draft()!.record.amount! + by) });
  }

  protected setNotes(notes: string): void {
    this.set({ notes: notes || null });
  }

  protected finish(): Promise<void> {
    const { id, record, changed } = this.draft()!;
    return this.submission.run(async () => {
      if (changed) {
        await this.diary.save({ ...record, notes: record.notes?.trim() || null }, id);
        await this.refresh();
      }
      this.leave();
    });
  }

  protected async remove(): Promise<void> {
    const { id, fresh } = this.draft()!;
    if (!fresh && !this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.diary.delete(id!);
      await this.refresh();
      this.leave();
    });
  }

  private leave(): void {
    this.draft.set(null);
    this.confirming.set(false);
    if (this.kind() === 'WEIGHT') this.grams.set(this.records()?.[0]?.amount ?? FIRST_WEIGHT);
  }
}
