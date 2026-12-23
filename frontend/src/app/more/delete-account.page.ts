import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Exit } from '../core/exit';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { Screen } from '../screen';

/** Borrar la cuenta, confirmándolo con la contraseña. */
@Component({
  selector: 'app-delete-account',
  imports: [RouterLink, Screen],
  template: `
    <app-screen heading="Borrar mi cuenta" [submission]="submission">
      <form (submit)="deleteAccount($event)" class="flex flex-col gap-3 rounded-[20px] border-2 border-red-700 bg-white p-4" novalidate>
        <p>Se borran para siempre la cuenta <b>{{ session.account()?.username }}</b>, los datos del bebé, el inventario, los apuntes y las citas, además de las fotos de este dispositivo. No se puede deshacer.</p>
        <p class="text-sm text-[#5f5866]">Si compartes el bebé con alguien, esa persona lo conserva.</p>
        <label class="flex flex-col gap-1 text-sm font-bold">Escribe tu contraseña para confirmarlo
          <input type="password" autocomplete="current-password" class="min-h-[46px] w-full rounded-full border-2 border-azul bg-white px-4 text-base font-normal">
        </label>
        <button type="submit" [disabled]="submission.busy()" class="min-h-[50px] rounded-full bg-red-700 text-lg font-bold text-white disabled:opacity-60">Borrar para siempre</button>
        <a routerLink="/inicio" class="flex min-h-11 items-center justify-center font-bold text-azul-texto">Cancelar</a>
      </form>
    </app-screen>
  `,
})
export class DeleteAccountPage {
  protected readonly session = inject(SessionStore);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();

  async deleteAccount(event: Event): Promise<void> {
    event.preventDefault();
    const password = (event.target as HTMLFormElement).querySelector('input')!.value;
    if (password) await this.submission.run(() => this.exit.deleteAccount(password));
  }
}
