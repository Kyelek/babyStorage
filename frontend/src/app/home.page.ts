import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { SessionStore } from './core/session.store';
import { Submission } from './core/submission';

/** Sitio del inventario, que todavía no está hecho. */
@Component({
  selector: 'app-home',
  imports: [ButtonModule],
  template: `
    <main class="mx-auto flex min-h-dvh max-w-[390px] flex-col items-center justify-center gap-4 p-4 text-center">
      <img src="bebe.png" alt="" width="250" height="181" class="h-auto w-[250px] max-w-full">
      <h1 class="font-titulo text-3xl font-extrabold text-rosa-fuerte">Hola, {{ session.account()?.username }}</h1>
      <p>Aquí estará pronto tu inventario.</p>
      <p-button label="Salir" styleClass="!rounded-full !px-8 !font-bold !text-white" [loading]="submission.busy()" (onClick)="logout()" />
      @if (submission.error()) {
        <p role="alert" class="text-sm text-red-700">{{ submission.error() }}</p>
      }
    </main>
  `,
})
export class HomePage {
  protected readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();

  async logout(): Promise<void> {
    await this.submission.run(async () => {
      await this.session.logout();
      await this.router.navigateByUrl('/entrar');
    });
  }
}
