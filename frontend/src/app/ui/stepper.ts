import { Component, DestroyRef, inject, input, output } from '@angular/core';
import { Hand } from '../core/hand';

const HOLD_MS = 450;
const REPEAT_MS = 110;

/** Un valor que se ajusta: se lee a un lado y los dos botones, juntos, quedan del lado de la mano. */
@Component({
  selector: 'app-stepper',
  template: `
    <div class="flex items-center justify-between gap-2" [class.flex-row-reverse]="hand.left()">
      <p class="min-w-0 leading-tight"><span class="gris block text-sm">{{ label() }}</span>
        <span aria-live="polite" class="block font-titulo font-extrabold leading-tight text-[#8a4a58]" [class]="value().length > 9 ? 'text-lg' : 'text-[23px]'">{{ value() }}</span></p>
      <div class="flex shrink-0 gap-1.5">
        @for (by of [-1, 1]; track by) {
          <button type="button" [attr.aria-label]="label() + ': ' + names()[by < 0 ? 0 : 1].toLowerCase()"
            (click)="click(by)" (pointerdown)="hold(by)" (pointerup)="release()" (pointerleave)="release()" (pointercancel)="release()"
            (contextmenu)="$event.preventDefault()"
            class="h-[54px] w-[74px] touch-manipulation select-none rounded-full bg-white font-bold active:bg-[#e6f0f7]"
            [class]="words() ? 'text-[15px]' : 'text-[28px] leading-none'">{{ words() ? names()[by < 0 ? 0 : 1] : by < 0 ? '−' : '+' }}</button>
        }
      </div>
    </div>
  `,
  host: { class: 'block' },
})
export class Stepper {
  protected readonly hand = inject(Hand);
  readonly label = input.required<string>();
  readonly value = input.required<string>();
  readonly names = input<[string, string]>(['Menos', 'Más']);
  /** Escribe los nombres en los botones, en vez de − y +. */
  readonly words = input(false);
  /** −1 o 1. Al mantener pulsado, se repite. */
  readonly step = output<number>();
  private timer?: ReturnType<typeof setTimeout>;
  private held = false;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.release());
  }

  protected click(by: number): void {
    // Al soltar después de mantener pulsado también llega un clic
    if (this.held) this.held = false;
    else this.step.emit(by);
  }

  protected hold(by: number): void {
    this.release();
    this.held = false;
    const repeat = () => {
      this.held = true;
      this.step.emit(by);
      this.timer = setTimeout(repeat, REPEAT_MS);
    };
    this.timer = setTimeout(repeat, HOLD_MS);
  }

  protected release(): void {
    clearTimeout(this.timer);
  }
}
