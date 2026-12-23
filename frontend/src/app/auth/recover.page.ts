import { Component, inject, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { AuthCard } from './auth-card';
import { Field } from './field';
import { EMAIL, maxBytes } from './rules';

/** Cambiar la contraseña con un código enviado al correo. */
@Component({
  selector: 'app-recover',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, AuthCard, Field],
  template: `
    <app-auth-card [submission]="submission">
      @if (!token()) {
        <form [formGroup]="ask" (ngSubmit)="send()" class="flex flex-col gap-2.5" novalidate>
          <p class="text-center">Te enviaremos un código para cambiar la contraseña y te recordaremos tu usuario.</p>
          <app-field [control]="ask.controls.email" label="Email" icon="mail" type="email" autocomplete="email"
            error="Escribe un correo válido." />
          <p-button type="submit" label="Enviar código" styleClass="w-full !rounded-full !text-lg !font-bold !text-white"
            [loading]="submission.busy()" />
        </form>
      } @else {
        <form [formGroup]="change" (ngSubmit)="reset()" class="flex flex-col gap-2.5" novalidate>
          <p class="text-center">Escribe el código que te hemos enviado y tu nueva contraseña.</p>
          <app-field [control]="change.controls.code" label="Código" icon="lock" autocomplete="one-time-code" inputmode="numeric"
            error="Son 6 cifras." />
          <app-field [control]="change.controls.password" label="Contraseña nueva" icon="lock" type="password"
            autocomplete="new-password" error="Entre 8 y 72 caracteres." />
          <p-button type="submit" label="Cambiar contraseña" styleClass="w-full !rounded-full !text-lg !font-bold !text-white"
            [loading]="submission.busy()" />
        </form>
        <button type="button" (click)="token.set('')" class="min-h-11 w-full font-bold text-azul-texto">Pedir otro código</button>
      }
      <a routerLink="/entrar" class="flex min-h-11 items-center justify-center font-bold text-azul-texto">Volver a entrar</a>
    </app-auth-card>
  `,
})
export class RecoverPage {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly forms = inject(FormBuilder).nonNullable;
  protected readonly submission = new Submission();
  /** El pase de esta recuperación. Sin el código del correo no sirve de nada. */
  protected readonly token = signal('');

  readonly ask = this.forms.group({ email: ['', [Validators.required, Validators.pattern(EMAIL)]] });
  readonly change = this.forms.group({
    code: ['', [Validators.required, Validators.pattern(/^\s*\d{6}\s*$/)]],
    password: ['', [Validators.required, Validators.minLength(8), maxBytes]],
  });

  async send(): Promise<void> {
    this.ask.markAllAsTouched();
    if (this.ask.invalid) return;
    await this.submission.run(async () => {
      this.token.set(await this.session.forgotPassword(this.ask.getRawValue().email));
      this.change.reset();
    });
  }

  async reset(): Promise<void> {
    this.change.markAllAsTouched();
    if (this.change.invalid) return;
    const { code, password } = this.change.getRawValue();
    await this.submission.run(async () => {
      await this.session.resetPassword(this.token(), code, password);
      await this.router.navigateByUrl('/inicio');
    });
  }
}
