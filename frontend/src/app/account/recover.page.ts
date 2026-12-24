import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Question } from '../ask/question';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { problems } from './rules';

/** Cambiar la contraseña con un código enviado al correo, que también recuerda el usuario. */
@Component({
  selector: 'app-recover',
  imports: [Ask],
  template: `<app-ask [view]="view()" [submission]="submission" [problem]="problem()" (back)="back()" />`,
})
export class RecoverPage {
  private readonly session = inject(SessionStore);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  /** `token` es el pase de esta recuperación. Sin el código del correo no sirve de nada. */
  protected readonly flow = new Flow('correo', { email: '', token: '', code: '', password: '' }, () => '/entrar');

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const data = flow.data();
    const title = 'Contraseña olvidada';
    switch (flow.step()) {
      case 'correo':
        return {
          title, question: '¿Cuál es tu correo?', note: 'Te enviaremos un código y te recordaremos tu usuario.',
          field: { value: data.email, placeholder: 'tu@correo.es', type: 'email', autocomplete: 'email', inputmode: 'email', set: (email) => flow.set({ email }) },
          options: [{ label: 'Enviar código', act: () => this.check(problems.email(data.email)) && this.send() }],
        };
      case 'codigo':
        return {
          title, question: '¿Qué código te ha llegado?', note: 'Son 6 cifras.',
          field: { value: data.code, placeholder: '6 cifras', autocomplete: 'one-time-code', inputmode: 'numeric', max: 8, set: (code) => flow.set({ code }) },
          options: [
            { label: 'Pedir otro', act: () => flow.back() },
            { label: 'Seguir', act: () => this.check(problems.code(data.code)) && flow.go('clave') },
          ],
        };
      default:
        return {
          title, question: 'Elige una contraseña nueva',
          field: { value: data.password, placeholder: '8 caracteres o más', type: 'password', autocomplete: 'new-password', set: (password) => flow.set({ password }) },
          options: [{ label: 'Guardar y entrar', act: () => this.check(problems.password(data.password)) && this.change() }],
        };
    }
  });

  protected back(): void {
    this.problem.set('');
    this.submission.error.set('');
    this.flow.back();
  }

  private check(problem: string): boolean {
    this.problem.set(problem);
    return !problem;
  }

  private send(): Promise<void> {
    return this.submission.run(async () => {
      const token = await this.session.forgotPassword(this.flow.data().email);
      this.flow.go('codigo', { token, code: '' });
    });
  }

  private change(): Promise<void> {
    const { token, code, password } = this.flow.data();
    return this.submission.run(async () => {
      try {
        await this.session.resetPassword(token, code.trim(), password);
      } catch (error) {
        // El código se comprueba aquí, y es la pregunta de antes
        if (error instanceof HttpErrorResponse && error.error?.error === 'INVALID_CODE') await this.flow.reset('codigo');
        throw error;
      }
      await this.flow.leave('/inicio');
    });
  }
}
