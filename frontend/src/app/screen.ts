import { Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Submission } from './core/submission';

/** Una pantalla con su cabecera, el botón de volver y los avisos. El contenido sale cuando hay datos. */
@Component({
  selector: 'app-screen',
  imports: [RouterLink],
  template: `
    <header class="sticky top-0 z-10 border-b border-[#f4d3d6] bg-white">
      <div class="mx-auto flex h-[60px] max-w-[640px] items-center gap-3 px-3">
        <a [routerLink]="back()" aria-label="Volver" class="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#e6f0f7]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2f2a33" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg>
        </a>
        <h1 class="truncate font-titulo text-2xl font-extrabold text-[#b5616e]">{{ heading() }}</h1>
      </div>
    </header>
    <main class="mx-auto flex max-w-[640px] flex-col gap-3 px-4 pb-28 pt-4">
      @if (submission()?.error()) {
        <p role="alert" class="text-center text-sm text-red-700">{{ submission()?.error() }}</p>
      }
      @if (submission()?.slow()) {
        <p role="status" class="text-center text-sm text-azul-texto">El servidor se está despertando, puede tardar un minuto.</p>
      }
      @if (ready()) {
        <ng-content />
      } @else if (submission()?.error()) {
        <button type="button" (click)="retry.emit()" class="min-h-11 font-bold text-azul-texto">Reintentar</button>
      } @else {
        <p role="status" class="text-center text-[#5f5866]">Cargando…</p>
      }
    </main>
  `,
  host: { class: 'block' },
})
export class Screen {
  readonly heading = input.required<string>();
  readonly back = input('/inicio');
  readonly ready = input(true);
  readonly submission = input<Submission>();
  readonly retry = output();
}
