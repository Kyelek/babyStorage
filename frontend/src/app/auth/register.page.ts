import { Component, inject } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { CheckboxModule } from 'primeng/checkbox';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { AuthCard } from './auth-card';
import { Field } from './field';
import { EMAIL, maxBytes } from './rules';

@Component({
  selector: 'app-register',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, CheckboxModule, AuthCard, Field],
  template: `
    <app-auth-card [submission]="submission">
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-2.5" novalidate>
        <app-field [control]="form.controls.username" label="Usuario / Nombre" icon="user" autocomplete="username"
          error="De 3 a 30 letras o números." />
        <app-field [control]="form.controls.email" label="Email" icon="mail" type="email" autocomplete="email"
          error="Escribe un correo válido." />
        <app-field [control]="form.controls.password" label="Contraseña" icon="lock" type="password"
          autocomplete="new-password" error="Entre 8 y 72 caracteres." />
        <p-button type="submit" label="Crear cuenta" styleClass="w-full !rounded-full !text-lg !font-bold !text-white"
          [loading]="submission.busy()" />
        <label class="flex min-h-8 items-center justify-center gap-2 text-sm">
          <p-checkbox formControlName="acceptedTerms" [binary]="true" />
          Acepto los términos y condiciones
        </label>
        <p class="-mt-2 text-center text-sm">
          Leer <a routerLink="/terminos" target="_blank" class="inline-flex min-h-8 items-center font-bold text-azul-texto underline">los términos</a>
          y <a routerLink="/privacidad" target="_blank" class="inline-flex min-h-8 items-center font-bold text-azul-texto underline">la privacidad</a>
        </p>
        @if (form.controls.acceptedTerms.touched && form.controls.acceptedTerms.invalid) {
          <p role="alert" class="text-center text-sm text-red-700">Acepta los términos para continuar.</p>
        }
        <label class="flex min-h-8 items-center justify-center gap-2 text-sm">
          <p-checkbox formControlName="acceptsNews" [binary]="true" />
          Quiero recibir noticias por correo
        </label>
      </form>
      <a routerLink="/entrar" class="flex min-h-11 items-center justify-center font-bold text-azul-texto">Ya tengo cuenta</a>
    </app-auth-card>
  `,
})
export class RegisterPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();

  readonly form = inject(FormBuilder).nonNullable.group({
    username: ['', [Validators.required, Validators.pattern(/^\s*[\p{L}\p{N} ._-]{3,30}\s*$/u)]],
    email: ['', [Validators.required, Validators.pattern(EMAIL)]],
    password: ['', [Validators.required, Validators.minLength(8), maxBytes]],
    acceptedTerms: [false, Validators.requiredTrue],
    acceptsNews: [false],
  });

  async submit(): Promise<void> {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    await this.submission.run(async () => {
      await this.session.register(this.form.getRawValue());
      await this.router.navigateByUrl('/registro/codigo');
    });
  }
}
