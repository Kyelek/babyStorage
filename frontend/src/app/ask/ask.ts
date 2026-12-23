import { Component, computed, DestroyRef, effect, ElementRef, inject, input, output, signal, untracked } from '@angular/core';
import { Hand } from '../core/hand';
import { Submission } from '../core/submission';
import { Icon, IconName } from './icon';
import { Option, Question } from './question';

/** Lo que tarda en admitir toques una pregunta nueva: un doble toque no la contesta sin querer. */
const SETTLE_MS = 300;
const HOLD_MS = 450;
const REPEAT_MS = 110;

const COLORS: Partial<Record<IconName, string>> = {
  tomas: 'bg-[#f9dde1]', sueno: 'bg-[#cfe2ee]', panales: 'bg-[#fbeed8]', citas: 'bg-[#d9e9f4]', peso: 'bg-[#f4e1e6]',
  ok: 'bg-[#f9dde1] text-[#8a4a58]',
};

/**
 * Una pregunta por pantalla, para usarla con una sola mano. Arriba se lee y abajo se toca:
 * las respuestas salen siempre en el mismo sitio, del borde de la mano que se ha elegido.
 */
@Component({
  selector: 'app-ask',
  imports: [Icon],
  template: `
    <div class="mx-auto flex h-dvh max-w-[480px] flex-col overflow-hidden">
      <header class="shrink-0 px-5 pt-5">
        <p class="truncate font-titulo text-2xl font-extrabold leading-tight text-[#b5616e]">{{ view().title }}</p>
        @if (trail().length) {
          <p class="truncate text-[15px] font-semibold text-[#5f5866]">{{ trail().join('  ·  ') }}</p>
        }
      </header>

      <div class="flex min-h-0 flex-1 flex-col overflow-y-auto px-4 pt-3" data-arriba>
        <ng-content />
        @if (ready()) {
          @if (view().rows; as rows) {
            <ul class="flex flex-col gap-1.5 pb-2">
              @for (row of rows; track row.id) {
                <li>
                  <button type="button" [attr.aria-current]="row.on || null" [disabled]="!row.pick" (click)="row.pick?.()"
                    class="flex min-h-[52px] w-full items-center gap-3 rounded-2xl border-2 px-3.5 py-1 text-left leading-snug"
                    [class]="row.on ? 'border-azul-fuerte bg-[#cfe2ee]' : 'border-[#f4d3d6] bg-white'">
                    @if (row.photo) {
                      <img [src]="row.photo" alt="" class="h-10 w-10 shrink-0 rounded-lg object-cover">
                    }
                    <span class="flex min-w-0 flex-col"><b class="break-words">{{ row.title }}</b>
                      @if (row.detail) { <span class="text-sm text-[#5f5866]">{{ row.detail }}</span> }
                    </span>
                  </button>
                </li>
              }
            </ul>
          }
          @if (view().icon || view().value || view().item || view().logo || view().image) {
            <div class="flex flex-1 flex-col items-center justify-center py-2">
              @if (view().logo) {
                <p aria-label="Mi bebé y yo" class="mb-2.5 text-center font-titulo text-[44px] font-extrabold leading-none">
                  <span aria-hidden="true"><span class="text-rosa-fuerte">Mi</span>&ngsp;<span class="text-azul-fuerte">bebé y</span>&ngsp;<span class="text-rosa-fuerte">yo</span></span>
                </p>
                <img src="bebe.png" alt="" width="250" height="181" class="h-auto w-[256px] max-w-full rounded-[28px] border-[5px] border-azul bg-white px-4 py-2.5 shadow-[inset_0_0_0_4px_#f8dcdf]">
              } @else if (view().image) {
                <img [src]="view().image" alt="Foto del artículo" class="max-h-64 rounded-[28px]">
              } @else if (view().value) {
                <p aria-live="polite" class="text-center font-titulo font-extrabold leading-tight text-[#8a4a58]"
                  [class]="view().value!.length > 9 ? 'text-[34px]' : 'text-[60px]'">{{ view().value }}</p>
              } @else if (view().item) {
                <div class="w-full">
                  <p class="mb-1.5 font-semibold text-[#5f5866]">{{ view().left }}</p>
                  <span aria-hidden="true" class="block h-2.5 overflow-hidden rounded-full bg-[#f8dcdf]">
                    <span class="block h-2.5 rounded-full bg-[#8a4a58]" [style.width.%]="view().progress ?? 0"></span>
                  </span>
                  <p class="mt-5 break-words rounded-[28px] border-[5px] border-azul bg-white px-5 py-8 text-center font-titulo text-[30px] font-extrabold leading-tight text-[#8a4a58] shadow-[inset_0_0_0_4px_#f8dcdf]">{{ view().item }}</p>
                </div>
              } @else if (view().icon; as icon) {
                <span class="grid h-[min(150px,18dvh)] w-[min(150px,18dvh)] place-items-center rounded-full" [class]="color()">
                  <app-icon [name]="icon" [size]="72" [weight]="1.4" />
                </span>
              }
            </div>
          }
        }
      </div>

      <div class="shrink-0 px-5 pb-3 pt-2" [class.text-right]="!hand.left()">
        @if (ready()) {
          <h1 tabindex="-1" class="break-words font-titulo text-[28px] font-extrabold leading-tight outline-none [text-wrap:balance]">{{ view().question }}</h1>
          @if (view().note) {
            <p class="mt-1 text-[#5f5866]">{{ view().note }}</p>
          }
        } @else if (!submission()?.error()) {
          <p role="status" class="text-[#5f5866]">Cargando…</p>
        }
        @if (submission()?.error() || problem()) {
          <p role="alert" class="mt-1 font-semibold text-red-700">{{ problem() || submission()?.error() }}</p>
        }
        @if (notice()) {
          <p role="status" class="mt-1 font-semibold text-azul-texto">{{ notice() }}</p>
        }
        @if (submission()?.slow()) {
          <p role="status" class="mt-1 text-azul-texto">El servidor se está despertando, puede tardar un minuto.</p>
        }
      </div>

      <div class="flex shrink-0 flex-col gap-2.5" [class]="hand.left() ? 'items-start' : 'items-end'">
        @if (ready()) {
          <ng-content select="[opciones]" />
          @if (view().field; as field) {
            <form (submit)="submit($event)" class="w-[300px]" novalidate>
              @if (field.username) {
                <input type="text" autocomplete="username" [value]="field.username" readonly tabindex="-1" aria-hidden="true" class="sr-only">
              }
              <input [attr.aria-label]="view().question" [type]="field.type ?? 'text'" [value]="field.value" [placeholder]="field.placeholder"
                [attr.autocomplete]="field.autocomplete ?? 'off'" [attr.inputmode]="field.inputmode" [attr.maxlength]="field.max"
                (input)="field.set($any($event.target).value)" enterkeyhint="go"
                class="h-[76px] w-full border-2 border-azul bg-white px-7 text-[17px] outline-none focus:border-[#8a4a58]" [class]="edge()">
            </form>
          }
          @if (view().value && view().less) {
            <div class="flex w-[300px] gap-1 overflow-hidden" [class]="edge()">
              @for (side of ['Menos', 'Más']; track side) {
                <button type="button" [attr.aria-label]="side" [disabled]="submission()?.busy()"
                  (click)="step(side)" (pointerdown)="hold(side)" (pointerup)="release()" (pointerleave)="release()" (pointercancel)="release()"
                  (contextmenu)="$event.preventDefault()"
                  class="flex-1 touch-manipulation select-none bg-[#cfe2ee] text-[40px] font-bold leading-none active:bg-azul" [class]="height">{{ side === 'Más' ? '+' : '−' }}</button>
              }
            </div>
          }
          @for (option of view().options; track option.label; let last = $last) {
            <button type="button" (click)="option.act()" [disabled]="!settled() || submission()?.busy()"
              class="w-[300px] touch-manipulation border-2 px-6 text-[22px] font-bold leading-tight"
              [class]="look(option, last)">{{ option.label }}</button>
          }
        } @else if (submission()?.error()) {
          <button type="button" (click)="retry.emit()" class="w-[300px] border-2 border-[#8a4a58] bg-[#8a4a58] text-[22px] font-bold text-white" [class]="edge() + ' ' + height">Reintentar</button>
        }
      </div>

      <div class="flex h-[92px] shrink-0 items-start px-4 pt-3.5" [class.justify-end]="!hand.left()">
        <ng-content select="[esquina]" />
        @if (canBack()) {
          <button type="button" (click)="back.emit()" [disabled]="submission()?.busy()" aria-label="Volver" class="grid h-[60px] w-[60px] place-items-center rounded-full bg-[#e6f0f7]">
            <app-icon name="volver" [size]="26" [weight]="2" />
          </button>
        }
      </div>
    </div>
  `,
  host: { class: 'block' },
})
export class Ask {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly hand = inject(Hand);
  readonly view = input.required<Question>();
  readonly trail = input<string[]>([]);
  readonly submission = input<Submission>();
  /** Un dato sin rellenar o que no vale. */
  readonly problem = input('');
  readonly notice = input('');
  readonly ready = input(true);
  readonly canBack = input(true);
  readonly back = output();
  readonly retry = output();

  protected readonly height = 'h-[min(96px,12dvh)] min-h-[60px]';
  protected readonly settled = signal(false);
  protected readonly edge = computed(() => (this.hand.left() ? 'rounded-r-[48px]' : 'rounded-l-[48px]'));
  protected readonly color = computed(() => COLORS[this.view().icon!] ?? 'bg-[#e6f0f7]');
  private readonly key = computed(() => `${this.view().title}|${this.view().question}|${this.view().item ?? ''}`);
  private timer?: ReturnType<typeof setTimeout>;
  private held = false;

  constructor() {
    let settling: ReturnType<typeof setTimeout>;
    effect(() => {
      this.key();
      if (!this.ready()) return;
      untracked(() => this.settled.set(false));
      clearTimeout(settling);
      settling = setTimeout(() => {
        this.settled.set(true);
        this.focus();
      }, SETTLE_MS);
    });
    // La fila elegida, siempre a la vista
    effect(() => {
      if (this.view().rows) setTimeout(() => this.element.querySelector('[aria-current=true]')?.scrollIntoView?.({ block: 'nearest' }));
    });
    inject(DestroyRef).onDestroy(() => {
      clearTimeout(settling);
      this.release();
    });
  }

  protected look(option: Option, last: boolean): string {
    const main = last && !this.view().equal && !option.danger;
    const color = main ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : `border-azul bg-white ${option.danger ? 'text-red-700' : 'text-tinta'}`;
    return `${this.edge()} ${this.height} ${color}`;
  }

  /** Aceptar en el teclado equivale a la respuesta destacada. */
  protected submit(event: Event): void {
    event.preventDefault();
    if (!this.submission()?.busy()) this.view().options.at(-1)?.act();
  }

  protected step(side: string): void {
    // Al soltar después de mantener pulsado también llega un clic
    if (this.held) this.held = false;
    else this.change(side);
  }

  protected hold(side: string): void {
    this.held = false;
    const repeat = () => {
      this.held = true;
      this.change(side);
      this.timer = setTimeout(repeat, REPEAT_MS);
    };
    this.release();
    this.timer = setTimeout(repeat, HOLD_MS);
  }

  protected release(): void {
    clearTimeout(this.timer);
  }

  private change(side: string): void {
    if (side === 'Más') this.view().more?.();
    else this.view().less?.();
  }

  /** Con un lector de pantalla se oye la pregunta nueva; con un campo, se puede escribir ya. */
  private focus(): void {
    const target = this.element.querySelector<HTMLElement>('form input:not([readonly])') ?? this.element.querySelector<HTMLElement>('h1');
    target?.focus({ preventScroll: true });
  }
}
