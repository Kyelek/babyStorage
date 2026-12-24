import { Component, computed, input } from '@angular/core';
import { LogRecord } from '../core/diary';

const WIDTH = 258;
const TOP = 34;
const BOTTOM = 112;
const SHOWN = 5;

/** Los últimos pesos, del más antiguo al más nuevo. */
@Component({
  selector: 'app-weight-chart',
  template: `
    <svg viewBox="0 0 258 182" role="img" aria-label="Los últimos pesos" class="tarjeta block w-full px-1">
      <path d="M10 150H248" stroke="#f4d3d6" stroke-width="2" />
      <path [attr.d]="line()" fill="none" stroke="#8a4a58" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" />
      @for (point of points(); track point.id) {
        <circle [attr.cx]="point.x" [attr.cy]="point.y" r="7" fill="#fff" stroke="#8a4a58" stroke-width="4" />
        <text [attr.x]="point.x" [attr.y]="point.y + 27" text-anchor="middle" font-size="14" font-weight="700" fill="#2f2a33">{{ point.kilos }}</text>
        <text [attr.x]="point.x" y="171" text-anchor="middle" font-size="12" fill="#5f5866">{{ point.day }}</text>
      }
    </svg>
  `,
  host: { class: 'block' },
})
export class WeightChart {
  /** Los más nuevos primero, como llegan de la API. */
  readonly records = input.required<LogRecord[]>();

  protected readonly points = computed(() => {
    const list = this.records().slice(0, SHOWN).reverse();
    const grams = list.map((r) => r.amount!);
    const [min, max] = [Math.min(...grams), Math.max(...grams)];
    return list.map((r, i) => ({
      id: r.id,
      x: Math.round(26 + (i * (WIDTH - 52)) / (list.length - 1)),
      y: Math.round(BOTTOM - ((r.amount! - min) * (BOTTOM - TOP)) / (max - min || 1)),
      kilos: (r.amount! / 1000).toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2 }),
      day: new Date(r.startedAt).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }),
    }));
  });
  protected readonly line = computed(() => `M${this.points().map((p) => `${p.x} ${p.y}`).join('L')}`);
}
