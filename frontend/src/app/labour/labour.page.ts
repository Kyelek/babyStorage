import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { BabyStore } from '../core/baby.store';
import { assess, averages, Contraction, Contractions, minutesText, Strength } from '../core/contractions';
import { daysBetween, todayIso } from '../core/dates';
import { byDay, timeText } from '../core/diary';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';

/** Duración de un embarazo hasta la fecha prevista, en días. */
const PREGNANCY_DAYS = 280;
/** Lo que tarda el botón en admitir otro toque: uno doble no empieza y para a la vez. */
const GUARD_MS = 700;

const STRENGTHS: Choice<Strength>[] = [
  { value: 'MILD', label: 'Suave' }, { value: 'MEDIUM', label: 'Media' }, { value: 'STRONG', label: 'Fuerte' },
];

/** El contador de contracciones: un botón, cada cuánto vienen, cuánto duran y cuándo toca llamar. */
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
        <dl class="tarjeta grid shrink-0 grid-cols-2 text-center leading-snug">
          <div class="flex flex-col-reverse"><dt class="gris text-sm">vienen cada</dt><dd class="font-titulo text-[23px] font-extrabold text-[#8a4a58]">{{ every() }}</dd></div>
          <div class="flex flex-col-reverse"><dt class="gris text-sm">duran</dt><dd class="font-titulo text-[23px] font-extrabold text-[#8a4a58]">{{ lasts() }}</dd></div>
          <p class="gris col-span-2 mt-0.5 text-[13px]">De media, en la última hora</p>
        </dl>
      }
      <section class="shrink-0 rounded-[20px] bg-[#fbdfe2] px-3.5 py-3 text-[15px] leading-snug">
        <h2 class="font-bold">Llama ya, sin contar, si…</h2>
        <ul class="ml-4 list-disc">
          <li>Rompe la bolsa. Mira la hora y el color.</li>
          <li>Hay sangre.</li>
          <li>El bebé se mueve menos.</li>
          <li>Son menos de 37 semanas.</li>
          <li>Hay fiebre o un dolor de cabeza muy fuerte.</li>
        </ul>
        <p class="mt-1.5">Si hay ganas de empujar, <a href="tel:112" class="inline-block py-1 font-bold text-[#8a4a58] underline">llama al 112</a>.</p>
      </section>
      @for (group of days(); track group.day) {
        <section class="flex shrink-0 flex-col gap-1.5">
          <h2 class="subtitulo">{{ group.day }}</h2>
          @for (row of group.items; track row.start) {
            <button type="button" (click)="select(row.start)" [attr.aria-label]="'Cambiar la de las ' + row.time"
              [attr.aria-current]="selected() === row.start || null" class="fila" [class]="selected() === row.start ? 'outline outline-2 -outline-offset-2 outline-[#8a4a58]' : ''">
              <b class="w-[46px] shrink-0 tabular-nums">{{ row.time }}</b>
              <span class="min-w-0 flex-1"><span class="block font-semibold">{{ row.length }}{{ row.strength ? ' · ' + row.strength : '' }}</span>
                @if (row.gap) { <span class="gris block text-[13px]">{{ row.gap }} después de la anterior</span> }</span>
            </button>
          }
        </section>
      }
      <section class="tarjeta shrink-0">
        <h2 class="mb-1.5 font-bold">¿Es el primer parto?</h2>
        <app-choice label="Primer parto" [options]="answers" [value]="contractions.first()" (pick)="contractions.setFirst($event)" />
        <p class="gris mt-1.5 text-[13px] leading-snug">Si no lo es suele ir más rápido, y se avisa antes: cada 10 min en vez de cada 5.</p>
      </section>
      <p class="gris mx-0.5 text-[13px] leading-snug">Es una ayuda con las pautas generales de la Junta de Andalucía y otros servicios de salud. No es un diagnóstico: lo que diga tu matrona va primero. Se guarda solo en este dispositivo.</p>
      @if (contractions.list().length) {
        <button type="button" (click)="reset()" class="min-h-12 shrink-0 font-bold text-red-700">{{ resetting() ? '¿Seguro? Borrarlas todas' : 'Empezar de cero' }}</button>
      }

      <div opciones class="contents">
        @if (editing(); as c) {
          <p class="mx-0.5 font-bold">{{ selected() ? 'La de las ' + time(c.start) : '¿Cómo ha sido?' }}</p>
          <app-choice label="Cómo ha sido" [options]="strengths" [columns]="3" [value]="c.strength" (pick)="contractions.change(c.start, { strength: $event })" />
        }
        @if (selected(); as start) {
          <div class="grid grid-cols-2 gap-2">
            <button type="button" (click)="remove(start)" class="secundario text-red-700">Borrar</button>
            <button type="button" (click)="selected.set(null)" class="secundario">Listo</button>
          </div>
        }
        <button type="button" (click)="toggle()" class="principal min-h-[104px] gap-3.5 rounded-[32px] text-[21px]">
          <app-icon name="parto" [size]="34" [weight]="1.8" />
          <span class="text-left">{{ contractions.running() ? 'Ya ha parado' : 'Empieza una' }}
            @if (contractions.running(); as c) { <span class="block font-titulo text-[30px] font-extrabold leading-none tabular-nums">{{ clock(now() - c.start) }}</span> }
            @else if (contractions.list().length) { <span class="block text-[15px] font-semibold">{{ since() }}</span> }</span>
        </button>
      </div>
    </app-sheet>
  `,
})
export class LabourPage {
  private readonly babies = inject(BabyStore);
  protected readonly contractions = inject(Contractions);
  protected readonly now = signal(Date.now());
  protected readonly selected = signal<number | null>(null);
  protected readonly resetting = signal(false);
  protected readonly strengths = STRENGTHS;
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
  protected readonly every = computed(() => (this.averages().every ? minutesText(this.averages().every!) : '–'));
  protected readonly lasts = computed(() => (this.averages().lasts ? lengthText(this.averages().lasts!) : '–'));

  /** La que se ha tocado o, sin tocar ninguna, la que acaba de parar. */
  protected readonly editing = computed(() => {
    const list = this.contractions.list();
    const selected = this.selected();
    if (selected) return list.find((c) => c.start === selected);
    const last = list.at(-1);
    return last?.end && !last.strength ? last : undefined;
  });

  protected readonly days = computed(() => {
    const list = this.contractions.list();
    const rows = list.map((c, i) => ({
      start: c.start, time: timeText(new Date(c.start).toISOString()), length: this.length(c),
      strength: STRENGTHS.find((s) => s.value === c.strength)?.label.toLowerCase(),
      gap: i && c.start - list[i - 1].start < 2 * 3_600_000 ? minutesText(c.start - list[i - 1].start) : '',
    }));
    return byDay(rows.reverse(), (row) => new Date(row.start).toISOString());
  });

  protected readonly since = computed(() => `La última, hace ${minutesText(this.now() - this.contractions.list().at(-1)!.start)}`);

  protected readonly time = (ms: number) => timeText(new Date(ms).toISOString());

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

  private length(c: Contraction): string {
    return c.end ? lengthText(c.end - c.start) : 'Ahora mismo';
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
    this.selected.set(null);
    this.resetting.set(false);
    if (this.contractions.running()) this.contractions.stop(now);
    else this.contractions.start(now);
    this.now.set(now);
  }

  protected select(start: number): void {
    this.selected.set(this.selected() === start ? null : start);
  }

  protected remove(start: number): void {
    this.contractions.remove(start);
    this.selected.set(null);
  }

  protected reset(): void {
    if (this.resetting()) {
      this.contractions.clear();
      this.selected.set(null);
    }
    this.resetting.update((resetting) => !resetting);
  }
}

/** "45 s" o "1 min 5 s" */
function lengthText(ms: number): string {
  const seconds = Math.max(1, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds} s`;
  return seconds % 60 ? `${Math.floor(seconds / 60)} min ${seconds % 60} s` : `${seconds / 60} min`;
}
