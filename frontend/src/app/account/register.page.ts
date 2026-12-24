import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Option, Question, TextField } from '../ask/question';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { LegalText } from '../more/legal-text';
import { problems } from './rules';

const BLANK = { username: '', email: '', password: '', page: 'terms' as 'terms' | 'privacy' };

/** Crear la cuenta, un dato cada vez. */
@Component({
  selector: 'app-register',
  imports: [Ask, LegalText],
  template: `
    <app-ask [view]="view()" [submission]="submission" [problem]="problem()" (back)="back()">
      @if (flow.step() === 'leer') { <app-legal-text [page]="flow.data().page" /> }
    </app-ask>
  `,
})
export class RegisterPage {
  private readonly session = inject(SessionStore);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  protected readonly flow = new Flow('usuario', BLANK, () => '/hola');

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const data = flow.data();
    const title = 'Crear cuenta';
    const field = (question: string, key: 'username' | 'email' | 'password', next: string, more: Partial<TextField>): Question => ({
      title, question,
      field: { value: data[key], placeholder: '', set: (value) => flow.set({ [key]: value }), ...more },
      options: [{ label: 'Seguir', act: () => this.check(problems[key](data[key])) && flow.go(next) }],
    });
    const news = (label: string, acceptsNews: boolean): Option => ({ label, act: () => this.register(acceptsNews) });

    switch (flow.step()) {
      case 'usuario':
        return field('¿Qué usuario quieres?', 'username', 'correo', { placeholder: 'Tu nombre, por ejemplo', autocomplete: 'username' });
      case 'correo':
        return { ...field('¿Cuál es tu correo?', 'email', 'clave', { placeholder: 'tu@correo.es', type: 'email', autocomplete: 'email', inputmode: 'email' }), note: 'Te enviaremos un código para confirmarlo.' };
      case 'clave':
        return field('Elige una contraseña', 'password', 'terminos', { placeholder: '8 caracteres o más', type: 'password', autocomplete: 'new-password', username: data.username });
      case 'terminos':
        return {
          title, icon: 'ok', question: '¿Aceptas los términos y la privacidad?',
          options: [{ label: 'Leerlos antes', act: () => flow.go('leer', { page: 'terms' }) }, { label: 'Sí, acepto', act: () => flow.go('noticias') }],
        };
      case 'leer': {
        const terms = data.page === 'terms';
        return {
          title: terms ? 'Términos de uso' : 'Privacidad', question: '¿Ya lo has leído?',
          options: [
            { label: terms ? 'Ver la privacidad' : 'Ver los términos', act: () => flow.set({ page: terms ? 'privacy' : 'terms' }) },
            { label: 'Sí, volver', act: () => flow.back() },
          ],
        };
      }
      default:
        return { title, icon: 'ok', question: '¿Quieres recibir noticias por correo?', equal: true, options: [news('Sí', true), news('No', false)] };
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

  /** Aquí ya ha aceptado los términos: sin eso no se llega a esta pregunta. */
  private register(acceptsNews: boolean): Promise<void> {
    const { username, email, password } = this.flow.data();
    return this.submission.run(async () => {
      try {
        await this.session.register({ username, email, password, acceptedTerms: true, acceptsNews });
      } catch (error) {
        if (error instanceof HttpErrorResponse && error.error?.error === 'USERNAME_TAKEN') await this.flow.reset('usuario');
        throw error;
      }
      await this.flow.leave('/registro/codigo');
    });
  }
}
