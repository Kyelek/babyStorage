import { Component, input } from '@angular/core';

/** Los dibujos, a trazos de 24 × 24. */
const PATHS = {
  tomas: 'M10 2h4M10.5 2v3M13.5 2v3M9 7.5A2.5 2.5 0 0 1 11.5 5h1A2.5 2.5 0 0 1 15 7.5V20a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2zM9 12h3M9 15.5h3',
  sueno: 'M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5zM15 3h4l-4 4h4',
  panales: 'M3 7h18v3a9 9 0 0 1-18 0zM8 12.5a4 4 0 0 0 8 0',
  inventario: 'M4 4h16a1 1 0 0 1 1 1v3a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4',
  peso: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM8.5 10a4 4 0 0 1 7 0M12 10l1.5-2',
  citas: 'M5 7h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2zM9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M12 10.5v6M9 13.5h6',
  inicio: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z',
  parto: 'M20 13a8 8 0 1 1-16 0 8 8 0 0 1 16 0zM12 8.5V13l3 2M9.5 2h5M12 2v3',
  casa: 'M4 11l8-7 8 7v8a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  cerrar: 'M6 6l12 12M18 6L6 18',
  mas: 'M6.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM13.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM20.5 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z',
  ok: 'M5 12.5l4.5 4.5L19 7.5',
  repetir: 'M4 12a8 8 0 1 0 2.5-5.8L4 8.5M4 4v4.5h4.5',
  carro: 'M3 4h2.5l2 11h10l2-8H6.5M10.5 19a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM18 19a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z',
  regalo: 'M4 11h16v9H4zM3 7h18v4H3zM12 7v13M12 7c-5 0-5-4-2.5-4S12 7 12 7s0-4 2.5-4S17 7 12 7',
  ropa: 'M8 4l-5 3 2 4 2-1v10h10V10l2 1 2-4-5-3a4 4 0 0 1-8 0z',
  juguete: 'M12 3l2.7 5.6 6.1.8-4.5 4.2 1.2 6.1L12 16.7l-5.5 3 1.2-6.1L3.2 9.4l6.1-.8z',
  lista: 'M10 6h10M10 12h10M10 18h10M4 6l1 1 2-2M4 12l1 1 2-2M4 18l1 1 2-2',
  lupa: 'M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0zM16 16l4 4',
  texto: 'M6 3h9l4 4v14H6zM9 11h7M9 15h7',
  salir: 'M10 4H5v16h5M14 8l4 4-4 4M18 12H9',
  persona: 'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21a8 8 0 0 1 16 0',
  compartir: 'M20.5 5a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.5 12a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM20.5 19a2.5 2.5 0 1 1-5 0 2.5 2.5 0 0 1 5 0zM8.2 10.8l7.6-4.6M8.2 13.2l7.6 4.6',
  borrar: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5',
} as const;

export type IconName = keyof typeof PATHS;

@Component({
  selector: 'app-icon',
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" stroke="currentColor" [attr.stroke-width]="weight()"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path [attr.d]="path()" /></svg>
  `,
  host: { class: 'block shrink-0' },
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(24);
  readonly weight = input(1.7);
  protected path() {
    return PATHS[this.name()];
  }
}
