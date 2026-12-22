import { Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Item, statusLabel } from '../core/inventory.store';
import { Photos } from '../core/photos';

@Component({
  selector: 'app-item-row',
  imports: [RouterLink],
  template: `
    <a [routerLink]="['/inventario/articulo', item().id]"
      class="flex items-center gap-3 rounded-2xl border border-[#f4d3d6] bg-white px-3 py-2.5">
      @if (photo(); as url) {
        <img [src]="url" alt="" class="h-12 w-12 shrink-0 rounded-xl object-cover">
      } @else {
        <span aria-hidden="true" class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-[#e6f0f7] text-lg font-bold">{{ item().name.charAt(0).toUpperCase() }}</span>
      }
      <span class="flex min-w-0 flex-1 flex-col">
        <b class="truncate text-[15px]">{{ item().name }}</b>
        <span class="text-[13px] text-[#5f5866]">{{ detail() }}</span>
        @if (item().giftedBy) {
          <span class="truncate text-[13px] text-[#5f5866]">Regalo de {{ item().giftedBy }}</span>
        }
      </span>
      <span class="whitespace-nowrap rounded-full bg-[#f0ebf7] px-2.5 py-1 text-xs font-bold">{{ status() }}</span>
    </a>
  `,
  host: { class: 'block' },
})
export class ItemRow {
  private readonly photos = inject(Photos);
  readonly item = input.required<Item>();
  protected readonly photo = computed(() => this.photos.url(this.item().id));
  protected readonly detail = computed(() => `${this.item().quantity} ud.${this.item().size ? ` · ${this.item().size}` : ''}`);
  protected readonly status = computed(() => statusLabel(this.item().status));
}
