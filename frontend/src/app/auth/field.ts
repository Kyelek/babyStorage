import { Component, input } from '@angular/core';

/** Un campo con su nombre encima y lo que falla debajo. */
@Component({
  selector: 'app-field',
  template: `
    <label class="flex flex-col gap-0.5 text-sm font-bold">{{ label() }}
      <input [name]="name()" [type]="type()" [placeholder]="placeholder()" [attr.autocomplete]="autocomplete()" [attr.inputmode]="inputmode()"
        [attr.aria-invalid]="!!problem()" class="campo" [class.border-red-700]="problem()">
    </label>
    @if (problem()) { <p role="alert" class="mt-0.5 px-4 text-sm text-red-700">{{ problem() }}</p> }
  `,
  host: { class: 'block' },
})
export class Field {
  readonly label = input.required<string>();
  readonly name = input.required<string>();
  readonly type = input('text');
  readonly placeholder = input('');
  readonly autocomplete = input('off');
  readonly inputmode = input<string>();
  readonly problem = input<string>();
}
