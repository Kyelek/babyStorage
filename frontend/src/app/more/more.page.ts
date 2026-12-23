import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Exit } from '../core/exit';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { Screen } from '../screen';

const LINKS = [
  { label: 'Datos del bebé', url: '/bebe' },
  { label: 'Compartir con otra persona', url: '/familia' },
  { label: 'Privacidad', url: '/privacidad' },
  { label: 'Términos de uso', url: '/terminos' },
];

/** Los datos del bebé, los textos legales y la cuenta. */
@Component({
  selector: 'app-more',
  imports: [RouterLink, Screen],
  template: `
    <app-screen heading="Más" [submission]="submission">
      <p class="text-[#5f5866]">Has entrado como <b class="text-tinta">{{ session.account()?.username }}</b>.</p>
      <nav class="flex flex-col overflow-hidden rounded-2xl border border-[#f4d3d6] bg-white">
        @for (link of links; track link.url) {
          <a [routerLink]="link.url" class="flex min-h-14 items-center border-b border-[#f4d3d6] px-4 font-semibold">{{ link.label }}</a>
        }
        <button type="button" (click)="logout()" [disabled]="submission.busy()" class="min-h-14 px-4 text-left font-semibold text-[#8a4a58]">Salir</button>
      </nav>

      @if (deleting()) {
        <form (submit)="deleteAccount($event)" class="flex flex-col gap-3 rounded-[20px] border-2 border-red-700 bg-white p-4" novalidate>
          <h2 class="font-titulo text-xl font-extrabold">Borrar la cuenta</h2>
          <p>Se borran para siempre tu cuenta, los datos del bebé, el inventario, los apuntes y las citas, además de las fotos de este dispositivo. No se puede deshacer.</p>
          <p class="text-sm text-[#5f5866]">Si compartes el inventario con alguien, esa persona lo conserva.</p>
          <label class="flex flex-col gap-1 text-sm font-bold">Escribe tu contraseña para confirmarlo
            <input type="password" autocomplete="current-password" class="min-h-[46px] w-full rounded-full border-2 border-azul bg-white px-4 text-base font-normal">
          </label>
          <button type="submit" [disabled]="submission.busy()" class="min-h-[50px] rounded-full bg-red-700 text-lg font-bold text-white">Borrar para siempre</button>
          <button type="button" (click)="deleting.set(false)" class="min-h-11 font-bold text-azul-texto">Cancelar</button>
        </form>
      } @else {
        <button type="button" (click)="deleting.set(true)" class="min-h-11 font-bold text-red-700">Borrar mi cuenta</button>
      }
    </app-screen>
  `,
})
export class MorePage {
  protected readonly session = inject(SessionStore);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();
  protected readonly links = LINKS;
  protected readonly deleting = signal(false);

  logout(): Promise<void> {
    return this.submission.run(() => this.exit.logout());
  }

  async deleteAccount(event: Event): Promise<void> {
    event.preventDefault();
    const password = (event.target as HTMLFormElement).querySelector('input')!.value;
    if (password) await this.submission.run(() => this.exit.deleteAccount(password));
  }
}
