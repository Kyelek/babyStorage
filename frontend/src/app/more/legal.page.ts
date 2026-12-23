import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Ask } from '../ask/ask';
import { Question } from '../ask/question';
import { SessionStore } from '../core/session.store';
import { LegalText } from './legal-text';

/** Privacidad y términos. Se leen con o sin cuenta. */
@Component({
  selector: 'app-legal',
  imports: [Ask, LegalText],
  template: `<app-ask [view]="view()" (back)="back()"><app-legal-text [page]="page()" /></app-ask>`,
})
export class LegalPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  /** Llega de la ruta. */
  readonly page = input.required<'privacy' | 'terms'>();
  protected readonly view = computed<Question>(() => ({
    title: this.page() === 'privacy' ? 'Privacidad' : 'Términos de uso', question: '¿Ya lo has leído?',
    options: [{ label: 'Sí, volver', act: () => this.back() }],
  }));

  protected back(): Promise<boolean> {
    return this.router.navigateByUrl(this.session.account() ? '/opciones' : '/hola');
  }
}
