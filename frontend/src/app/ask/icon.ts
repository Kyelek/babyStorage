import { Component, input } from '@angular/core';

export type IconName = 'tomas' | 'sueno' | 'panales' | 'cosas' | 'peso' | 'citas' | 'ok' | 'ajustes' | 'volver';

@Component({
  selector: 'app-icon',
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 24 24" fill="none" stroke="currentColor" [attr.stroke-width]="weight()"
      stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      @switch (name()) {
        @case ('tomas') { <path d="M10 2h4M10.5 2v3M13.5 2v3M9 7.5A2.5 2.5 0 0 1 11.5 5h1A2.5 2.5 0 0 1 15 7.5V20a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" /><path d="M9 12h3M9 15.5h3" /> }
        @case ('sueno') { <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /><path d="M15 3h4l-4 4h4" /> }
        @case ('panales') { <path d="M3 7h18v3a9 9 0 0 1-18 0z" /><path d="M8 12.5a4 4 0 0 0 8 0" /> }
        @case ('cosas') { <rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" /> }
        @case ('peso') { <rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8.5 10a4 4 0 0 1 7 0M12 10l1.5-2" /> }
        @case ('citas') { <rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M12 10.5v6M9 13.5h6" /> }
        @case ('ok') { <path d="M5 12.5l4.5 4.5L19 7.5" /> }
        @case ('ajustes') { <path d="M4 7h16M4 12h16M4 17h16" /> }
        @case ('volver') { <path d="M15 5l-7 7 7 7" /> }
      }
    </svg>
  `,
  host: { class: 'block' },
})
export class Icon {
  readonly name = input.required<IconName>();
  readonly size = input(24);
  readonly weight = input(1.7);
}
