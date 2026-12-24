import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BabyStore } from './core/baby.store';
import { ageText, daysBetween, todayIso, untilText } from './core/dates';
import { Appointment, dayText, Diary, durationText, LogRecord, recordText, Summary, timeText, weightText } from './core/diary';
import { InventoryStore } from './core/inventory.store';
import { Live } from './core/live';
import { Submission } from './core/submission';
import { clock } from './ui/clock';
import { DayStrip } from './ui/day-strip';
import { Icon, IconName } from './ui/icon';
import { Sheet } from './ui/sheet';

interface Card {
  icon: IconName;
  color: string;
  title: string;
  detail: string;
  url: string;
}

/** Tras repetir la toma, lo que tarda en admitir "Deshacer": un doble toque no la borra. */
const GUARD_MS = 700;

@Component({
  selector: 'app-home',
  imports: [RouterLink, Sheet, Icon, DayStrip],
  template: `
    <app-sheet active="inicio" heading="Mi bebé y yo" [submission]="submission" [ready]="!!baby()" (retry)="reload()">
      @if (baby(); as b) {
        <section class="marco flex items-center gap-3">
          <img src="bebe.png" alt="" width="104" height="75" class="h-auto w-[104px] shrink-0">
          <div class="min-w-0">
            <p class="break-words font-titulo text-[28px] font-extrabold leading-none text-[#8a4a58]">{{ b.born ? age() : until() }}</p>
            <p class="gris mt-1 break-words text-[15px] leading-snug">{{ b.name ? b.name + ' · ' : '' }}{{ b.born ? 'Nació el ' + date(b.birthDate) : 'Fecha prevista: ' + date(b.dueDate) }}</p>
          </div>
        </section>
        @if (b.born) {
          <section class="tarjeta">
            <div class="flex items-baseline justify-between"><h2 class="font-titulo text-xl font-extrabold">Hoy</h2><span class="gris text-sm">Son las {{ time(now()) }}</span></div>
            <app-day-strip [records]="records()" [now]="now()" [legend]="true" />
            <dl class="mt-2 grid grid-cols-[1fr_1.4fr_1fr] text-center leading-snug">
              <div class="flex flex-col-reverse"><dt class="gris text-sm">{{ summary()?.feedings === 1 ? 'toma' : 'tomas' }}</dt><dd class="text-lg font-bold">{{ summary()?.feedings ?? '–' }}</dd></div>
              <div class="flex flex-col-reverse"><dt class="gris text-sm">de sueño</dt><dd class="text-lg font-bold">{{ slept() }}</dd></div>
              <div class="flex flex-col-reverse"><dt class="gris text-sm">{{ summary()?.diapers === 1 ? 'pañal' : 'pañales' }}</dt><dd class="text-lg font-bold">{{ summary()?.diapers ?? '–' }}</dd></div>
            </dl>
          </section>
          <section class="tarjeta">
            <h2 class="font-titulo text-xl font-extrabold leading-tight">Lo último</h2>
            @if (summary(); as s) {
              @for (record of s.latest.slice(0, 3); track record.id) {
                <p class="mt-0.5 flex justify-between gap-3"><span class="font-semibold">{{ text(record) }}</span><span class="gris shrink-0 text-sm">{{ when(record.startedAt) }}</span></p>
              } @empty {
                <p class="gris">Todavía no has apuntado nada.</p>
              }
            } @else if (failed()) {
              <p role="alert">No hemos podido cargar lo último.</p>
              <button type="button" (click)="reload()" class="min-h-11 font-bold text-azul-texto">Reintentar</button>
            }
          </section>
        }
        @for (list of b.born ? [] : lists(); track list.id) {
          <a [routerLink]="'/inventario/lista/' + list.id" class="tarjeta block">
            <b class="font-titulo text-xl font-extrabold">{{ list.name }}</b>
            <span class="gris block">{{ list.ready }} de {{ list.total }} preparadas</span>
            <span aria-hidden="true" class="mt-1.5 block h-2.5 overflow-hidden rounded-full bg-rosa-claro"><span class="block h-2.5 rounded-full bg-[#8a4a58]" [style.width.%]="list.total ? (list.ready * 100) / list.total : 0"></span></span>
          </a>
        }
        @for (card of cards(); track card.url) {
          <a [routerLink]="card.url" class="flex items-center gap-3 rounded-[20px] bg-white px-3 py-2 leading-snug">
            <span class="grid h-11 w-11 shrink-0 place-items-center rounded-[14px]" [class]="card.color"><app-icon [name]="card.icon" /></span>
            <span class="min-w-0"><b class="block break-words">{{ card.title }}</b><span class="gris block truncate text-sm">{{ card.detail }}</span></span>
          </a>
        }
      }
      <div opciones class="contents">
        @if (baby()?.born) {
          @if (saved()) {
            <button type="button" (click)="undo()" [disabled]="submission.busy()" class="secundario min-h-[66px]">Deshacer la toma</button>
          } @else if (last(); as feeding) {
            <button type="button" (click)="repeat(feeding)" [disabled]="submission.busy()" class="principal min-h-[66px] gap-3">
              <app-icon name="repetir" [size]="26" [weight]="2" />
              <span class="text-left">Repetir la toma<span class="block text-[15px] font-semibold">{{ text(feeding) }} · Ahora</span></span>
            </button>
          } @else {
            <a routerLink="/tomas" class="principal">Apuntar una toma</a>
          }
        } @else if (asking()) {
          <p class="mx-0.5 font-bold">¡Enhorabuena! ¿Ha nacido hoy?</p>
          <a routerLink="/bebe" class="secundario">No, otro día</a>
          <button type="button" (click)="bornToday()" [disabled]="submission.busy()" class="principal">Sí, hoy</button>
        } @else {
          @if (lists()[0]; as bag) { <a [routerLink]="'/inventario/lista/' + bag.id" class="secundario">Preparar la bolsa</a> }
          <button type="button" (click)="asking.set(true)" class="principal">¡Ya ha nacido!</button>
        }
      </div>
    </app-sheet>
  `,
})
export class HomePage implements OnInit {
  private readonly babies = inject(BabyStore);
  private readonly inventory = inject(InventoryStore);
  private readonly router = inject(Router);
  private readonly diary = inject(Diary);
  protected readonly submission = new Submission();
  protected readonly now = clock();
  protected readonly summary = signal<Summary | null>(null);
  /** Tomas, sueños y pañales, para la tira del día. */
  protected readonly records = signal<LogRecord[]>([]);
  private readonly weights = signal<LogRecord[]>([]);
  private readonly appointments = signal<Appointment[]>([]);
  protected readonly failed = signal(false);
  protected readonly asking = signal(false);
  protected readonly saved = signal<{ id: number; at: number } | null>(null);
  protected readonly text = recordText;

  protected readonly baby = this.babies.baby;
  private readonly today = computed(() => todayIso(this.now()));
  protected readonly until = computed(() => untilText(this.baby()?.dueDate ?? this.today(), this.today()));
  protected readonly age = computed(() => ageText(this.baby()?.birthDate ?? this.today(), this.today()));
  protected readonly slept = computed(() => {
    const summary = this.summary();
    return summary ? durationText(summary.sleepMinutes) : '–';
  });
  protected readonly last = computed(() => this.records().find((r) => r.kind === 'FEEDING'));

  protected readonly lists = computed(() =>
    (this.inventory.snapshot()?.sections ?? []).filter((s) => s.kind !== 'CUSTOM')
      .map((s) => ({ id: s.id, name: s.name, ready: s.entries.filter((e) => e.ready).length, total: s.entries.length })));

  protected readonly cards = computed<Card[]>(() => {
    const cards: Card[] = [];
    const next = this.appointments().find((a) => Date.parse(a.startsAt) >= this.now().getTime());
    if (next) cards.push({ icon: 'citas', color: 'bg-azul-claro', title: next.title, detail: `${dayText(next.startsAt)}, ${timeText(next.startsAt)}`, url: '/citas' });
    const items = this.inventory.snapshot()?.items ?? [];
    const missing = items.filter((i) => i.status === 'MISSING');
    if (missing.length) {
      cards.push({
        icon: 'carro', color: 'bg-[#f4e1e6]', title: missing.length === 1 ? 'Te falta 1 cosa' : `Te faltan ${missing.length} cosas`,
        detail: missing.map((i) => i.name).join(', '), url: '/inventario/falta',
      });
    }
    const gifts = items.filter((i) => i.giftedBy && !i.thanked && i.status !== 'MISSING');
    if (gifts.length) {
      cards.push({
        icon: 'regalo', color: 'bg-azul-claro', title: gifts.length === 1 ? '1 regalo sin agradecer' : `${gifts.length} regalos sin agradecer`,
        detail: gifts.map((i) => `${i.name}, de ${i.giftedBy}`).join(' · '), url: '/inventario/regalos',
      });
    }
    const [weight, before] = this.weights();
    if (weight) {
      const grams = before ? weight.amount! - before.amount! : 0;
      cards.push({
        icon: 'peso', color: 'bg-[#f4e1e6]', title: weightText(weight.amount!),
        detail: before && grams ? `${Math.abs(grams)} g ${grams > 0 ? 'más' : 'menos'} que la vez anterior` : dayText(weight.startedAt), url: '/peso',
      });
    }
    return cards;
  });

  constructor() {
    const live = inject(Live);
    live.on('log', () => this.loadLog());
    live.on('baby', () => this.babies.refresh());
    live.on('inventory', () => this.inventory.load());
    live.on('appointments', () => this.loadAppointments());
  }

  ngOnInit(): void {
    if (!this.baby()) void this.reload();
    else void this.loadAll();
  }

  protected time(date: Date): string {
    return timeText(date.toISOString());
  }

  protected when(iso: string): string {
    const day = dayText(iso);
    return day === 'Hoy' ? timeText(iso) : `${day}, ${timeText(iso)}`;
  }

  protected date(iso: string | null): string {
    if (!iso) return '';
    const [year, month, day] = iso.split('-').map(Number);
    const far = Math.abs(daysBetween(this.today(), iso)) > 300;
    return new Date(year, month - 1, day).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: far ? 'numeric' : undefined });
  }

  /** Lo que no llega no estorba: cada parte se enseña cuando está. */
  private async loadAll(): Promise<void> {
    this.failed.set(false);
    void this.inventory.load().catch(() => undefined);
    void this.loadAppointments().catch(() => undefined);
    await this.loadLog().catch(() => this.failed.set(true));
  }

  private async loadAppointments(): Promise<void> {
    this.appointments.set(await this.diary.appointments());
  }

  private async loadLog(): Promise<void> {
    if (!this.baby()?.born) return;
    this.summary.set(await this.diary.summary());
    const lists = await Promise.all((['FEEDING', 'SLEEP', 'DIAPER', 'WEIGHT'] as const).map((kind) => this.diary.records(kind)));
    this.weights.set(lists.pop()!);
    this.records.set(lists.flat());
  }

  async reload(): Promise<void> {
    await this.submission.run(async () => {
      if (!(await this.babies.load())) await this.router.navigateByUrl('/bebe');
    });
    if (this.baby()) await this.loadAll();
  }

  protected bornToday(): Promise<void> {
    return this.submission.run(async () => {
      await this.babies.save({ ...this.baby()!, born: true, birthDate: todayIso() });
      this.asking.set(false);
      await this.loadAll();
    });
  }

  protected repeat({ detail, amount }: LogRecord): Promise<void> {
    return this.submission.run(async () => {
      const { id } = await this.diary.save({ kind: 'FEEDING', startedAt: new Date().toISOString(), endedAt: null, detail, amount, notes: null });
      this.saved.set({ id, at: Date.now() });
      await this.loadLog();
    });
  }

  protected async undo(): Promise<void> {
    const saved = this.saved()!;
    if (Date.now() - saved.at < GUARD_MS) return;
    await this.submission.run(async () => {
      await this.diary.delete(saved.id);
      this.saved.set(null);
      await this.loadLog();
    });
  }
}
