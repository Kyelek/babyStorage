import { Component, input } from '@angular/core';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

export type Icon = 'user' | 'mail' | 'lock' | 'calendar';

/** Un campo redondeado con su icono y su error. */
@Component({
  selector: 'app-field',
  imports: [ReactiveFormsModule],
  template: `
    <label class="flex min-h-[46px] items-center gap-2.5 rounded-full border-2 border-azul bg-white px-4 focus-within:border-rosa-fuerte">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="#cfe2ee" stroke="#7f9fb5" stroke-width="1.6" aria-hidden="true">
        @switch (icon()) {
          @case ('user') { <circle cx="12" cy="8" r="4" /><path d="M4 21c0-5 4-7 8-7s8 2 8 7z" /> }
          @case ('mail') { <rect x="3" y="5" width="18" height="14" rx="2" /><path d="M3 7l9 7 9-7" fill="none" /> }
          @case ('calendar') { <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M3 10h18M8 3v4M16 3v4" fill="none" /> }
          @case ('lock') { <rect x="5" y="10" width="14" height="11" rx="2" /><path d="M8 10V7a4 4 0 0 1 8 0v3" fill="none" /> }
        }
      </svg>
      <input
        class="min-w-0 flex-1 border-0 bg-transparent outline-none"
        [type]="type()"
        [formControl]="control()"
        [attr.aria-label]="label()"
        [attr.aria-invalid]="showError()"
        [attr.autocomplete]="autocomplete()"
        [attr.inputmode]="inputmode()"
        [placeholder]="label()"
      >
    </label>
    @if (showError()) {
      <p class="mt-1 px-4 text-sm text-red-700">{{ error() }}</p>
    }
  `,
  host: { class: 'block' },
})
export class Field {
  readonly control = input.required<FormControl<string>>();
  readonly label = input.required<string>();
  readonly icon = input.required<Icon>();
  readonly error = input.required<string>();
  readonly type = input('text');
  readonly autocomplete = input('off');
  readonly inputmode = input('text');

  protected showError(): boolean {
    return this.control().touched && this.control().invalid;
  }
}
