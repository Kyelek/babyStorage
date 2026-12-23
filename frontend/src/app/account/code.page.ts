import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Ask } from '../ask/ask';
import { Question } from '../ask/question';
import { PENDING_KEY, SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { problems } from './rules';

/** El código que llega al correo para confirmar la cuenta. */
@Component({
  selector: 'app-code',
  imports: [Ask],
  template: `<app-ask [view]="view()" [submission]="submission" [problem]="problem()" (back)="again()" />`,
})
export class CodePage implements OnInit {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  private readonly code = signal('');

  protected readonly view = computed<Question>(() => ({
    title: 'Revisa tu correo', question: '¿Qué código te ha llegado?', note: 'Son 6 cifras. Mira también en el correo no deseado.',
    field: { value: this.code(), placeholder: '6 cifras', autocomplete: 'one-time-code', inputmode: 'numeric', max: 8, set: (value) => this.code.set(value) },
    options: [{ label: 'Pedir otro', act: () => this.again() }, { label: 'Confirmar', act: () => this.confirm() }],
  }));

  ngOnInit(): void {
    if (!sessionStorage.getItem(PENDING_KEY)) void this.again();
  }

  protected again(): Promise<boolean> {
    return this.router.navigateByUrl('/registro');
  }

  private async confirm(): Promise<void> {
    this.problem.set(problems.code(this.code()));
    if (this.problem()) return;
    await this.submission.run(async () => {
      await this.session.confirm(this.code().trim());
      await this.router.navigateByUrl('/inicio', { replaceUrl: true });
    });
  }
}
