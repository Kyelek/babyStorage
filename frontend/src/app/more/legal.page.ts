import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SessionStore } from '../core/session.store';
import { LegalText } from './legal-text';

/** Privacidad y términos. Se leen con o sin cuenta. */
@Component({
  selector: 'app-legal',
  imports: [RouterLink, LegalText],
  template: `
    <main class="mx-auto flex min-h-dvh max-w-[640px] flex-col gap-3 bg-[#f0ebf7] px-4 pt-5">
      <h1 class="font-titulo text-[26px] font-extrabold leading-tight text-[#8a4a58]">{{ page() === 'privacy' ? 'Privacidad' : 'Términos de uso' }}</h1>
      <app-legal-text [page]="page()" />
      <div class="sticky bottom-0 bg-[#f0ebf7] py-3"><a [routerLink]="back()" class="principal">Volver</a></div>
    </main>
  `,
})
export class LegalPage {
  private readonly session = inject(SessionStore);
  /** Llega de la ruta. */
  readonly page = input.required<'privacy' | 'terms'>();
  protected readonly back = computed(() => (this.session.account() ? '/mas' : '/registro'));
}
