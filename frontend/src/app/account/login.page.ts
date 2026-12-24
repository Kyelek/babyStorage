import { Component, computed, inject, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Question } from '../ask/question';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';

@Component({
  selector: 'app-login',
  imports: [Ask],
  template: `<app-ask [view]="view()" [submission]="submission" [problem]="problem()" (back)="back()" />`,
})
export class LoginPage {
  private readonly session = inject(SessionStore);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  protected readonly flow = new Flow('usuario', { username: '', password: '' }, () => '/hola');

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const { username, password } = flow.data();
    if (flow.step() === 'usuario') {
      return {
        title: 'Entrar', question: '¿Cuál es tu usuario?',
        field: { value: username, placeholder: 'Tu usuario', autocomplete: 'username', set: (value) => flow.set({ username: value }) },
        options: [
          { label: 'No me acuerdo', act: () => flow.leave('/recuperar') },
          { label: 'Seguir', act: () => this.check(username.trim(), 'Escribe tu usuario.') && flow.go('clave') },
        ],
      };
    }
    return {
      title: 'Entrar', question: '¿Y tu contraseña?',
      field: { value: password, placeholder: 'Tu contraseña', type: 'password', autocomplete: 'current-password', username, set: (value) => flow.set({ password: value }) },
      options: [
        { label: 'La he olvidado', act: () => flow.leave('/recuperar') },
        { label: 'Entrar', act: () => this.check(password, 'Escribe tu contraseña.') && this.enter(username.trim(), password) },
      ],
    };
  });

  protected back(): void {
    this.problem.set('');
    this.submission.error.set('');
    this.flow.back();
  }

  private check(value: string, problem: string): boolean {
    this.problem.set(value ? '' : problem);
    return !!value;
  }

  private enter(username: string, password: string): Promise<void> {
    return this.submission.run(async () => {
      await this.session.login(username, password);
      await this.flow.leave('/inicio');
    });
  }
}
