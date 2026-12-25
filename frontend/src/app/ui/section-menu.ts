import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BabyStore } from '../core/baby.store';
import { Hand } from '../core/hand';
import { Icon, IconName } from './icon';

export type SectionName = 'mas' | 'citas' | 'peso' | 'inventario' | 'inicio' | 'panales' | 'sueno' | 'tomas' | 'parto';

/** Las secciones, de arriba abajo. */
export const SECTIONS: { name: SectionName; label: string; icon: IconName; color: string }[] = [
  { name: 'mas', label: 'Más', icon: 'mas', color: 'bg-[#f0ebf7]' },
  { name: 'citas', label: 'Citas', icon: 'citas', color: 'bg-[#d9e9f4]' },
  { name: 'peso', label: 'Peso', icon: 'peso', color: 'bg-[#f4e1e6]' },
  { name: 'inventario', label: 'Inventario', icon: 'inventario', color: 'bg-[#e3efe6]' },
  { name: 'inicio', label: 'Inicio', icon: 'inicio', color: 'bg-crema' },
  { name: 'panales', label: 'Pañales', icon: 'panales', color: 'bg-[#fbeed8]' },
  { name: 'sueno', label: 'Sueño', icon: 'sueno', color: 'bg-[#cfe2ee]' },
  { name: 'tomas', label: 'Tomas', icon: 'tomas', color: 'bg-[#f9dde1]' },
  // Solo hasta que nace
  { name: 'parto', label: 'Parto', icon: 'parto', color: 'bg-[#fae5d3]' },
];
/** Las que se despliegan hacia arriba; el resto, hacia abajo. */
const ABOVE = 4;

/** En qué sección se está, y si el menú está abierto. Lo dice cada hoja al abrirse. */
@Injectable({ providedIn: 'root' })
export class MenuState {
  /** null en las pantallas sin menú. */
  readonly active = signal<SectionName | null>(null);
  readonly open = signal(false);
}

/**
 * El menú: un semicírculo en el borde de la mano, a media altura. Al tocarlo se despliegan las
 * secciones hacia arriba y hacia abajo, y al elegir una se recogen. Está fuera de las pantallas
 * para que la animación no se corte al cambiar de una a otra.
 */
@Component({
  selector: 'app-section-menu',
  imports: [RouterLink, Icon],
  template: `
    <div class="menu" [class.hidden]="!state.active()" [class.abierto]="state.open()" [class.zurdo]="hand.left()">
      <div class="menu-fondo" (click)="state.open.set(false)"></div>
      <button type="button" class="menu-bola" [attr.aria-label]="state.open() ? 'Cerrar el menú' : 'Abrir el menú'" [attr.aria-expanded]="state.open()"
        aria-controls="secciones" (click)="state.open.set(!state.open())">
        <app-icon [name]="state.open() ? 'cerrar' : 'menu'" [weight]="2.2" />
      </button>
      <nav id="secciones" aria-label="Secciones" [attr.inert]="state.open() ? null : ''">
        @for (section of sections(); track section.name) {
          <a [routerLink]="'/' + section.name" (click)="state.open.set(false)" [attr.aria-current]="section.name === state.active() ? 'page' : null"
            class="separador" [class]="section.color" [style.--d]="section.d" [style.--s]="section.d < 0 ? -1 : 1" [style.--n]="section.n">
            <app-icon [name]="section.icon" [weight]="section.name === state.active() ? 2.2 : 1.7" />{{ section.label }}
          </a>
        }
      </nav>
    </div>
  `,
  host: { '(document:keydown.escape)': 'state.open.set(false)' },
})
export class SectionMenu {
  protected readonly state = inject(MenuState);
  protected readonly hand = inject(Hand);
  private readonly babies = inject(BabyStore);

  protected readonly sections = computed(() => {
    const baby = this.babies.baby();
    return SECTIONS.filter((s) => s.name !== 'parto' || this.state.active() === 'parto' || (baby && !baby.born))
      // `d`: el puesto desde la bola, negativo hacia arriba. `n`: el turno para salir
      .map((s, i) => ({ ...s, d: i < ABOVE ? i - ABOVE : i - ABOVE + 1, n: i < ABOVE ? ABOVE - 1 - i : i - ABOVE }));
  });
}
