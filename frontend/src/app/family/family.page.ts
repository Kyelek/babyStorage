import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Option, Question } from '../ask/question';
import { dayText } from '../core/diary';
import { Family, FamilyApi } from '../core/family';
import { Live } from '../core/live';
import { copyText, shareText } from '../core/share';
import { Submission } from '../core/submission';

/** Con quién se comparte, invitar y dejar de compartir. */
@Component({
  selector: 'app-family',
  imports: [Ask],
  template: `
    <app-ask [view]="view()" [submission]="submission" [notice]="notice()" [ready]="!!family()" (back)="back()" (retry)="load()">
      @if (link() && flow.step() === 'enlace') {
        <p class="select-all break-all rounded-2xl bg-[#e6f0f7] p-3 text-sm">{{ link() }}</p>
      }
    </app-ask>
  `,
})
export class FamilyPage implements OnInit {
  private readonly api = inject(FamilyApi);
  protected readonly submission = new Submission();
  protected readonly family = signal<Family | null>(null);
  protected readonly link = signal('');
  protected readonly notice = signal('');
  private readonly canShare = 'share' in navigator;
  protected readonly flow = new Flow('inicio', {}, () => '/ajustes');

  private readonly me = computed(() => this.family()?.members.find((m) => m.you));
  private readonly other = computed(() => this.family()?.members.find((m) => !m.you));

  constructor() {
    inject(Live).on('family', () => this.refresh());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(() => this.refresh());
  }

  protected back(): void {
    this.notice.set('');
    this.flow.back();
  }

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const title = 'Compartir';
    const other = this.other();
    const owner = !!this.me()?.owner;
    const expires = this.family()?.invitationExpiresAt;
    const cancel: Option = { label: 'Anular la invitación', danger: true, act: () => this.cancel() };

    if (other && flow.step() === 'dejar') {
      return {
        title, icon: 'ajustes', question: owner ? `¿Seguro que quitas a ${other.username}?` : '¿Seguro que dejas de compartir?',
        note: owner
          ? 'Dejará de ver el bebé y empezará de cero. Todo lo apuntado se queda contigo.'
          : 'Empezarás de cero. Todo lo apuntado, también lo tuyo, se queda con la otra persona.',
        options: [
          { label: owner ? 'Sí, quitar' : 'Sí, dejarlo', danger: true, act: () => (owner ? this.remove(other.id) : this.leave()) },
          { label: 'No, volver', act: () => flow.back() },
        ],
      };
    }
    if (other) {
      return {
        title, icon: 'ok', question: `Compartes el bebé con ${other.username}`, note: 'Lo que apunta una persona aparece al momento en la otra.',
        options: [{ label: owner ? `Quitar a ${other.username}` : 'Dejar de compartir', danger: true, act: () => flow.go('dejar') }, { label: 'Listo', act: () => flow.leave('/inicio') }],
      };
    }
    if (this.link() && flow.step() === 'enlace') {
      return {
        title, question: '¿Cómo se lo mandas?', note: 'Solo a esa persona: sirve una vez y caduca a los 7 días.',
        options: [cancel, { label: 'Copiar', act: () => this.copy() }, ...(this.canShare ? [{ label: 'Enviar el enlace', act: () => this.share() }] : [])],
      };
    }
    return {
      title, icon: 'ok', question: expires ? '¿Creamos otro enlace?' : '¿Invitamos a otra persona?',
      note: expires
        ? `Hay una invitación sin aceptar que caduca: ${dayText(expires).toLowerCase()}. Si creas otra, esa deja de servir.`
        : 'Veréis y apuntaréis lo mismo. Las fotos no se comparten.',
      options: [expires ? cancel : { label: 'Ahora no', act: () => flow.back() }, { label: 'Sí, crear enlace', act: () => this.invite() }],
    };
  });

  private async refresh(): Promise<void> {
    const family = await this.api.find();
    this.family.set(family);
    if (!family.invitationExpiresAt) this.link.set('');
  }

  private invite(): Promise<void> {
    return this.submission.run(async () => {
      const link = await this.api.invite();
      await this.refresh();
      this.link.set(link);
      this.flow.go('enlace');
    });
  }

  private cancel(): Promise<void> {
    return this.submission.run(async () => {
      await this.api.cancelInvitation();
      await this.refresh();
      this.notice.set('');
      await this.flow.reset('inicio');
    });
  }

  private async share(): Promise<void> {
    this.notice.set(await shareText({ title: 'Mi bebé y yo', text: 'Únete para que apuntemos juntos las cosas del bebé:', url: this.link() }));
  }

  private async copy(): Promise<void> {
    this.notice.set(await copyText(this.link()));
  }

  private remove(member: number): Promise<void> {
    return this.submission.run(async () => {
      await this.api.remove(member);
      await this.refresh();
      await this.flow.reset('inicio');
    });
  }

  private leave(): Promise<void> {
    return this.submission.run(async () => {
      await this.api.leave();
      await this.api.restart();
    });
  }
}
