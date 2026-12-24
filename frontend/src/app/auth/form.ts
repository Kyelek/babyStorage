import { Directive, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';

/** Lo común a los formularios de acceso: leer los campos y decir lo que falla en cada uno. */
@Directive()
export abstract class AuthForm {
  protected readonly session = inject(SessionStore);
  protected readonly router = inject(Router);
  protected readonly submission = new Submission();
  /** Lo que falla, por el nombre del campo. */
  protected readonly wrong = signal<Record<string, string>>({});

  /** Los campos del formulario, o null si alguno no vale. */
  protected read(event: Event, rules: Record<string, (value: string) => string>): Record<string, string> | null {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target as HTMLFormElement)) as Record<string, string>;
    const wrong = Object.entries(rules).map(([name, rule]) => [name, rule(data[name] ?? '')]).filter(([, text]) => text);
    this.wrong.set(Object.fromEntries(wrong));
    return wrong.length ? null : data;
  }
}

export const required = (text: string) => (value: string) => (value.trim() ? '' : text);
