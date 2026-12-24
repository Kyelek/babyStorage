import { Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { pendingInvitation } from '../core/invitation';
import { Welcome } from '../ui/welcome';
import { Field } from './field';
import { AuthForm, required } from './form';

@Component({
  selector: 'app-login',
  imports: [RouterLink, Welcome, Field],
  template: `
    <app-welcome [submission]="submission">
      @if (invited) { <p class="rounded-[18px] bg-azul-claro px-3.5 py-3">Te han invitado a compartir un bebé. <b>Entra o crea tu cuenta</b> para verlo.</p> }
      <form id="entrar" (submit)="submit($event)" class="flex flex-col gap-2.5" novalidate>
        <app-field label="Usuario" name="username" placeholder="Tu usuario" autocomplete="username" [problem]="wrong()['username']" />
        <app-field label="Contraseña" name="password" type="password" placeholder="Tu contraseña" autocomplete="current-password" [problem]="wrong()['password']" />
      </form>
      <div botones class="flex flex-col gap-2.5">
        <div class="grid grid-cols-2 gap-2">
          <a routerLink="/recuperar" class="secundario">La he olvidado</a>
          <a routerLink="/registro" class="secundario">Crear cuenta</a>
        </div>
        <button type="submit" form="entrar" [disabled]="submission.busy()" class="principal">Entrar</button>
      </div>
    </app-welcome>
  `,
})
export class LoginPage extends AuthForm {
  protected readonly invited = !!pendingInvitation.get();

  protected async submit(event: Event): Promise<void> {
    const data = this.read(event, { username: required('Escribe tu usuario.'), password: required('Escribe tu contraseña.') });
    if (!data) return;
    await this.submission.run(async () => {
      await this.session.login(data['username'].trim(), data['password']);
      await this.router.navigateByUrl('/inicio');
    });
  }
}
