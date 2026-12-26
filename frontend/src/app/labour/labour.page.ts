import { Component, computed, DestroyRef, effect, inject, signal } from '@angular/core';
import { BabyStore } from '../core/baby.store';
import { assess, HOUR, lengthText, LONG, minutesText, signs } from '../core/contractions';
import { Contractions } from '../core/contractions.store';
import { daysBetween, todayIso } from '../core/dates';
import { byDay, durationText, timeText } from '../core/diary';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';

/** Duración de un embarazo hasta la fecha prevista, en días. */
const PREGNANCY_DAYS = 280;
/** Lo que tarda el botón en admitir otro toque: uno doble no empieza y para a la vez. */
const GUARD_MS = 700;
/** Si la acaba de parar la otra persona, el toque que iba a pararla aquí no empieza otra. */
const OTHER_GUARD_MS = 2000;
/** La altura del dibujo es una contracción de este tiempo. */
const TALLEST = 90_000;
/** Las que se ven sin tocar "Ver todas". */
const SHOWN = 4;

/** El contador de contracciones: un botón, el ritmo, la duración y si eso indica que es el parto. */
@Component({
  selector: 'app-labour',
  imports: [Sheet, Icon, ChoiceGroup],
  template: `
    <app-sheet active="parto" heading="Contracciones">
      <section [attr.role]="alert() ? 'alert' : 'status'" class="marco shrink-0" [class]="alert() ? '!bg-[#fbdfe2]' : ''">
        <p class="font-titulo text-[25px] font-extrabold leading-tight text-[#8a4a58]">{{ result().title }}</p>
        <p class="mt-1 text-[15px] leading-snug">{{ result().text }}</p>
      </section>
      @if (contractions.list().length) {
        <section class="tarjeta shrink-0">
          <dl class="grid grid-cols-3 gap-1 text-center leading-snug">
            @for (item of stats(); track item.label) {
              <div class="flex flex-col">
                <dt class="gris text-sm">{{ item.label }}</dt>
                <dd class="font-titulo text-[21px] font-extrabold text-[#8a4a58]">{{ item.value }}</dd>
                <dd class="mt-1 rounded-full px-1 py-1.5 text-[13px] font-bold leading-tight" [class]="item.met ? 'bg-[#8a4a58] text-white' : 'bg-[#f6eee8] text-[#5f5866]'">
                  @if (item.met) { <span aria-hidden="true">✓ </span><span class="sr-only">Se cumple: </span> } @else { <span class="sr-only">Falta: </span> }{{ item.goal }}</dd>
              </div>
            }
          </dl>
          <p class="gris mt-1.5 text-center text-[13px] leading-snug">Las tres a la vez indican parto</p>
          <div role="img" [attr.aria-label]="'La última hora: ' + bars().length + (bars().length === 1 ? ' contracción' : ' contracciones')" class="relative mt-2 h-[58px] border-b-2 border-[#e6d9d0]">
            <span class="absolute inset-x-0 border-t border-dashed border-[#cdbfb6]" [style.bottom.%]="minute"></span>
            @for (bar of bars(); track bar.start) {
              <span class="absolute bottom-0 w-[7px] rounded-t-[4px]" [class]="bar.long ? 'bg-[#8a4a58]' : 'bg-[#dfa3ad]'" [style.left]="'calc(' + bar.left + ' * (100% - 7px))'" [style.height.%]="bar.height"></span>
            }
          </div>
          <p class="gris mt-1 flex justify-between text-[13px] leading-snug" aria-hidden="true"><span>hace 1 hora</span><span>- - 1 min</span><span>ahora</span></p>
        </section>
      }
      @if (contractions.first() === null || changing()) {
        <section class="tarjeta shrink-0">
          <h2 class="mb-1.5 font-bold">¿Es el primer parto?</h2>
          <app-choice label="Primer parto" [options]="answers" [value]="contractions.first()" (pick)="answer($event)" />
        </section>
      }
      @if (contractions.waiting()) {
        <p role="status" class="gris mx-0.5 shrink-0 text-[13px] leading-snug">Sin conexión: están guardadas aquí y se compartirán en cuanto vuelva.</p>
      }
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
      <p class="gris mx-0.5 text-[13px] leading-snug">Aparte del ritmo, llama al hospital si rompes la bolsa, sangras, notas que el bebé se mueve menos, tienes fiebre, un dolor de cabeza muy fuerte o ganas de empujar.</p>
      <p class="gris mx-0.5 text-[13px] leading-snug">Es la pauta general{{ contractions.first() ? ' en un primer parto' : ' si no es el primer parto' }}, no un diagnóstico: lo que diga tu matrona va primero. Quien comparte el bebé contigo ve y apunta aquí las mismas.</p>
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
  protected readonly minute = (60_000 / TALLEST) * 100;
  protected readonly answers: Choice<boolean>[] = [{ value: false, label: 'No' }, { value: true, label: 'Sí' }];
  /** Hasta cuándo no cuenta otro toque. */
  private guard = 0;

  private readonly weeks = computed(() => {
    const due = this.babies.baby()?.dueDate;
    if (!due || this.babies.baby()!.born) return null;
    return Math.floor((PREGNANCY_DAYS - daysBetween(todayIso(new Date(this.now())), due)) / 7);
  });
  protected readonly result = computed(() => assess(this.contractions.list(), this.now(), { first: this.contractions.first(), weeks: this.weeks() }));
  protected readonly alert = computed(() => ['labour', 'call'].includes(this.result().level));

  protected readonly stats = computed(() => {
    const { limit, every, lasts, time, met } = signs(this.contractions.list(), this.contractions.first());
    const stopped = this.result().level === 'stopped';
    return [
      { label: 'vienen cada', value: every ? minutesText(every) : '–', goal: `máx. ${minutesText(limit)}` },
      { label: 'duran', value: lasts ? lengthText(lasts) : '–', goal: `mín. ${LONG / 1000} s` },
      { label: 'llevan así', value: time ? durationText(Math.round(time / 60_000)) : '–', goal: 'mín. 1 h' },
    ].map((item, i) => ({ ...item, met: met[i] && !stopped }));
  });
  /** Las de la última hora: separadas como vinieron, y más altas cuanto más duraron. */
  protected readonly bars = computed(() => {
    const now = this.now();
    return this.contractions.list().filter((c) => c.start > now - HOUR).map((c) => {
      const length = (c.end ?? now) - c.start;
      return {
        start: c.start, long: length >= LONG, left: Math.min(1, 1 - (now - c.start) / HOUR),
        height: Math.max(8, Math.min(100, (length / TALLEST) * 100)),
      };
    });
  });

  protected readonly days = computed(() => {
    const list = this.contractions.list();
    const rows = list.map((c, i) => ({
      start: c.start, time: timeText(new Date(c.start).toISOString()), length: c.end ? lengthText(c.end - c.start) : i === list.length - 1 ? 'Ahora mismo' : 'No se apuntó cuándo paró',
      gap: i && c.start - list[i - 1].start < 2 * 3_600_000 ? minutesText(c.start - list[i - 1].start) : '',
    })).reverse();
    return byDay(this.all() ? rows : rows.slice(0, SHOWN), (row) => new Date(row.start).toISOString());
  });

  protected readonly since = computed(() => `La última, hace ${minutesText(this.now() - this.contractions.list().at(-1)!.start)}`);

  constructor() {
    void this.babies.load().catch(() => null);
    void this.contractions.sync();
    const running = computed(() => this.contractions.running()?.start);
    let opened = false;
    effect(() => {
      running();
      // Si ha sido un toque de aquí, la espera corta ya está puesta
      if (opened && Date.now() > this.guard) this.guard = Date.now() + OTHER_GUARD_MS;
      opened = true;
    });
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
    if (now < this.guard) return;
    this.guard = now + GUARD_MS;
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
