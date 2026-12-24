import { Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Hand } from '../core/hand';
import { pendingInvitation } from '../core/invitation';
import { Icon } from '../ui/icon';
import { Welcome } from '../ui/welcome';
import { Field } from './field';
import { AuthForm } from './form';
import { problems } from './rules';

@Component({
  selector: 'app-register',
  imports: [RouterLink, Welcome, Field, Icon],
  template: `
    <app-welcome [submission]="submission">
      @if (invited) { <p class="rounded-[18px] bg-azul-claro px-3.5 py-3">Te han invitado a compartir un bebé. <b>Crea tu cuenta o entra</b> para verlo.</p> }
      <form id="registro" (submit)="submit($event)" class="flex flex-col gap-2.5" novalidate>
        <app-field label="Usuario" name="username" placeholder="Tu nombre, por ejemplo" autocomplete="username" [problem]="wrong()['username']" />
        <app-field label="Correo" name="email" type="email" inputmode="email" placeholder="tu@correo.es" autocomplete="email" [problem]="wrong()['email']" />
        <app-field label="Contraseña" name="password" type="password" placeholder="8 caracteres o más" autocomplete="new-password" [problem]="wrong()['password']" />
        @for (check of checks; track check.label) {
          <button type="button" role="checkbox" [attr.aria-checked]="check.on()" (click)="check.on.set(!check.on())" class="flex min-h-12 items-center gap-3 px-1 text-left text-[15px]" [class.flex-row-reverse]="hand.left()">
            <span class="flex-1">{{ check.label }}</span>
            <span aria-hidden="true" class="grid h-8 w-8 shrink-0 place-items-center rounded-[10px] border-2 text-white" [class]="check.on() ? 'border-[#8a4a58] bg-[#8a4a58]' : 'border-azul bg-white'"><app-icon name="ok" [size]="18" [weight]="3" /></span>
          </button>
        }
        <p class="px-1 text-sm">Puedes leer los <a routerLink="/terminos" target="_blank" class="font-bold text-azul-texto underline">términos</a> y la <a routerLink="/privacidad" target="_blank" class="font-bold text-azul-texto underline">privacidad</a>.</p>
        @if (wrong()['terms']) { <p role="alert" class="px-1 text-sm text-red-700">{{ wrong()['terms'] }}</p> }
      </form>
      <div botones class="flex flex-col gap-2.5">
        <a routerLink="/entrar" class="secundario">Ya tengo cuenta</a>
        <button type="submit" form="registro" [disabled]="submission.busy()" class="principal">Crear cuenta</button>
      </div>
    </app-welcome>
  `,
})
export class RegisterPage extends AuthForm {
  protected readonly hand = inject(Hand);
  protected readonly invited = !!pendingInvitation.get();
  private readonly news = signal(false);
  private readonly terms = signal(false);
  protected readonly checks = [
    { label: 'Quiero recibir noticias por correo', on: this.news },
    { label: 'Acepto los términos y la privacidad', on: this.terms },
  ];

  protected async submit(event: Event): Promise<void> {
    const data = this.read(event, {
      username: problems.username, email: problems.email, password: problems.password,
      terms: () => (this.terms() ? '' : 'Tienes que aceptarlos para crear la cuenta.'),
    });
    if (!data) return;
    await this.submission.run(async () => {
      await this.session.register({ username: data['username'], email: data['email'], password: data['password'], acceptedTerms: true, acceptsNews: this.news() });
      await this.router.navigateByUrl('/registro/codigo');
    });
  }
}
