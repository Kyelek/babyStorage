import { HttpErrorResponse } from '@angular/common/http';
import { Component, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { AuthCard } from '../auth/auth-card';
import { FamilyApi, Invitation } from '../core/family';
import { pendingInvitation } from '../core/invitation';
import { Submission } from '../core/submission';

/** Aceptar o no el enlace para compartir. Se llega con la sesión ya abierta. */
@Component({
  selector: 'app-join',
  imports: [RouterLink, AuthCard],
  template: `
    <app-auth-card [submission]="submission">
      <div class="flex flex-col gap-3 text-center">
        @if (invitation(); as i) {
          <h2 class="font-titulo text-2xl font-extrabold text-[#8a4a58]">{{ i.invitedBy }} te invita</h2>
          <p>Veréis y cambiaréis lo mismo{{ i.babyName ? ' de ' + i.babyName : '' }}: inventario, tomas, sueño, pañales, peso y citas.</p>
          @if (i.hasData) {
            <p class="rounded-2xl bg-[#fbeed8] p-3 text-left text-sm"><b>Lo que ya tenías se juntará con lo suyo y no se puede deshacer.</b> Si después dejas de compartir, tú empiezas de cero. Los datos del bebé serán los de {{ i.invitedBy }}, si ya los ha puesto.</p>
          }
          <button type="button" (click)="accept()" [disabled]="submission.busy()"
            class="min-h-[50px] rounded-full bg-[#8a4a58] text-lg font-bold text-white disabled:opacity-60">{{ i.hasData ? 'Aceptar y juntar' : 'Aceptar' }}</button>
          <button type="button" (click)="decline()" [disabled]="submission.busy()" class="min-h-11 font-bold text-azul-texto">Ahora no</button>
        } @else if (submission.error()) {
          @if (retry()) {
            <button type="button" (click)="load()" class="min-h-11 font-bold text-azul-texto">Reintentar</button>
          }
          <a routerLink="/inicio" (click)="forget()" class="flex min-h-11 items-center justify-center font-bold text-azul-texto">Ir al inicio</a>
        } @else {
          <p role="status">Mirando la invitación…</p>
        }
      </div>
    </app-auth-card>
  `,
})
export class JoinPage implements OnInit {
  private readonly api = inject(FamilyApi);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();
  protected readonly invitation = signal<Invitation | null>(null);
  protected readonly retry = signal(false);

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.attempt(async () => this.invitation.set(await this.api.check(pendingInvitation.get() ?? '')));
  }

  accept(): Promise<void> {
    return this.attempt(async () => {
      const token = pendingInvitation.get() ?? '';
      // Antes de aceptar: el aviso de que ya comparte puede llegar antes que la respuesta
      this.forget();
      try {
        await this.api.join(token);
      } catch (error) {
        pendingInvitation.set(token);
        throw error;
      }
      await this.api.restart();
    });
  }

  async decline(): Promise<void> {
    this.forget();
    await this.router.navigateByUrl('/inicio');
  }

  forget(): void {
    pendingInvitation.clear();
  }

  private attempt(action: () => Promise<unknown>): Promise<void> {
    return this.submission.run(async () => {
      try {
        await action();
      } catch (error) {
        // Una respuesta de la API es definitiva: ese enlace no va a servir. Sin conexión se puede repetir.
        const final = error instanceof HttpErrorResponse && !!error.error?.error;
        this.retry.set(!final);
        if (final) {
          this.invitation.set(null);
          this.forget();
        }
        throw error;
      }
    });
  }
}
