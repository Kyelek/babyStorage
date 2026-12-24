import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Category, Item, statusLabel } from '../core/inventory.store';
import { Photos } from '../core/photos';
import { Icon, IconName } from '../ui/icon';

export const CATEGORY_ICONS: Record<Category, IconName> = {
  CLOTHING: 'ropa', OUTINGS: 'carro', HYGIENE: 'panales', SLEEP: 'sueno', FEEDING: 'tomas', TOYS: 'juguete', OTHER: 'inventario',
};

/** Un artículo en una lista. Al tocarlo se cambia. */
@Component({
  selector: 'app-item-card',
  imports: [RouterLink, Icon],
  template: `
    <a [routerLink]="'/inventario/articulo/' + item().id" class="flex min-h-14 items-center gap-2.5 rounded-[18px] bg-white px-2.5 py-1.5 leading-snug">
      @if (photo(); as url) {
        <img [src]="url" alt="" class="h-[42px] w-[42px] shrink-0 rounded-[14px] object-cover">
      } @else {
        <span class="grid h-[42px] w-[42px] shrink-0 place-items-center rounded-[14px] bg-[#e6f0f7]"><app-icon [name]="icon()" /></span>
      }
      <span class="min-w-0 flex-1 break-words"><b class="block">{{ item().name }}</b>
        <span class="gris block text-[13px]">{{ item().quantity }} ud.{{ item().size ? ' · ' + item().size : '' }}</span>
        @if (item().giftedBy) { <span class="block text-[13px] text-azul-texto">De {{ item().giftedBy }}</span> }
      </span>
      <span class="max-w-[84px] shrink-0 rounded-full bg-[#f0ebf7] px-2 py-1 text-center text-xs font-bold leading-tight">{{ status() }}</span>
    </a>
  `,
  host: { class: 'block' },
})
export class ItemCard {
  private readonly photos = inject(Photos);
  readonly item = input.required<Item>();
  protected readonly photo = computed(() => this.photos.url(this.item().id));
  protected readonly icon = computed(() => CATEGORY_ICONS[this.item().category]);
  protected readonly status = computed(() => statusLabel(this.item().status));
}
