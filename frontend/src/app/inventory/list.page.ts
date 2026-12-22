import { Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CATEGORIES, Category, InventoryStore, Item, matches } from '../core/inventory.store';
import { Submission } from '../core/submission';
import { ItemRow } from './item-row';
import { PageShell } from './page-shell';

export type View = 'todo' | 'falta' | 'regalos' | 'no-vale';

const VIEWS: Record<View, { title: string; empty: string; includes: (item: Item) => boolean }> = {
  todo: { title: 'Todo', empty: 'No hay nada con esos filtros.', includes: () => true },
  falta: { title: 'Lo que me falta', empty: '¡No te falta nada!', includes: (i) => i.status === 'MISSING' },
  regalos: { title: 'Regalos', empty: 'Aún no hay regalos apuntados.', includes: (i) => !!i.giftedBy && i.status !== 'MISSING' },
  'no-vale': { title: 'Ya no le vale', empty: 'Todavía le vale todo.', includes: (i) => i.status === 'STORED' },
};

/** Las secciones que se calculan solas a partir de los artículos. */
@Component({
  selector: 'app-item-list',
  imports: [RouterLink, PageShell, ItemRow],
  template: `
    <app-inventory-shell [heading]="config().title" [submission]="submission">
      @if (view() === 'todo') {
        <input type="search" aria-label="Buscar" placeholder="Buscar por nombre o quién lo regaló"
          [value]="query()" (input)="query.set(value($event))" class="min-h-[46px] rounded-full border-2 border-azul bg-white px-4">
        <div role="group" aria-label="Categorías" class="flex flex-wrap gap-2">
          @for (option of filters; track option.label) {
            <button type="button" [attr.aria-pressed]="category() === option.value" (click)="category.set(option.value)"
              class="min-h-11 rounded-full border-2 px-4 text-sm font-bold"
              [class]="category() === option.value ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : 'border-azul bg-white'">{{ option.label }}</button>
          }
        </div>
      }
      @if (view() === 'falta' && items().length) {
        <p>Comparte la lista y la familia sabrá qué regalar sin repetir.</p>
        <button type="button" (click)="share()" class="min-h-[46px] rounded-full border-2 border-azul bg-white font-bold text-azul-texto">Compartir la lista</button>
        @if (notice()) {
          <p role="status" class="text-center text-sm text-azul-texto">{{ notice() }}</p>
        }
      }
      @for (item of items(); track item.id) {
        @if (view() === 'falta') {
          <div class="flex items-center gap-2 rounded-2xl border border-[#f4d3d6] bg-white py-2 pl-4 pr-2">
            <a [routerLink]="['/inventario/articulo', item.id]" class="flex min-w-0 flex-1 flex-col">
              <b class="text-[15px]">{{ item.name }}</b>
              <span class="text-[13px] text-[#5f5866]">{{ where(item) }}</span>
              @if (item.giftedBy) {
                <span class="text-[13px] font-bold text-azul-texto">Lo regala {{ item.giftedBy }}</span>
              } @else {
                <span class="text-[13px] text-azul-texto">Apuntar quién lo regala</span>
              }
            </a>
            <button type="button" (click)="got(item)" [disabled]="submission.busy()"
              class="min-h-11 shrink-0 rounded-full bg-[#f8dcdf] px-4 text-sm font-bold text-[#8a4a58]">Ya lo tengo</button>
          </div>
        } @else {
          <app-item-row [item]="item" />
          @if (view() === 'regalos') {
            <button type="button" [attr.aria-pressed]="item.thanked" (click)="thank(item)" [disabled]="submission.busy()"
              class="-mt-1 min-h-11 self-end rounded-full border-2 px-4 text-sm font-bold"
              [class]="item.thanked ? 'border-azul-fuerte bg-[#cfe2ee]' : 'border-azul bg-white'">
              {{ item.thanked ? '✓ Gracias dadas' : 'Dar las gracias' }}
            </button>
          }
        }
      } @empty {
        <p class="mt-6 text-center text-[#5f5866]">{{ config().empty }}</p>
      }
    </app-inventory-shell>
  `,
})
export class ListPage {
  private readonly store = inject(InventoryStore);
  /** Llega de la ruta. */
  readonly view = input.required<View>();
  protected readonly submission = new Submission();
  protected readonly query = signal('');
  protected readonly category = signal<Category | null>(null);
  protected readonly notice = signal('');
  protected readonly filters: { value: Category | null; label: string }[] = [{ value: null, label: 'Todo' }, ...CATEGORIES];

  protected readonly config = computed(() => VIEWS[this.view()] ?? VIEWS.todo);
  protected readonly items = computed(() =>
    (this.store.snapshot()?.items ?? []).filter(
      (i) => this.config().includes(i) && matches(i, this.query()) && (!this.category() || i.category === this.category()),
    ),
  );

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  /** Las secciones en las que está, o su categoría. */
  where(item: Item): string {
    const sections = this.store.snapshot()?.sections.filter((s) => item.sectionIds.includes(s.id)) ?? [];
    return sections.map((s) => s.name).join(' · ') || CATEGORIES.find((c) => c.value === item.category)!.label;
  }

  got(item: Item): Promise<void> {
    return this.submission.run(() => this.store.saveItem({ ...item, status: 'NEW' }, item.id));
  }

  thank(item: Item): Promise<void> {
    return this.submission.run(() => this.store.saveItem({ ...item, thanked: !item.thanked }, item.id));
  }

  async share(): Promise<void> {
    const lines = this.items().map((i) => `• ${i.name}${i.giftedBy ? ` (lo regala ${i.giftedBy})` : ''}`);
    const text = `Lo que nos falta:\n${lines.join('\n')}`;
    try {
      if (navigator.share) {
        await navigator.share({ text });
      } else {
        await navigator.clipboard.writeText(text);
        this.notice.set('Lista copiada. Pégala donde quieras.');
      }
    } catch (error) {
      // Cerrar el menú de compartir no es un fallo
      if ((error as Error).name !== 'AbortError') this.notice.set('No se ha podido compartir la lista.');
    }
  }
}
