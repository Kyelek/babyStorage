import { Component, computed, inject, input, output } from '@angular/core';
import { Hand } from '../core/hand';

export interface Choice<T> {
  value: T;
  label: string;
}

/** Elegir una opción entre varias a la vista. La primera queda del lado de la mano. */
@Component({
  selector: 'app-choice',
  template: `
    <div role="radiogroup" [attr.aria-label]="label()" class="grid gap-1.5" [style.direction]="hand.left() ? 'ltr' : 'rtl'"
      [style.grid-template-columns]="'repeat(' + columns() + ', minmax(0, 1fr))'">
      @for (option of options(); track option.value) {
        <button type="button" role="radio" [attr.aria-checked]="option.value === value()" (click)="pick.emit(option.value)"
          class="min-h-[50px] touch-manipulation break-words rounded-full border-2 px-0.5 font-bold leading-none"
          [class]="look(option.value === value())" style="direction: ltr">{{ option.label }}</button>
      }
    </div>
  `,
  host: { class: 'block' },
})
export class ChoiceGroup<T> {
  protected readonly hand = inject(Hand);
  readonly label = input.required<string>();
  readonly options = input.required<Choice<T>[]>();
  readonly value = input.required<T | null>();
  readonly columns = input(2);
  readonly pick = output<T>();
  private readonly size = computed(() => (this.columns() > 3 ? 'text-[12px] tracking-tight' : 'text-[15px]'));

  protected look(on: boolean): string {
    return `${this.size()} ${on ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : 'border-azul bg-white'}`;
  }
}
