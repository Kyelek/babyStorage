import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { AuthCard } from './auth-card';
import { Field } from './field';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, AuthCard, Field],
  template: `
    <app-auth-card [submission]="submission">
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-2.5" novalidate>
        <app-field [control]="form.controls.username" label="Usuario / Nombre" icon="user" autocomplete="username"
          error="Escribe tu usuario." />
        <app-field [control]="form.controls.password" label="Contraseña" icon="lock" type="password"
          autocomplete="current-password" error="Escribe tu contraseña." />
        <p-button type="submit" label="Entrar" styleClass="w-full !rounded-full !text-lg !font-bold !text-white"
          [loading]="submission.busy()" />
      </form>
      <a routerLink="/recuperar" class="flex min-h-11 items-center justify-center text-azul-texto underline">He olvidado mi usuario o mi contraseña</a>
      <a routerLink="/registro" class="flex min-h-11 items-center justify-center font-bold text-azul-texto">No tengo cuenta</a>
    </app-auth-card>
  `,
})
export class LoginPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();

  readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', Validators.required],
    password: ['', Validators.required],
  });

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { username, password } = this.form.getRawValue();
    await this.submission.run(async () => {
      await this.session.login(username, password);
      await this.router.navigateByUrl('/inicio');
    });
  }
}
