import { Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { InventoryStore, matches, Section } from '../core/inventory.store';
import { Submission } from '../core/submission';
import { ItemRow } from './item-row';
import { PageShell } from './page-shell';

interface Card {
  label: string;
  detail: string;
  link: (string | number)[];
  color: string;
  /** Porcentaje preparado, solo en las listas. */
  progress?: number;
}

const plural = (n: number) => (n === 1 ? '1 cosa' : `${n} cosas`);

/** La portada del inventario: buscador, secciones y últimos añadidos. */
@Component({
  selector: 'app-inventory',
  imports: [RouterLink, PageShell, ItemRow],
  template: `
    <app-inventory-shell heading="Inventario" back="/inicio" [submission]="submission">
      <input type="search" aria-label="Buscar en todo el inventario" placeholder="Buscar en todo el inventario"
        [value]="query()" (input)="query.set(value($event))"
        class="min-h-[46px] rounded-full border-2 border-azul bg-white px-4">

      @if (query().trim()) {
        @for (item of found(); track item.id) {
          <app-item-row [item]="item" />
        } @empty {
          <p class="text-center text-[#5f5866]">No hay nada con ese nombre.</p>
        }
      } @else {
        <h2 class="font-titulo text-xl font-extrabold">Secciones</h2>
        <div class="grid grid-cols-2 gap-2">
          @for (card of cards(); track card.label) {
            <a [routerLink]="card.link" class="flex min-h-[104px] flex-col justify-end gap-1 rounded-[20px] p-3 {{ card.color }}">
              <b class="leading-tight">{{ card.label }}</b>
              <span class="text-[13px] text-[#5f5866]">{{ card.detail }}</span>
              @if (card.progress !== undefined) {
                <span aria-hidden="true" class="block h-1.5 overflow-hidden rounded-full bg-white/80">
                  <span class="block h-1.5 rounded-full bg-[#8a4a58]" [style.width.%]="card.progress"></span>
                </span>
              }
            </a>
          }
          @if (naming()) {
            <form (submit)="createSection($event)" class="col-span-2 flex gap-2">
              <input #name aria-label="Nombre de la sección" placeholder="Nombre de la sección" maxlength="40" required
                class="min-h-12 min-w-0 flex-1 rounded-full border-2 border-azul bg-white px-4">
              <button type="submit" [disabled]="submission.busy()" class="min-h-12 rounded-full bg-[#8a4a58] px-5 font-bold text-white">Crear</button>
            </form>
          } @else {
            <button type="button" (click)="naming.set(true)"
              class="col-span-2 min-h-12 rounded-[20px] border-2 border-dashed border-azul font-bold text-azul-texto">+ Nueva sección</button>
          }
        </div>

        <h2 class="font-titulo text-xl font-extrabold">Últimos añadidos</h2>
        @for (item of latest(); track item.id) {
          <app-item-row [item]="item" />
        } @empty {
          <p class="text-[#5f5866]">Todavía no hay nada. Pulsa «Añadir».</p>
        }
      }
      <a routerLink="/inventario/articulo/nuevo"
        class="fixed bottom-5 right-4 flex min-h-14 items-center gap-2 rounded-full bg-[#8a4a58] px-6 text-lg font-bold text-white shadow-lg">+ Añadir</a>
    </app-inventory-shell>
  `,
})
export class InventoryPage {
  private readonly store = inject(InventoryStore);
  protected readonly submission = new Submission();
  protected readonly query = signal('');
  protected readonly naming = signal(false);

  private readonly items = computed(() => this.store.snapshot()?.items ?? []);
  protected readonly found = computed(() => this.items().filter((i) => matches(i, this.query())));
  protected readonly latest = computed(() => this.items().slice(0, 5));

  protected readonly cards = computed<Card[]>(() => {
    const items = this.items();
    const sections = this.store.snapshot()?.sections ?? [];
    const gifts = items.filter((i) => i.giftedBy && i.status !== 'MISSING');
    const unthanked = gifts.filter((i) => !i.thanked).length;
    const view = (name: string) => ['/inventario/lista', name];
    return [
      { label: 'Todo', detail: plural(items.length), link: view('todo'), color: 'bg-[#e6f0f7]' },
      { label: 'Lo que me falta', detail: plural(items.filter((i) => i.status === 'MISSING').length), link: view('falta'), color: 'bg-[#f4e1e6]' },
      ...sections.filter((s) => s.kind !== 'CUSTOM').map((s) => this.sectionCard(s)),
      { label: 'Regalos', detail: `${gifts.length} · ${unthanked} sin dar las gracias`, link: view('regalos'), color: 'bg-[#d9e9f4]' },
      { label: 'Ya no le vale', detail: plural(items.filter((i) => i.status === 'STORED').length), link: view('no-vale'), color: 'bg-[#fbdfe2]' },
      ...sections.filter((s) => s.kind === 'CUSTOM').map((s) => this.sectionCard(s)),
    ];
  });

  private sectionCard(section: Section): Card {
    const total = section.entries.length;
    const ready = section.entries.filter((e) => e.ready).length;
    return {
      label: section.name,
      detail: `${ready} de ${total} listas`,
      link: ['/inventario/seccion', section.id],
      color: section.kind === 'HOSPITAL' ? 'bg-[#f9dde1]' : section.kind === 'HOME' ? 'bg-[#fbeed8]' : 'bg-[#f0ebf7]',
      progress: total ? Math.round((ready * 100) / total) : 0,
    };
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  async createSection(event: Event): Promise<void> {
    event.preventDefault();
    const input = (event.target as HTMLFormElement).querySelector('input')!;
    if (!input.value.trim()) return;
    await this.submission.run(async () => {
      await this.store.addSection(input.value);
      this.naming.set(false);
    });
  }
}
