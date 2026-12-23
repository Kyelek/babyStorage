import { Component, computed, inject, input } from '@angular/core';
import { Router } from '@angular/router';
import { Ask } from '../ask/ask';
import { IconName } from '../ask/icon';
import { Question } from '../ask/question';
import { Exit } from '../core/exit';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';

interface Menu {
  title: string;
  question: string;
  icon: IconName;
  back: string;
  options: { label: string; url: string; danger?: boolean }[];
}

const LOGOUT = 'salir';

/** Lo que no es de todos los días, a tres respuestas por pantalla. */
export const MENUS = {
  mas: {
    title: 'Más', question: '¿Qué necesitas?', icon: 'ajustes', back: '/inicio',
    options: [{ label: 'Ajustes', url: '/ajustes' }, { label: 'Su día a día', url: '/dia' }, { label: 'Sus cosas', url: '/cosas' }],
  },
  dia: {
    title: 'Su día a día', question: '¿Qué quieres mirar?', icon: 'citas', back: '/mas',
    options: [{ label: 'Lo apuntado', url: '/apuntes' }, { label: 'Citas del médico', url: '/citas' }, { label: 'Apuntar el peso', url: '/peso' }],
  },
  ajustes: {
    title: 'Ajustes', question: '¿Qué quieres ajustar?', icon: 'ajustes', back: '/mas',
    options: [{ label: 'Mi cuenta', url: '/cuenta' }, { label: 'Mi mano', url: '/mano' }, { label: 'Compartir', url: '/familia' }],
  },
  cuenta: {
    title: 'Mi cuenta', question: '¿Qué necesitas?', icon: 'ajustes', back: '/ajustes',
    options: [{ label: 'Otras opciones', url: '/opciones' }, { label: 'Datos del bebé', url: '/bebe' }, { label: 'Salir', url: LOGOUT }],
  },
  opciones: {
    title: 'Otras opciones', question: '¿Qué necesitas?', icon: 'ajustes', back: '/cuenta',
    options: [{ label: 'Borrar mi cuenta', url: '/borrar-cuenta', danger: true }, { label: 'Términos de uso', url: '/terminos' }, { label: 'Privacidad', url: '/privacidad' }],
  },
} satisfies Record<string, Menu>;

@Component({
  selector: 'app-menu',
  imports: [Ask],
  template: `<app-ask [view]="view()" [submission]="submission" (back)="go(menu().back)" />`,
})
export class MenuPage {
  private readonly router = inject(Router);
  private readonly exit = inject(Exit);
  private readonly session = inject(SessionStore);
  protected readonly submission = new Submission();
  /** Llega de la ruta. */
  readonly name = input.required<keyof typeof MENUS>();
  protected readonly menu = computed<Menu>(() => MENUS[this.name()]);
  protected readonly view = computed<Question>(() => {
    const { title, question, icon, options } = this.menu();
    return {
      title, question, icon,
      note: this.name() === 'cuenta' ? `Has entrado como ${this.session.account()?.username}.` : undefined,
      options: options.map(({ label, url, danger }) => ({ label, danger, act: () => this.go(url) })),
    };
  });

  protected go(url: string): Promise<unknown> {
    return url === LOGOUT ? this.submission.run(() => this.exit.logout()) : this.router.navigateByUrl(url);
  }
}
