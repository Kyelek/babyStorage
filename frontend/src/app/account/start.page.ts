import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { Ask } from '../ask/ask';
import { Question } from '../ask/question';
import { pendingInvitation } from '../core/invitation';

/** La primera pantalla sin sesión. */
@Component({
  selector: 'app-start',
  imports: [Ask],
  template: `<app-ask [view]="view" [canBack]="false" />`,
})
export class StartPage {
  private readonly router = inject(Router);
  protected readonly view: Question = {
    title: '', logo: true, question: '¿Ya tienes cuenta?',
    note: pendingInvitation.get() ? 'Te han invitado a compartir un bebé. Entra o crea tu cuenta para verlo.' : undefined,
    options: [
      { label: 'Sí, entrar', act: () => this.router.navigateByUrl('/entrar') },
      { label: 'No, crear cuenta', act: () => this.router.navigateByUrl('/registro') },
    ],
  };
}
