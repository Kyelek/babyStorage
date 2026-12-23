import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { dayText } from '../core/diary';
import { Family, FamilyApi, Member } from '../core/family';
import { Live } from '../core/live';
import { Submission } from '../core/submission';
import { Screen } from '../screen';

/** Con quién se comparte, invitar y dejar de compartir. */
@Component({
  selector: 'app-family',
  imports: [Screen],
  template: `
    <app-screen heading="Compartir" back="/mas" [submission]="submission" [ready]="!!family()" (retry)="load()">
      @if (family(); as f) {
        <section class="flex flex-col gap-1 rounded-[20px] border border-[#f4d3d6] bg-white p-4">
          <h2 class="font-titulo text-xl font-extrabold">{{ alone() ? 'De momento solo estás tú' : 'Compartís el bebé' }}</h2>
          <ul>
            @for (member of f.members; track member.id) {
              <li class="flex min-h-12 items-center justify-between gap-3 border-t border-[#f4d3d6] first:border-t-0">
                <span class="min-w-0 truncate font-semibold">{{ member.username }}{{ member.you ? ' (tú)' : '' }}</span>
                @if (!member.you && me()?.owner) {
                  <button type="button" (click)="remove(member)" [disabled]="submission.busy()" class="min-h-11 shrink-0 text-sm font-bold text-red-700">
                    {{ removing() ? 'Confirmar: quitar' : 'Quitar' }}
                  </button>
                }
              </li>
            }
          </ul>
          @if (removing()) {
            <p role="status" class="text-sm text-[#5f5866]">Dejará de ver el bebé y empezará de cero. Todo lo apuntado se queda contigo.</p>
          }
        </section>

        @if (alone()) {
          <section class="flex flex-col gap-3 rounded-[20px] border-[5px] border-azul bg-white p-4 shadow-[inset_0_0_0_4px_#f8dcdf]">
            <p>Invita a otra persona y veréis lo mismo: inventario, tomas, sueño, pañales, peso y citas. Lo que apunte una aparece al momento en la otra.</p>
            @if (link()) {
              <p class="break-all rounded-2xl bg-[#e6f0f7] p-3 text-sm">{{ link() }}</p>
              <p class="text-sm text-[#5f5866]">Mándaselo solo a esa persona: sirve una vez y caduca a los 7 días.</p>
              @if (canShare) {
                <button type="button" (click)="share()" [class]="primary">Enviar el enlace</button>
                <button type="button" (click)="copy()" class="min-h-11 font-bold text-azul-texto">Copiar</button>
              } @else {
                <button type="button" (click)="copy()" [class]="primary">Copiar el enlace</button>
              }
              @if (notice()) {
                <p role="status" class="text-center text-sm text-azul-texto">{{ notice() }}</p>
              }
            } @else {
              @if (f.invitationExpiresAt; as expires) {
                <p class="text-sm text-[#5f5866]">Hay una invitación sin aceptar que caduca el {{ day(expires) }}. Si creas otra, la anterior deja de servir.</p>
              }
              <button type="button" (click)="invite()" [disabled]="submission.busy()" [class]="primary">
                {{ f.invitationExpiresAt ? 'Crear otro enlace' : 'Crear enlace de invitación' }}
              </button>
            }
            @if (link() || f.invitationExpiresAt) {
              <button type="button" (click)="cancel()" [disabled]="submission.busy()" class="min-h-11 font-bold text-red-700">Anular la invitación</button>
            }
          </section>
        } @else {
          @if (leaving()) {
            <p role="status" class="text-center text-sm">Empezarás de cero. Todo lo apuntado, también lo tuyo, se queda con la otra persona.</p>
          }
          <button type="button" (click)="leave()" [disabled]="submission.busy()" class="min-h-11 font-bold text-red-700">
            {{ leaving() ? 'Confirmar: dejar de compartir' : 'Dejar de compartir' }}
          </button>
        }
        <p class="text-center text-sm text-[#5f5866]">Las fotos no se comparten: se quedan en el dispositivo de cada persona.</p>
      }
    </app-screen>
  `,
})
export class FamilyPage implements OnInit {
  private readonly api = inject(FamilyApi);
  protected readonly submission = new Submission();
  protected readonly primary = 'min-h-[50px] rounded-full bg-[#8a4a58] text-lg font-bold text-white disabled:opacity-60';
  protected readonly canShare = !!navigator.share;
  protected readonly family = signal<Family | null>(null);
  protected readonly link = signal('');
  protected readonly notice = signal('');
  protected readonly removing = signal(false);
  protected readonly leaving = signal(false);
  protected readonly day = dayText;

  protected readonly me = computed(() => this.family()?.members.find((m) => m.you));
  protected readonly alone = computed(() => this.family()?.members.length === 1);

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

  invite(): Promise<void> {
    return this.submission.run(async () => {
      const link = await this.api.invite();
      await this.refresh();
      this.link.set(link);
      this.notice.set('');
    });
  }

  cancel(): Promise<void> {
    return this.submission.run(async () => {
      await this.api.cancelInvitation();
      await this.refresh();
    });
  }

  async share(): Promise<void> {
    try {
      await navigator.share({ title: 'Mi bebé y yo', text: 'Únete para que apuntemos juntos las cosas del bebé:', url: this.link() });
    } catch (error) {
      // Cerrar el menú de compartir no es un fallo
      if ((error as Error).name !== 'AbortError') this.notice.set('No se ha podido compartir. Copia el enlace.');
    }
  }

  async copy(): Promise<void> {
    try {
      await navigator.clipboard.writeText(this.link());
      this.notice.set('Enlace copiado. Pégalo donde quieras.');
    } catch {
      this.notice.set('No se ha podido copiar. Selecciona el enlace y cópialo a mano.');
    }
  }

  async remove(member: Member): Promise<void> {
    if (!this.removing()) {
      this.removing.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.api.remove(member.id);
      this.removing.set(false);
      await this.refresh();
    });
  }

  async leave(): Promise<void> {
    if (!this.leaving()) {
      this.leaving.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.api.leave();
      await this.api.restart();
    });
  }
}
