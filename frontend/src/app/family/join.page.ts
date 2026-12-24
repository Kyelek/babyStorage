import { HttpErrorResponse } from '@angular/common/http';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Ask } from '../ask/ask';
import { Question } from '../ask/question';
import { FamilyApi, Invitation } from '../core/family';
import { pendingInvitation } from '../core/invitation';
import { Submission } from '../core/submission';

/** Aceptar o no el enlace para compartir. Se llega con la sesión ya abierta. */
@Component({
  selector: 'app-join',
  imports: [Ask],
  template: `<app-ask [view]="view()" [submission]="submission" [ready]="!!invitation() || !!submission.error()" [canBack]="false" />`,
})
export class JoinPage implements OnInit {
  private readonly api = inject(FamilyApi);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();
  protected readonly invitation = signal<Invitation | null>(null);
  protected readonly retry = signal(false);

  protected readonly view = computed<Question>(() => {
    const i = this.invitation();
    if (!i) {
      return {
        title: 'Invitación', logo: true, question: 'No se puede abrir la invitación',
        options: [...(this.retry() ? [{ label: 'Reintentar', act: () => this.load() }] : []), { label: 'Ir al inicio', act: () => this.decline() }],
      };
    }
    const what = `Veréis y cambiaréis lo mismo${i.babyName ? ` de ${i.babyName}` : ''}.`;
    return {
      title: 'Invitación', logo: true, question: `${i.invitedBy} te invita. ¿Aceptas?`,
      note: i.hasData
        ? `${what} Lo que ya tenías se juntará con lo suyo y no se puede deshacer. Si después dejas de compartir, empiezas de cero. Los datos del bebé serán los de ${i.invitedBy}, si ya los ha puesto.`
        : what,
      options: [{ label: 'Ahora no', act: () => this.decline() }, { label: i.hasData ? 'Aceptar y juntar' : 'Aceptar', act: () => this.accept() }],
    };
  });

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
