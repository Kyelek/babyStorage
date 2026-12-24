import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Hand, Side } from '../core/hand';
import { Welcome } from '../ui/welcome';

/** Con qué mano se usa el móvil. Se pregunta la primera vez que se entra y se cambia en "Más". */
@Component({
  selector: 'app-hand',
  imports: [Welcome],
  template: `
    <app-welcome>
      <h2 class="font-titulo text-[28px] font-extrabold leading-tight text-[#8a4a58]">¿Con qué mano usas el móvil?</h2>
      <p class="gris">Los separadores y los botones saldrán de ese lado. Lo puedes cambiar en «Más».</p>
      <div botones class="grid grid-cols-2 gap-2">
        <button type="button" (click)="choose('izquierda')" class="opcion min-h-[96px]">Izquierda</button>
        <button type="button" (click)="choose('derecha')" class="opcion min-h-[96px]">Derecha</button>
      </div>
    </app-welcome>
  `,
})
export class HandPage {
  private readonly hand = inject(Hand);
  private readonly router = inject(Router);

  protected choose(side: Side): Promise<boolean> {
    this.hand.choose(side);
    return this.router.navigateByUrl('/inicio', { replaceUrl: true });
  }
}
