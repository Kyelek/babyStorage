import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Ask } from '../ask/ask';
import { Question } from '../ask/question';
import { Hand, Side } from '../core/hand';

/** Con qué mano se usa el móvil. Se pregunta la primera vez que se entra y se cambia en los ajustes. */
@Component({
  selector: 'app-hand',
  imports: [Ask],
  template: `<app-ask [view]="view" [canBack]="!!hand.chosen()" (back)="router.navigateByUrl('/ajustes')" />`,
})
export class HandPage {
  protected readonly hand = inject(Hand);
  protected readonly router = inject(Router);

  protected readonly view: Question = {
    title: 'Tu mano',
    logo: true,
    question: '¿Con qué mano usas el móvil?',
    note: 'Los botones saldrán de ese lado. Lo puedes cambiar en los ajustes.',
    equal: true,
    options: [{ label: 'Izquierda', act: () => this.choose('izquierda') }, { label: 'Derecha', act: () => this.choose('derecha') }],
  };

  private choose(side: Side): Promise<boolean> {
    this.hand.choose(side);
    return this.router.navigateByUrl('/inicio', { replaceUrl: true });
  }
}
