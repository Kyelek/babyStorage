import { Component, input } from '@angular/core';
import { Submission } from '../core/submission';
import { SECTIONS } from './section-menu';

/** Las pantallas sin menú: entrar, crear la cuenta y lo que se pregunta la primera vez. */
@Component({
  selector: 'app-welcome',
  template: `
    <div class="mx-auto flex min-h-dvh max-w-[480px] flex-col">
      <div aria-hidden="true" class="flex h-3.5 shrink-0">
        @for (section of sections; track section.name) { <span class="flex-1" [class]="section.color"></span> }
      </div>
      <main class="flex flex-1 flex-col gap-2.5 px-5 pb-5 pt-4">
        <div class="flex flex-1 flex-col items-center justify-center gap-2.5 pb-1">
          @if (heading()) {
            <h1 class="w-full font-titulo text-[26px] font-extrabold leading-tight text-[#8a4a58]">{{ heading() }}</h1>
          } @else {
            <h1 aria-label="Mi bebé y yo" class="text-center font-titulo text-[46px] font-extrabold leading-none">
              <span aria-hidden="true"><span class="text-rosa-fuerte">Mi</span>&ngsp;<span class="text-azul-fuerte">bebé y</span>&ngsp;<span class="text-rosa-fuerte">yo</span></span>
            </h1>
          }
          @if (sub()) { <p class="gris w-full">{{ sub() }}</p> }
          <img src="bebe.png" alt="" width="250" height="181" class="marco h-auto w-auto max-w-full" [class]="heading() ? 'max-h-[16dvh]' : 'max-h-[26dvh]'">
        </div>
        <ng-content />
        @if (submission()?.error(); as error) { <p role="alert" class="px-1 font-semibold text-red-700">{{ error }}</p> }
        @if (submission()?.slow()) { <p role="status" class="px-1 text-azul-texto">El servidor se está despertando, puede tardar un minuto.</p> }
        <ng-content select="[botones]" />
      </main>
    </div>
  `,
  host: { class: 'block' },
})
export class Welcome {
  protected readonly sections = SECTIONS.filter((s) => s.name !== 'inicio');
  readonly heading = input('');
  readonly sub = input('');
  readonly submission = input<Submission>();
}
