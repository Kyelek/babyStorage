import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BabyStore } from '../core/baby.store';
import { Exit } from '../core/exit';
import { Hand, Side } from '../core/hand';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';

export const SIDES: Choice<Side>[] = [{ value: 'derecha', label: 'Derecha' }, { value: 'izquierda', label: 'Izquierda' }];

/** La cuenta, compartir y la mano. Lo que menos se usa, arriba. */
@Component({
  selector: 'app-more',
  imports: [RouterLink, Sheet, Icon, ChoiceGroup],
  template: `
    <app-sheet active="mas" heading="Más" [submission]="submission">
      <section class="marco flex items-center gap-3">
        <img src="bebe.png" alt="" width="104" height="75" class="h-auto w-[104px] shrink-0">
        <p class="min-w-0"><span class="block break-words font-titulo text-2xl font-extrabold leading-tight text-[#8a4a58]">{{ session.account()?.username }}</span><span class="gris text-[15px]">Tu cuenta</span></p>
      </section>
      <div class="flex-1"></div>
      <a routerLink="/borrar-cuenta" class="fila min-h-[58px] gap-3 text-red-700"><app-icon name="borrar" /><b>Borrar mi cuenta</b></a>
      <a routerLink="/privacidad" class="fila min-h-[58px] gap-3"><app-icon name="texto" /><b>Privacidad</b></a>
      <a routerLink="/terminos" class="fila min-h-[58px] gap-3"><app-icon name="texto" /><b>Términos de uso</b></a>
      <div opciones class="contents">
        <button type="button" (click)="submission.run(leave)" [disabled]="submission.busy()" class="fila min-h-[58px] gap-3"><app-icon name="salir" /><b>Salir</b></button>
        <a routerLink="/bebe" class="fila min-h-[58px] gap-3"><app-icon name="persona" /><span class="min-w-0 break-words"><b class="block">Datos del bebé</b><span class="gris text-sm">{{ baby() }}</span></span></a>
        <a routerLink="/familia" class="fila min-h-[58px] gap-3"><app-icon name="compartir" /><span><b class="block">Compartir</b><span class="gris text-sm">Con otra persona</span></span></a>
        <section class="tarjeta">
          <h2 class="mb-1.5 font-bold">¿Con qué mano usas el móvil?</h2>
          <app-choice label="Mano" [options]="sides" [value]="side()" (pick)="hand.choose($event)" />
        </section>
      </div>
    </app-sheet>
  `,
})
export class MorePage {
  protected readonly session = inject(SessionStore);
  protected readonly hand = inject(Hand);
  private readonly exit = inject(Exit);
  private readonly babies = inject(BabyStore);
  protected readonly submission = new Submission();
  protected readonly sides = SIDES;
  protected readonly side = computed<Side>(() => (this.hand.left() ? 'izquierda' : 'derecha'));
  protected readonly baby = computed(() => this.babies.baby()?.name || 'Nombre, fecha y sexo');
  protected readonly leave = () => this.exit.logout();

  constructor() {
    void this.babies.load().catch(() => null);
  }
}
