import { Component, computed, inject, Injectable, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BabyStore } from '../core/baby.store';
import { Hand } from '../core/hand';
import { Icon, IconName } from './icon';

export type SectionName = 'mas' | 'citas' | 'peso' | 'inventario' | 'inicio' | 'panales' | 'sueno' | 'tomas' | 'parto';

export const SECTIONS: { name: SectionName; label: string; icon: IconName; color: string }[] = [
  // El arco de dentro, el que menos cuesta alcanzar, de arriba abajo
  { name: 'inicio', label: 'Inicio', icon: 'inicio', color: 'bg-crema' },
  { name: 'panales', label: 'Pañales', icon: 'panales', color: 'bg-[#fbeed8]' },
  { name: 'tomas', label: 'Tomas', icon: 'tomas', color: 'bg-[#f9dde1]' },
  { name: 'sueno', label: 'Sueño', icon: 'sueno', color: 'bg-[#cfe2ee]' },
  // El de fuera
  { name: 'mas', label: 'Más', icon: 'mas', color: 'bg-[#f0ebf7]' },
  { name: 'citas', label: 'Citas', icon: 'citas', color: 'bg-[#d9e9f4]' },
  { name: 'inventario', label: 'Inventario', icon: 'inventario', color: 'bg-[#e3efe6]' },
  { name: 'peso', label: 'Peso', icon: 'peso', color: 'bg-[#f4e1e6]' },
  // Solo hasta que nace
  { name: 'parto', label: 'Parto', icon: 'parto', color: 'bg-[#fae5d3]' },
];
const INNER = 4;
/** Distancia de cada arco a la bola y hasta qué ángulo llega, para no salirse por el borde. */
const ARCS = [{ radius: 118, angle: 66 }, { radius: 212, angle: 77 }];

/** Dónde va cada círculo respecto a la bola: `x` hacia dentro de la pantalla, `y` hacia abajo. */
function place(index: number, total: number): { x: number; y: number } {
  const inner = index < INNER;
  const { radius, angle } = ARCS[inner ? 0 : 1];
  const [position, size] = inner ? [index, INNER] : [index - INNER, total - INNER];
  const radians = ((position / (size - 1)) * 2 - 1) * angle * (Math.PI / 180);
  return { x: Math.round(radius * Math.cos(radians)), y: Math.round(radius * Math.sin(radians)) };
}

/** En qué sección se está, y si el menú está abierto. Lo dice cada hoja al abrirse. */
@Injectable({ providedIn: 'root' })
export class MenuState {
  /** null en las pantallas sin menú. */
  readonly active = signal<SectionName | null>(null);
  readonly open = signal(false);
}

/**
 * El menú: un semicírculo en el borde de la mano, a media altura. Al tocarlo se abre un abanico con
 * las secciones en dos arcos, y al elegir una se recoge. Está fuera de las pantallas para que la
 * animación no se corte al cambiar de una a otra.
 */
@Component({
  selector: 'app-section-menu',
  imports: [RouterLink, Icon],
  template: `
    <div class="menu" [class.hidden]="!state.active()" [class.abierto]="state.open()" [class.zurdo]="hand.left()">
      <div class="menu-fondo" (click)="state.open.set(false)"></div>
      <div class="menu-disco"></div>
      <button type="button" class="menu-bola" [attr.aria-label]="state.open() ? 'Cerrar el menú' : 'Abrir el menú'" [attr.aria-expanded]="state.open()"
        aria-controls="secciones" (click)="toggle()">
        <app-icon [name]="state.open() ? 'cerrar' : 'menu'" [weight]="2.2" />
      </button>
      <nav id="secciones" aria-label="Secciones" [attr.inert]="state.open() ? null : ''">
        @for (section of sections(); track section.name) {
          <a [routerLink]="'/' + section.name" (click)="state.open.set(false)" [attr.aria-current]="section.name === state.active() ? 'page' : null"
            class="menu-seccion" [class]="section.color" [class.border-2]="section.name === 'inicio'" [style.--x]="section.x" [style.--y]="section.y" [style.--n]="$index">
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
      .map((s, i, all) => ({ ...s, ...place(i, all.length) }));
  });

  protected toggle(): void {
    // Con el teclado abierto no cabría el abanico
    (document.activeElement as HTMLElement | null)?.blur();
    this.state.open.update((open) => !open);
  }
}
