import { Component, computed, inject, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Hand } from '../core/hand';
import { Icon, IconName } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { InventoryBase } from './inventory-base';
import { ItemCard } from './item-card';

interface Tile {
  icon: IconName;
  color: string;
  label: string;
  detail: string;
  url: string;
  progress?: number;
}

/** La portada del inventario: lo último añadido, tus listas y las seis partes de siempre. */
@Component({
  selector: 'app-inventory',
  imports: [RouterLink, Sheet, Icon, ItemCard],
  template: `
    <app-sheet active="inventario" heading="Inventario" [sub]="total()" [submission]="submission" [ready]="loaded()" (retry)="load()">
      <h2 class="subtitulo">Últimas cosas</h2>
      @for (item of latest(); track item.id) {
        <app-item-card [item]="item" />
      } @empty {
        <p class="gris">Todavía no hay nada. Toca «Añadir algo».</p>
      }
      <h2 class="subtitulo">Tus listas</h2>
      @for (list of own(); track list.id) {
        <a [routerLink]="'/inventario/lista/' + list.id" class="fila justify-between"><b class="break-words">{{ list.name }}</b><span class="gris shrink-0 text-sm">{{ list.ready }} de {{ list.total }}</span></a>
      }
      @if (naming()) {
        <form (submit)="add($event)" class="flex flex-col gap-2" novalidate>
          <input #name aria-label="Nombre de la lista" maxlength="40" placeholder="Nombre de la lista" class="campo">
          <button type="submit" [disabled]="submission.busy()" class="secundario">Crear la lista</button>
        </form>
      } @else {
        <button type="button" (click)="naming.set(true)" class="min-h-12 shrink-0 rounded-full border-2 border-dashed border-azul-fuerte font-bold">+ Lista nueva</button>
      }
      <div opciones class="contents">
        <a routerLink="/inventario/todo" [queryParams]="{ buscar: 1 }" class="secundario justify-start gap-2 font-normal"><app-icon name="lupa" [size]="22" class="ml-2 text-[#7f9fb5]" />Buscar en tus cosas</a>
        <div class="grid grid-cols-2 gap-2" [style.direction]="hand.left() ? 'ltr' : 'rtl'">
          @for (tile of tiles(); track tile.url) {
            <a [routerLink]="tile.url" class="flex min-h-[84px] touch-manipulation flex-col justify-center rounded-[20px] px-3 py-1.5 leading-tight" [class]="tile.color" style="direction: ltr">
              <app-icon [name]="tile.icon" /><b class="mt-0.5">{{ tile.label }}</b><span class="gris text-sm">{{ tile.detail }}</span>
              @if (tile.progress !== undefined) {
                <span aria-hidden="true" class="mt-1 block h-1.5 overflow-hidden rounded-full bg-white"><span class="block h-1.5 rounded-full bg-[#8a4a58]" [style.width.%]="tile.progress"></span></span>
              }
            </a>
          }
        </div>
        <a routerLink="/inventario/articulo/nuevo" class="principal">+ Añadir algo</a>
      </div>
    </app-sheet>
  `,
})
export class InventoryPage extends InventoryBase {
  private readonly router = inject(Router);
  protected readonly hand = inject(Hand);
  protected readonly naming = signal(false);

  private readonly owned = computed(() => this.items().filter((i) => i.status !== 'MISSING'));
  protected readonly total = computed(() => count(this.owned().length));
  protected readonly latest = computed(() => this.owned().slice(0, 3));
  private readonly lists = computed(() => this.sections().map((s) => ({ ...s, ready: s.entries.filter((e) => e.ready).length, total: s.entries.length })));
  protected readonly own = computed(() => this.lists().filter((s) => s.kind === 'CUSTOM'));

  protected readonly tiles = computed<Tile[]>(() => {
    const items = this.items();
    const pending = items.filter((i) => i.giftedBy && !i.thanked && i.status !== 'MISSING').length;
    const list = (kind: string, label: string, icon: IconName, color: string): Tile[] =>
      this.lists().filter((s) => s.kind === kind).map((s) => ({
        icon, color, label, detail: `${s.ready} de ${s.total}`, url: `/inventario/lista/${s.id}`, progress: s.total ? (s.ready * 100) / s.total : 0,
      }));
    return [
      { icon: 'ropa', color: 'bg-[#fbdfe2]', label: 'Ya no le vale', detail: count(items.filter((i) => i.status === 'STORED').length), url: '/inventario/pequeno' },
      { icon: 'inventario', color: 'bg-white', label: 'Todo', detail: count(items.length), url: '/inventario/todo' },
      { icon: 'regalo', color: 'bg-azul-claro', label: 'Regalos', detail: pending ? `${pending} sin gracias` : 'Todo agradecido', url: '/inventario/regalos' },
      ...list('HOME', 'Llegada', 'casa', 'bg-[#fbeed8]'),
      { icon: 'carro', color: 'bg-[#f4e1e6]', label: 'Me falta', detail: count(items.filter((i) => i.status === 'MISSING').length), url: '/inventario/falta' },
      ...list('HOSPITAL', 'Hospital', 'citas', 'bg-[#f9dde1]'),
    ];
  });

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const name = (event.target as HTMLFormElement).querySelector('input')!.value.trim();
    if (!name) return;
    await this.submission.run(async () => {
      const { id } = await this.store.addSection(name);
      await this.router.navigateByUrl(`/inventario/lista/${id}`);
    });
  }
}

export const count = (n: number) => (n === 1 ? '1 cosa' : `${n} cosas`);
