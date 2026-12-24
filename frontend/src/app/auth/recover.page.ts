import { Component, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Welcome } from '../ui/welcome';
import { Field } from './field';
import { AuthForm } from './form';
import { problems } from './rules';

/** Cambiar la contraseña con un código enviado al correo, que también recuerda el usuario. */
@Component({
  selector: 'app-recover',
  imports: [RouterLink, Welcome, Field],
  template: `
    <app-welcome heading="Contraseña olvidada" [submission]="submission"
      [sub]="token() ? 'Si hay una cuenta con ese correo, te hemos enviado un código y tu usuario.' : 'Escribe tu correo: te enviaremos un código y te recordaremos tu usuario.'">
      @if (token()) {
        <form id="recuperar" (submit)="change($event)" class="flex flex-col gap-2.5" novalidate>
          <app-field label="Código" name="code" inputmode="numeric" placeholder="6 cifras" autocomplete="one-time-code" [problem]="wrong()['code']" />
          <app-field label="Contraseña nueva" name="password" type="password" placeholder="8 caracteres o más" autocomplete="new-password" [problem]="wrong()['password']" />
        </form>
      } @else {
        <form id="recuperar" (submit)="send($event)" novalidate>
          <app-field label="Correo" name="email" type="email" inputmode="email" placeholder="tu@correo.es" autocomplete="email" [problem]="wrong()['email']" />
        </form>
      }
      <div botones class="flex flex-col gap-2.5">
        @if (token()) { <button type="button" (click)="token.set('')" class="secundario">Pedir otro código</button> } @else { <a routerLink="/entrar" class="secundario">Volver</a> }
        <button type="submit" form="recuperar" [disabled]="submission.busy()" class="principal">{{ token() ? 'Guardar y entrar' : 'Enviar código' }}</button>
      </div>
    </app-welcome>
  `,
})
export class RecoverPage extends AuthForm {
  /** El pase de esta recuperación. Sin el código del correo no sirve de nada. */
  protected readonly token = signal('');

  protected async send(event: Event): Promise<void> {
    const data = this.read(event, { email: problems.email });
    if (data) await this.submission.run(async () => this.token.set(await this.session.forgotPassword(data['email'])));
  }

  protected async change(event: Event): Promise<void> {
    const data = this.read(event, { code: problems.code, password: problems.password });
    if (!data) return;
    await this.submission.run(async () => {
      await this.session.resetPassword(this.token(), data['code'].trim(), data['password']);
      await this.router.navigateByUrl('/inicio');
    });
  }
}
