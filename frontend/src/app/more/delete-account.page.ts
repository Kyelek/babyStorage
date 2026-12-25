import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Exit } from '../core/exit';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';
import { Sheet } from '../ui/sheet';

/** Borrar la cuenta, confirmándolo con la contraseña. */
@Component({
  selector: 'app-delete-account',
  imports: [RouterLink, Sheet],
  template: `
    <app-sheet active="mas" heading="Borrar mi cuenta" [submission]="submission">
      <section class="marco">
        <p class="font-bold">Se borran para siempre:</p>
        <ul class="ml-5 list-disc">
          <li>Tu cuenta y los datos del bebé.</li>
          <li>Sus cosas, los apuntes y las citas.</li>
          <li>Las fotos y las contracciones de este dispositivo.</li>
        </ul>
      </section>
      <p class="rounded-[18px] bg-[#fbeed8] px-3.5 py-3"><b>No se puede deshacer.</b> Si compartes el bebé, la otra persona lo conserva.</p>
      <form opciones (submit)="remove($event)" class="flex flex-col gap-2" novalidate>
        <input type="text" autocomplete="username" [value]="session.account()?.username ?? ''" readonly tabindex="-1" aria-hidden="true" class="sr-only">
        <label class="flex flex-col gap-1 text-sm font-bold">Tu contraseña, para confirmarlo
          <input type="password" autocomplete="current-password" class="campo"></label>
        @if (empty()) { <p role="alert" class="px-1 font-semibold text-red-700">Escribe tu contraseña.</p> }
        <button type="submit" [disabled]="submission.busy()" class="secundario text-red-700">Borrar para siempre</button>
        <a routerLink="/mas" class="principal">No, volver</a>
      </form>
    </app-sheet>
  `,
})
export class DeleteAccountPage {
  protected readonly session = inject(SessionStore);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();
  protected readonly empty = signal(false);

  protected async remove(event: Event): Promise<void> {
    event.preventDefault();
    const password = (event.target as HTMLFormElement).querySelector<HTMLInputElement>('[type=password]')!.value;
    this.empty.set(!password);
    if (password) await this.submission.run(() => this.exit.deleteAccount(password));
  }
}
