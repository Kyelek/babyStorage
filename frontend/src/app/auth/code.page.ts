import { Component, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PENDING_KEY } from '../core/session.store';
import { Welcome } from '../ui/welcome';
import { Field } from './field';
import { AuthForm } from './form';
import { problems } from './rules';

/** El código que llega al correo para confirmar la cuenta. */
@Component({
  selector: 'app-code',
  imports: [RouterLink, Welcome, Field],
  template: `
    <app-welcome heading="Revisa tu correo" sub="Te hemos enviado un código de 6 cifras. Mira también en el correo no deseado." [submission]="submission">
      <form id="codigo" (submit)="submit($event)" novalidate>
        <app-field label="Código" name="code" inputmode="numeric" placeholder="6 cifras" autocomplete="one-time-code" [problem]="wrong()['code']" />
      </form>
      <div botones class="flex flex-col gap-2.5">
        <a routerLink="/registro" class="secundario">Pedir otro código</a>
        <button type="submit" form="codigo" [disabled]="submission.busy()" class="principal">Confirmar</button>
      </div>
    </app-welcome>
  `,
})
export class CodePage extends AuthForm implements OnInit {
  ngOnInit(): void {
    if (!sessionStorage.getItem(PENDING_KEY)) void this.router.navigateByUrl('/registro');
  }

  protected async submit(event: Event): Promise<void> {
    const data = this.read(event, { code: problems.code });
    if (!data) return;
    await this.submission.run(async () => {
      await this.session.confirm(data['code'].trim());
      await this.router.navigateByUrl('/inicio');
    });
  }
}
