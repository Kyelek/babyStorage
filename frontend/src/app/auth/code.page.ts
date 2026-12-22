import { Component, inject, OnInit } from '@angular/core';
import { FormControl, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { PENDING_KEY, SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { AuthCard } from './auth-card';
import { Field } from './field';

@Component({
  selector: 'app-code',
  imports: [ReactiveFormsModule, RouterLink, ButtonModule, AuthCard, Field],
  template: `
    <app-auth-card [submission]="submission">
      <form (submit)="submit($event)" class="flex flex-col gap-2.5" novalidate>
        <p class="text-center">Escribe el código que te hemos enviado al correo.</p>
        <app-field [control]="code" label="Código" icon="lock" autocomplete="one-time-code" inputmode="numeric"
          error="Son 6 cifras." />
        <p-button type="submit" label="Confirmar" styleClass="w-full !rounded-full !text-lg !font-bold !text-white"
          [loading]="submission.busy()" />
      </form>
      <a routerLink="/registro" class="flex min-h-11 items-center justify-center font-bold text-azul-texto">Pedir otro código</a>
    </app-auth-card>
  `,
})
export class CodePage implements OnInit {
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();
  readonly code = new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.pattern(/^\d{6}$/)] });

  ngOnInit(): void {
    if (!sessionStorage.getItem(PENDING_KEY)) void this.router.navigateByUrl('/registro');
  }

  async submit(event?: Event): Promise<void> {
    event?.preventDefault();
    this.code.markAsTouched();
    if (this.code.invalid) return;
    await this.submission.run(async () => {
      await this.session.confirm(this.code.value);
      await this.router.navigateByUrl('/inicio');
    });
  }
}
