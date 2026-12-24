import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { dayText } from '../core/diary';
import { Family, FamilyApi } from '../core/family';
import { Live } from '../core/live';
import { copyText, shareText } from '../core/share';
import { Submission } from '../core/submission';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';

/** Con quién se comparte, invitar y dejar de compartir. */
@Component({
  selector: 'app-family',
  imports: [RouterLink, Sheet, Icon],
  template: `
    <app-sheet active="mas" heading="Compartir" [submission]="submission" [notice]="notice()" [ready]="!!family()" (retry)="load()">
      <section class="marco">
        <p class="font-titulo text-[28px] font-extrabold leading-tight text-[#8a4a58]">{{ other() ? 'Sois dos' : 'De momento solo tú' }}</p>
        <p class="gris mt-1 text-[15px] leading-snug">{{ other() ? 'Lo que apunta una persona aparece al momento en la otra.' : 'Invita a otra persona y veréis lo mismo, al momento.' }}</p>
      </section>
      @for (member of family()?.members; track member.id) {
        <div class="tarjeta flex items-center gap-3">
          <span class="grid h-11 w-11 shrink-0 place-items-center rounded-[14px]" [class]="member.you ? 'bg-[#f9dde1]' : 'bg-[#cfe2ee]'"><app-icon name="persona" /></span>
          <span class="min-w-0 break-words leading-snug"><b class="block">{{ member.username }}</b><span class="gris text-sm">{{ member.you ? 'Tú' : 'Compartís el bebé' }}</span></span>
        </div>
      }
      @if (link()) {
        <section class="tarjeta">
          <h2 class="font-titulo text-xl font-extrabold">El enlace</h2>
          <p class="gris text-sm">Mándaselo solo a esa persona: sirve una vez y caduca a los 7 días.</p>
          <p class="mt-2 select-all break-all rounded-xl bg-[#e6f0f7] p-2.5 text-sm">{{ link() }}</p>
        </section>
      } @else if (expires(); as date) {
        <p class="rounded-[18px] bg-[#fbeed8] px-3.5 py-3">Hay una invitación sin aceptar. Caduca: {{ day(date).toLowerCase() }}. Si creas otra, esa deja de servir.</p>
      }
      <p class="gris mx-0.5 text-sm">Las fotos no se comparten: se quedan en el dispositivo de cada persona.</p>

      <div opciones class="contents">
        @if (other(); as member) {
          @if (confirming()) {
            <p class="rounded-[18px] bg-[#fbeed8] px-3.5 py-3 text-[15px] leading-snug">{{ owner() ? 'Dejará de ver el bebé y empezará de cero. Todo lo apuntado se queda contigo.' : 'Empezarás de cero. Todo lo apuntado, también lo tuyo, se queda con la otra persona.' }}</p>
            <button type="button" (click)="stop(member.id)" [disabled]="submission.busy()" class="secundario text-red-700">{{ owner() ? 'Sí, quitar' : 'Sí, dejarlo' }}</button>
            <button type="button" (click)="confirming.set(false)" class="principal">No, volver</button>
          } @else {
            <button type="button" (click)="confirming.set(true)" class="secundario text-red-700">{{ owner() ? 'Quitar a ' + member.username : 'Dejar de compartir' }}</button>
            <a routerLink="/mas" class="principal">Listo</a>
          }
        } @else if (link()) {
          <button type="button" (click)="cancel()" [disabled]="submission.busy()" class="secundario text-red-700">Anular la invitación</button>
          @if (canShare) {
            <button type="button" (click)="copy()" class="secundario">Copiar el enlace</button>
            <button type="button" (click)="share()" class="principal">Enviar el enlace</button>
          } @else {
            <button type="button" (click)="copy()" class="principal">Copiar el enlace</button>
          }
        } @else {
          @if (expires()) { <button type="button" (click)="cancel()" [disabled]="submission.busy()" class="secundario text-red-700">Anular la invitación</button> }
          <button type="button" (click)="invite()" [disabled]="submission.busy()" class="principal">Invitar a otra persona</button>
        }
      </div>
    </app-sheet>
  `,
})
export class FamilyPage implements OnInit {
  private readonly api = inject(FamilyApi);
  protected readonly submission = new Submission();
  protected readonly family = signal<Family | null>(null);
  protected readonly link = signal('');
  protected readonly notice = signal('');
  protected readonly confirming = signal(false);
  protected readonly canShare = 'share' in navigator;
  protected readonly day = dayText;

  protected readonly owner = computed(() => !!this.family()?.members.find((m) => m.you)?.owner);
  protected readonly other = computed(() => this.family()?.members.find((m) => !m.you));
  protected readonly expires = computed(() => this.family()?.invitationExpiresAt);

  constructor() {
    inject(Live).on('family', () => this.refresh());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(() => this.refresh());
  }

  private async refresh(): Promise<void> {
    const family = await this.api.find();
    this.family.set(family);
    if (!family.invitationExpiresAt) this.link.set('');
  }

  protected invite(): Promise<void> {
    return this.submission.run(async () => {
      const link = await this.api.invite();
      await this.refresh();
      this.link.set(link);
    });
  }

  protected cancel(): Promise<void> {
    return this.submission.run(async () => {
      await this.api.cancelInvitation();
      this.notice.set('');
      await this.refresh();
    });
  }

  protected async share(): Promise<void> {
    this.notice.set(await shareText({ title: 'Mi bebé y yo', text: 'Únete para que apuntemos juntos las cosas del bebé:', url: this.link() }));
  }

  protected async copy(): Promise<void> {
    this.notice.set(await copyText(this.link()));
  }

  protected stop(member: number): Promise<void> {
    return this.submission.run(async () => {
      if (this.owner()) {
        await this.api.remove(member);
        this.confirming.set(false);
        await this.refresh();
      } else {
        await this.api.leave();
        await this.api.restart();
      }
    });
  }
}
