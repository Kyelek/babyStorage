import { Component, computed, inject, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Question } from '../ask/question';
import { Exit } from '../core/exit';
import { SessionStore } from '../core/session.store';
import { Submission } from '../core/submission';

/** Borrar la cuenta, confirmándolo con la contraseña. */
@Component({
  selector: 'app-delete-account',
  imports: [Ask],
  template: `<app-ask [view]="view()" [submission]="submission" [problem]="problem()" (back)="flow.back()" />`,
})
export class DeleteAccountPage {
  private readonly session = inject(SessionStore);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  protected readonly flow = new Flow('seguro', { password: '' }, () => '/opciones');

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const { password } = flow.data();
    if (flow.step() === 'seguro') {
      return {
        title: 'Borrar mi cuenta', icon: 'ajustes', question: '¿Seguro que quieres borrarla?',
        note: 'Se borran para siempre tu cuenta, los datos del bebé, sus cosas, los apuntes, las citas y las fotos de este dispositivo. No se puede deshacer. Si compartes el bebé, la otra persona lo conserva.',
        options: [{ label: 'Sí, borrarla', danger: true, act: () => flow.go('clave') }, { label: 'No, volver', act: () => flow.back() }],
      };
    }
    return {
      title: 'Borrar mi cuenta', question: 'Escribe tu contraseña para confirmarlo', equal: true,
      field: {
        value: password, placeholder: 'Tu contraseña', type: 'password', autocomplete: 'current-password',
        username: this.session.account()?.username, set: (value) => flow.set({ password: value }),
      },
      options: [{ label: 'Borrar para siempre', danger: true, act: () => this.remove(password) }],
    };
  });

  private async remove(password: string): Promise<void> {
    this.problem.set(password ? '' : 'Escribe tu contraseña.');
    if (password) await this.submission.run(() => this.exit.deleteAccount(password));
  }
}
