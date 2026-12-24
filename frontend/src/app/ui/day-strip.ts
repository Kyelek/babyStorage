import { Component, computed, input } from '@angular/core';
import { LogRecord } from '../core/diary';

const DAY = 24 * 60;

/** Las 24 horas de hoy de un vistazo: el sueño en barras, las tomas y los pañales en puntos. */
@Component({
  selector: 'app-day-strip',
  template: `
    <div role="img" aria-label="El día de hoy por horas" class="relative h-[34px] overflow-hidden rounded-xl bg-[#f3f0f5]">
      @for (bar of bars(); track bar.id) { <span class="absolute top-0 h-full bg-azul-fuerte" [style.left.%]="bar.left" [style.width.%]="bar.width"></span> }
      @for (dot of dots(); track dot.id) {
        <span class="absolute -ml-[7px] h-3.5 w-3.5 rounded-full border-2 border-white" [class]="dot.feeding ? 'top-0.5 bg-rosa-fuerte' : 'top-[18px] bg-[#c98f3c]'" [style.left.%]="dot.left"></span>
      }
      <span class="absolute top-0 h-full w-0.5 bg-[#8a4a58]" [style.left.%]="percent(now())"></span>
    </div>
    <div aria-hidden="true" class="gris flex justify-between text-xs"><span>0 h</span><span>6 h</span><span>12 h</span><span>18 h</span><span>24 h</span></div>
    @if (legend()) {
      <div class="mt-0.5 flex gap-3 text-[13px]">
        <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-rosa-fuerte"></span>Tomas</span>
        <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-azul-fuerte"></span>Sueño</span>
        <span class="flex items-center gap-1"><span class="h-2.5 w-2.5 rounded-full bg-[#c98f3c]"></span>Pañales</span>
      </div>
    }
  `,
  host: { class: 'block' },
})
export class DayStrip {
  readonly records = input.required<LogRecord[]>();
  readonly now = input.required<Date>();
  readonly legend = input(false);

  private readonly midnight = computed(() => new Date(this.now()).setHours(0, 0, 0, 0));
  protected readonly dots = computed(() =>
    this.records()
      .filter((r) => (r.kind === 'FEEDING' || r.kind === 'DIAPER') && Date.parse(r.startedAt) >= this.midnight())
      .map((r) => ({ id: r.id, feeding: r.kind === 'FEEDING', left: this.percent(r.startedAt) })));
  protected readonly bars = computed(() =>
    this.records()
      .filter((r) => r.kind === 'SLEEP' && (!r.endedAt || Date.parse(r.endedAt) > this.midnight()))
      .map((r) => {
        const left = this.percent(r.startedAt);
        return { id: r.id, left, width: Math.max(0.8, this.percent(r.endedAt ?? this.now()) - left) };
      }));

  /** A qué altura del día cae un momento. Lo de antes de hoy, al principio. */
  protected percent(moment: string | Date): number {
    const minutes = (new Date(moment).getTime() - this.midnight()) / 60_000;
    return (Math.min(DAY, Math.max(0, minutes)) * 100) / DAY;
  }
}
