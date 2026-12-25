import { Component, computed, inject, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BabyStore } from '../core/baby.store';
import { Hand } from '../core/hand';
import { Submission } from '../core/submission';
import { Icon, IconName } from './icon';

export type SectionName = 'mas' | 'citas' | 'peso' | 'inventario' | 'inicio' | 'panales' | 'sueno' | 'tomas' | 'parto';

/** Los separadores, de arriba abajo: lo que más se usa queda junto al pulgar. */
export const SECTIONS: { name: SectionName; label: string; icon: IconName; color: string }[] = [
  { name: 'mas', label: 'Más', icon: 'menu', color: 'bg-[#f0ebf7]' },
  { name: 'citas', label: 'Citas', icon: 'citas', color: 'bg-[#d9e9f4]' },
  { name: 'peso', label: 'Peso', icon: 'peso', color: 'bg-[#f4e1e6]' },
  { name: 'inventario', label: 'Inventario', icon: 'inventario', color: 'bg-[#e3efe6]' },
  { name: 'inicio', label: 'Inicio', icon: 'inicio', color: 'bg-crema' },
  { name: 'panales', label: 'Pañales', icon: 'panales', color: 'bg-[#fbeed8]' },
  { name: 'sueno', label: 'Sueño', icon: 'sueno', color: 'bg-[#cfe2ee]' },
  { name: 'tomas', label: 'Tomas', icon: 'tomas', color: 'bg-[#f9dde1]' },
  // Solo hasta que nace: después, las tomas vuelven a ser lo primero que encuentra el pulgar
  { name: 'parto', label: 'Parto', icon: 'parto', color: 'bg-[#fae5d3]' },
];

/**
 * Una hoja de la cartilla: el título, el centro para leer, las opciones abajo y los separadores
 * de todas las secciones en el borde de la mano que se ha elegido.
 */
@Component({
  selector: 'app-sheet',
  imports: [RouterLink, Icon],
  template: `
    <div class="mx-auto flex h-dvh max-w-[480px] overflow-hidden bg-white" [class.flex-row-reverse]="hand.left()">
      <div class="flex min-w-0 flex-1 flex-col px-3.5" [class]="color() + (hand.left() ? ' rounded-l-[28px]' : ' rounded-r-[28px]')">
        <header class="shrink-0 px-0.5 pt-4">
          <h1 class="break-words font-titulo text-[26px] font-extrabold leading-tight text-[#8a4a58]">{{ heading() }}</h1>
          @if (sub()) { <p class="gris text-[15px]">{{ sub() }}</p> }
        </header>
        <main class="flex min-h-[90px] flex-1 flex-col gap-2 overflow-y-auto pb-2.5 pt-2">
          @if (ready()) {
            <ng-content />
          } @else if (submission()?.error()) {
            <button type="button" (click)="retry.emit()" class="secundario mt-4">Reintentar</button>
          } @else {
            <p role="status" class="gris mt-6 text-center">Cargando…</p>
          }
        </main>
        @if (submission()?.error(); as error) { <p role="alert" class="mb-1.5 shrink-0 px-1 font-semibold text-red-700">{{ error }}</p> }
        @if (notice()) { <p role="status" class="mb-1.5 shrink-0 px-1 font-semibold text-azul-texto">{{ notice() }}</p> }
        @if (submission()?.slow()) { <p role="status" class="mb-1.5 shrink-0 px-1 text-azul-texto">El servidor se está despertando, puede tardar un minuto.</p> }
        @if (ready()) {
          <section aria-label="Opciones" class="flex min-h-0 shrink flex-col gap-2 overflow-y-auto pb-3.5">
            <ng-content select="[opciones]" />
          </section>
        }
      </div>
      <nav aria-label="Secciones" class="flex w-[76px] shrink-0 flex-col justify-end gap-1 pb-3.5" [class.items-end]="hand.left()">
        @for (section of sections(); track section.name) {
          <a [routerLink]="'/' + section.name" [attr.aria-current]="section.name === active() ? 'page' : null"
            class="flex h-[55px] touch-manipulation flex-col items-center justify-center font-bold leading-tight"
            [class]="tab(section.name, section.color)">
            <app-icon [name]="section.icon" [weight]="section.name === active() ? 2 : 1.7" />{{ section.label }}
          </a>
        }
      </nav>
    </div>
  `,
  host: { class: 'block' },
})
export class Sheet {
  protected readonly hand = inject(Hand);
  private readonly babies = inject(BabyStore);
  protected readonly sections = computed(() => {
    const baby = this.babies.baby();
    return SECTIONS.filter((s) => s.name !== 'parto' || this.active() === 'parto' || (baby && !baby.born));
  });
  readonly active = input.required<SectionName>();
  readonly heading = input.required<string>();
  readonly sub = input('');
  readonly submission = input<Submission>();
  readonly notice = input('');
  readonly ready = input(true);
  readonly retry = output();

  protected readonly color = computed(() => SECTIONS.find((s) => s.name === this.active())!.color);

  constructor() {
    // Al entrar directamente en una sección todavía no se sabe si ha nacido
    if (!this.babies.loaded()) void this.babies.load().catch(() => null);
  }

  protected tab(name: SectionName, color: string): string {
    const left = this.hand.left();
    return [
      color, left ? 'rounded-l-[18px]' : 'rounded-r-[18px]',
      name === this.active() ? 'w-[76px] text-[#8a4a58]' : 'w-[68px]',
      name === 'inventario' ? 'text-xs' : 'text-[13px]',
      // El color del inicio es casi blanco: sin borde no se vería
      name === 'inicio' ? `border-2 border-[#f4d3d6] ${left ? 'border-r-0' : 'border-l-0'}` : '',
    ].join(' ');
  }
}
