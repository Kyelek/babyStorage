import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { BabyStore } from '../core/baby.store';
import { assess, averages, Contractions, lasting, minutesText, zone } from '../core/contractions';
import { daysBetween, todayIso } from '../core/dates';
import { byDay, durationText, timeText } from '../core/diary';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';

/** Duración de un embarazo hasta la fecha prevista, en días. */
const PREGNANCY_DAYS = 280;
/** Lo que tarda el botón en admitir otro toque: uno doble no empieza y para a la vez. */
const GUARD_MS = 700;
/** Las que se ven sin tocar "Ver todas". */
const SHOWN = 4;

/** El contador de contracciones: un botón, cada cuánto vienen y si eso indica que es el parto. */
@Component({
  selector: 'app-labour',
  imports: [Sheet, Icon, ChoiceGroup],
  template: `
    <app-sheet active="parto" heading="Contracciones">
      <section [attr.role]="alarm() ? 'alert' : 'status'" class="marco shrink-0" [class]="alarm() ? '!border-[#8a4a58] !bg-[#8a4a58] text-white !shadow-none' : ''">
        <p class="font-titulo text-[25px] font-extrabold leading-tight" [class.text-[#8a4a58]]="!alarm()">{{ result().title }}</p>
        <p class="mt-1 text-[15px] leading-snug">{{ result().text }}</p>
      </section>
      @if (contractions.list().length) {
        <section class="tarjeta shrink-0">
          <dl class="grid grid-cols-3 text-center leading-snug">
            @for (item of stats(); track item.label) {
              <div class="flex flex-col-reverse"><dt class="gris text-sm">{{ item.label }}</dt><dd class="font-titulo text-[20px] font-extrabold text-[#8a4a58]">{{ item.value }}</dd></div>
            }
          </dl>
          <ol aria-label="Cada cuánto vienen" class="mt-2 grid grid-cols-3 gap-1 text-center text-[13px] font-bold leading-tight">
            @for (label of zones; track label) {
              <li [attr.aria-current]="$index === current() || null" class="rounded-full px-1 py-1.5" [class]="$index === current() ? 'bg-[#8a4a58] text-white' : 'bg-[#f6eee8] text-[#5f5866]'">{{ label }}</li>
            }
          </ol>
        </section>
      }
      @if (contractions.first() === null || changing()) {
        <section class="tarjeta shrink-0">
          <h2 class="mb-1.5 font-bold">¿Es el primer parto?</h2>
          <app-choice label="Primer parto" [options]="answers" [value]="contractions.first()" (pick)="answer($event)" />
        </section>
      }
      <section class="shrink-0 rounded-[20px] bg-[#fbdfe2] px-3.5 py-3 text-[15px] leading-snug">
        <h2 class="font-bold">Llama ya, sin contar, si…</h2>
        <p>Rompe la bolsa, hay sangre, el bebé se mueve menos, hay fiebre o un dolor de cabeza muy fuerte, o son menos de 37 semanas.</p>
        <p class="mt-1">Con ganas de empujar, <a href="tel:112" class="inline-block py-1 font-bold text-[#8a4a58] underline">llama al 112</a>.</p>
      </section>
      @for (group of days(); track group.day) {
        <section class="flex shrink-0 flex-col gap-1.5">
          <h2 class="subtitulo">{{ group.day }}</h2>
          @for (row of group.items; track row.start) {
            <div class="fila !py-1">
              <b class="w-[46px] shrink-0 tabular-nums">{{ row.time }}</b>
              <span class="min-w-0 flex-1 leading-snug"><span class="block font-semibold">{{ row.length }}</span>
                @if (row.gap) { <span class="gris block text-[13px]">{{ row.gap }} después de la anterior</span> }</span>
              <button type="button" (click)="remove(row.start)" [attr.aria-label]="(removing() === row.start ? 'Sí, borrar' : 'Borrar') + ' la de las ' + row.time" class="grid h-11 min-w-11 shrink-0 place-items-center rounded-full text-sm font-bold text-red-700">
                @if (removing() === row.start) { ¿Borrar? } @else { <app-icon name="borrar" [size]="20" /> }</button>
            </div>
          }
        </section>
      }
      @if (contractions.list().length > shown && !all()) {
        <button type="button" (click)="all.set(true)" class="min-h-11 shrink-0 font-bold text-azul-texto">Ver todas ({{ contractions.list().length }})</button>
      }
      <p class="gris mx-0.5 text-[13px] leading-snug">Avisa con {{ contractions.first() ? 'una cada 5 min' : 'una cada 10 min' }} durante una hora, la pauta de la Junta de Andalucía{{ contractions.first() ? ' en el primer parto' : ' si no es el primero' }}. No es un diagnóstico: lo que diga tu matrona va primero.</p>
      @if (contractions.first() !== null && !changing()) {
        <button type="button" (click)="changing.set(true)" class="min-h-11 shrink-0 font-bold text-azul-texto">{{ contractions.first() ? 'Es el primer parto' : 'No es el primer parto' }} · Cambiar</button>
      }
      @if (contractions.list().length) {
        <button type="button" (click)="reset()" class="min-h-11 shrink-0 font-bold text-red-700">{{ resetting() ? '¿Seguro? Borrarlas todas' : 'Empezar de cero' }}</button>
      }

      <button opciones type="button" (click)="toggle()" class="principal min-h-[104px] shrink-0 gap-3.5 rounded-[32px] text-[21px]">
        <app-icon name="parto" [size]="34" [weight]="1.8" />
        <span class="text-left">{{ contractions.running() ? 'Ya ha parado' : 'Empieza una' }}
          @if (contractions.running(); as c) { <span class="block font-titulo text-[30px] font-extrabold leading-none tabular-nums">{{ clock(now() - c.start) }}</span> }
          @else if (contractions.list().length) { <span class="block text-[15px] font-semibold">{{ since() }}</span> }</span>
      </button>
    </app-sheet>
  `,
})
export class LabourPage {
  private readonly babies = inject(BabyStore);
  protected readonly contractions = inject(Contractions);
  protected readonly now = signal(Date.now());
  protected readonly resetting = signal(false);
  /** La que se ha pedido borrar y falta confirmar. */
  protected readonly removing = signal<number | null>(null);
  protected readonly changing = signal(false);
  protected readonly all = signal(false);
  protected readonly shown = SHOWN;
  protected readonly zones = ['Más de 10', 'De 5 a 10', '5 o menos'];
  protected readonly answers: Choice<boolean>[] = [{ value: false, label: 'No' }, { value: true, label: 'Sí' }];
  private tapped = 0;

  private readonly weeks = computed(() => {
    const due = this.babies.baby()?.dueDate;
    if (!due || this.babies.baby()!.born) return null;
    return Math.floor((PREGNANCY_DAYS - daysBetween(todayIso(new Date(this.now())), due)) / 7);
  });
  protected readonly result = computed(() => assess(this.contractions.list(), this.now(), { first: this.contractions.first(), weeks: this.weeks() }));
  protected readonly alarm = computed(() => ['labour', 'urgent'].includes(this.result().level));

  private readonly averages = computed(() => averages(this.contractions.list()));
  protected readonly stats = computed(() => {
    const { every, lasts } = this.averages();
    const time = lasting(this.contractions.list());
    return [
      { label: 'vienen cada', value: every ? minutesText(every) : '–' },
      { label: 'duran', value: lasts ? lengthText(lasts) : '–' },
      { label: 'llevan así', value: time ? durationText(Math.round(time / 60_000)) : '–' },
    ];
  });
  protected readonly current = computed(() => (this.averages().every ? zone(this.averages().every!) : -1));

  protected readonly days = computed(() => {
    const list = this.contractions.list();
    const rows = list.map((c, i) => ({
      start: c.start, time: timeText(new Date(c.start).toISOString()), length: c.end ? lengthText(c.end - c.start) : 'Ahora mismo',
      gap: i && c.start - list[i - 1].start < 2 * 3_600_000 ? minutesText(c.start - list[i - 1].start) : '',
    })).reverse();
    return byDay(this.all() ? rows : rows.slice(0, SHOWN), (row) => new Date(row.start).toISOString());
  });

  protected readonly since = computed(() => `La última, hace ${minutesText(this.now() - this.contractions.list().at(-1)!.start)}`);

  constructor() {
    void this.babies.load().catch(() => null);
    const tick = () => this.now.set(Date.now());
    const timer = setInterval(tick, 1000);
    // Al volver a la app, el reloj sigue donde toca: cuenta desde la hora guardada
    document.addEventListener('visibilitychange', tick);
    inject(DestroyRef).onDestroy(() => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', tick);
    });
  }

  /** "1:05" */
  protected clock(ms: number): string {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
  }

  protected toggle(): void {
    const now = Date.now();
    if (now - this.tapped < GUARD_MS) return;
    this.tapped = now;
    this.resetting.set(false);
    this.removing.set(null);
    if (this.contractions.running()) this.contractions.stop(now);
    else this.contractions.start(now);
    this.now.set(now);
  }

  protected remove(start: number): void {
    if (this.removing() === start) this.contractions.remove(start);
    this.removing.update((removing) => (removing === start ? null : start));
  }

  protected answer(first: boolean): void {
    this.contractions.setFirst(first);
    this.changing.set(false);
  }

  protected reset(): void {
    if (this.resetting()) this.contractions.clear();
    this.resetting.update((resetting) => !resetting);
  }
}

/** "45 s" o "1 min 5 s" */
function lengthText(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  return seconds % 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds / 60} min`;
}
