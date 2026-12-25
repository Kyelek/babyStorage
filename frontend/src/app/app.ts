import { Component, inject } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { FamilyApi } from './core/family';
import { Live } from './core/live';
import { SectionMenu } from './ui/section-menu';

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, SectionMenu],
  template: '<router-outlet /><app-section-menu />',
})
export class App {
  constructor() {
    const family = inject(FamilyApi);
    // La otra persona ha dejado de compartir, o esta cuenta ha aceptado en otro dispositivo
    inject(Live).on('moved', () => family.restart());
  }
}
