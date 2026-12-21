import { Component, input } from '@angular/core';
import { Submission } from '../core/submission';

/** El título, la tarjeta con el bebé y los avisos comunes a las pantallas de acceso. */
@Component({
  selector: 'app-auth-card',
  template: `
    <main class="adorno flex min-h-dvh items-center justify-center p-4">
      <div class="w-full max-w-[390px]">
        <h1 aria-label="Mi bebé y yo" class="mb-3 text-center font-titulo text-[52px] font-extrabold leading-[0.95]">
          <span aria-hidden="true">
            <span class="text-rosa-fuerte">Mi</span>&ngsp;<span class="text-azul-fuerte">b</span><span class="text-rosa-fuerte">e</span><span class="text-azul-fuerte">b</span><span class="text-rosa-fuerte">é</span><br>
            <span class="text-azul-fuerte">y</span>&ngsp;<span class="text-rosa-fuerte">yo</span>
          </span>
        </h1>
        <div class="rounded-[28px] border-[6px] border-azul bg-white px-[18px] py-3.5 shadow-[inset_0_0_0_5px_#f8dcdf]">
          <img src="bebe.png" alt="Bebé disfrazado de dinosaurio dormido en una nube" width="250" height="181" class="mx-auto mb-2 h-auto w-[250px] max-w-full">
          <ng-content />
          @if (submission().error()) {
            <p role="alert" class="mt-2 text-center text-sm text-red-700">{{ submission().error() }}</p>
          }
          @if (submission().slow()) {
            <p role="status" class="mt-2 text-center text-sm text-azul-texto">El servidor se está despertando, puede tardar un minuto.</p>
          }
        </div>
      </div>
    </main>
  `,
  styles: `
    .adorno {
      background:
        radial-gradient(circle at 0 0, #d9e9f4 0 90px, transparent 91px),
        radial-gradient(circle at 100% 0, #fbdfe2 0 110px, transparent 111px),
        radial-gradient(circle at 0 100%, #fbdfe2 0 120px, transparent 121px),
        radial-gradient(circle at 100% 100%, #d9e9f4 0 100px, transparent 101px);
    }
  `,
})
export class AuthCard {
  readonly submission = input.required<Submission>();
}
