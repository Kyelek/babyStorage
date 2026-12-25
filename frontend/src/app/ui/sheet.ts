import { Component, computed, DestroyRef, effect, inject, input, output } from '@angular/core';
import { BabyStore } from '../core/baby.store';
import { Hand } from '../core/hand';
import { Submission } from '../core/submission';
import { MenuState, SectionName, SECTIONS } from './section-menu';

/**
 * Una hoja de la cartilla: el título, el centro para leer y las opciones abajo. Deja libre el borde
 * de la mano, donde está la bola del menú (`section-menu.ts`).
 */
@Component({
  selector: 'app-sheet',
  template: `
    <div class="mx-auto flex h-dvh max-w-[480px] overflow-hidden">
      <div class="flex min-w-0 flex-1 flex-col" [class]="color() + (hand.left() ? ' pl-10 pr-3.5' : ' pl-3.5 pr-10')">
        <header class="shrink-0 px-0.5 pt-4">
          <h1 class="break-words font-titulo text-[26px] font-extrabold leading-tight text-[#8a4a58]">{{ heading() }}</h1>
          @if (sub()) { <p class="gris text-[15px]">{{ sub() }}</p> }
        </header>
        <main class="flex min-h-[90px] flex-1 flex-col gap-2 overflow-y-auto pb-2.5 pt-2">
          @if (ready()) {
            <ng-content />
          } @else if (submission()?.error()) {
            <button type="button" (click)="retry.emit()" class="secundario mt-4">Reintentar</button>
          } @else {
            <p role="status" class="gris mt-6 text-center">Cargando…</p>
          }
        </main>
        @if (submission()?.error(); as error) { <p role="alert" class="mb-1.5 shrink-0 px-1 font-semibold text-red-700">{{ error }}</p> }
        @if (notice()) { <p role="status" class="mb-1.5 shrink-0 px-1 font-semibold text-azul-texto">{{ notice() }}</p> }
        @if (submission()?.slow()) { <p role="status" class="mb-1.5 shrink-0 px-1 text-azul-texto">El servidor se está despertando, puede tardar un minuto.</p> }
        @if (ready()) {
          <section aria-label="Opciones" class="flex min-h-0 shrink flex-col gap-2 overflow-y-auto pb-3.5">
            <ng-content select="[opciones]" />
          </section>
        }
      </div>
    </div>
  `,
  host: { class: 'block' },
})
export class Sheet {
  protected readonly hand = inject(Hand);
  private readonly babies = inject(BabyStore);
  private readonly menu = inject(MenuState);
  readonly active = input.required<SectionName>();
  readonly heading = input.required<string>();
  readonly sub = input('');
  readonly submission = input<Submission>();
  readonly notice = input('');
  readonly ready = input(true);
  readonly retry = output();

  protected readonly color = computed(() => SECTIONS.find((s) => s.name === this.active())!.color);

  constructor() {
    effect(() => this.menu.active.set(this.active()));
    inject(DestroyRef).onDestroy(() => {
      this.menu.active.set(null);
      this.menu.open.set(false);
    });
    // Al entrar directamente en una sección todavía no se sabe si ha nacido
    if (!this.babies.loaded()) void this.babies.load().catch(() => null);
  }
}
