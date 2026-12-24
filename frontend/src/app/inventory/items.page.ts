import { AfterViewChecked, Component, computed, ElementRef, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CATEGORIES, Category, Item, ItemData, matches } from '../core/inventory.store';
import { Hand } from '../core/hand';
import { shareText } from '../core/share';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { InventoryBase } from './inventory-base';
import { count } from './inventory.page';
import { ItemCard } from './item-card';

export type View = 'todo' | 'pequeno' | 'falta' | 'regalos';

const TEXTS: Record<View, { title: string; note: string; empty: string; add: string }> = {
  todo: { title: 'Todo', note: '', empty: 'Aquí no hay nada.', add: '+ Añadir algo' },
  pequeno: { title: 'Ya no le vale', note: 'Para guardar, prestar o vender.', empty: 'Todavía le vale todo.', add: '+ Añadir algo' },
  falta: { title: 'Lo que me falta', note: 'Mándasela a la familia y nadie repetirá regalo.', empty: '¡No te falta nada!', add: '+ Añadir algo' },
  regalos: { title: 'Regalos', note: 'Toca cuando hayas dado las gracias.', empty: 'Aún no hay regalos apuntados.', add: '+ Apuntar un regalo' },
};
const NEW_ITEM: Partial<Record<View, object>> = { falta: { falta: 1 }, regalos: { regalo: 1 } };

/** Las listas de artículos: todo, lo pequeño, lo que falta y los regalos. */
@Component({
  selector: 'app-items',
  imports: [RouterLink, Sheet, ItemCard, Icon, ChoiceGroup],
  template: `
    <app-sheet active="inventario" [heading]="texts().title" [sub]="view() === 'todo' ? total() : ''" [submission]="submission" [notice]="notice()" [ready]="loaded()" (retry)="load()">
      @if (view() !== 'todo') {
        <section class="marco">
          <p class="font-titulo text-[28px] font-extrabold leading-none text-[#8a4a58]">{{ view() === 'regalos' ? (list().length === 1 ? '1 regalo' : list().length + ' regalos') : total() }}</p>
          <p class="gris mt-1 text-[15px] leading-snug">{{ list().length ? texts().note : texts().empty }}</p>
        </section>
      }
      @for (item of list(); track item.id) {
        @if (view() === 'todo' || view() === 'pequeno') {
          <app-item-card [item]="item" />
        } @else {
          <div class="flex min-h-[62px] shrink-0 items-center gap-2 rounded-[20px] bg-white py-1.5 pl-3.5 pr-2 leading-snug" [class.flex-row-reverse]="hand.left()" [class.mt-auto]="$first">
            <a [routerLink]="'/inventario/articulo/' + item.id" class="flex min-h-11 min-w-0 flex-1 flex-col justify-center break-words"><b>{{ item.name }}</b><span class="gris text-sm">{{ detail(item) }}</span></a>
            <button type="button" (click)="toggle(item)" [disabled]="submission.busy()" [attr.aria-pressed]="done(item)" [attr.aria-label]="label(item) + ': ' + item.name"
              class="min-h-[50px] shrink-0 touch-manipulation rounded-full px-3.5 text-[15px] font-bold" [class]="done(item) ? 'bg-[#cfe2ee]' : 'bg-rosa-claro text-[#8a4a58]'">{{ done(item) ? '✓ ' : '' }}{{ label(item) }}</button>
          </div>
        }
      } @empty {
        @if (view() === 'todo') { <p class="gris mt-4 text-center">{{ texts().empty }}</p> }
      }
      <div opciones class="contents">
        @if (view() === 'todo') {
          <app-choice label="Tipo" [options]="filters" [columns]="4" [value]="category()" (pick)="category.set($event)" />
          <label class="relative block"><app-icon name="lupa" [size]="22" class="absolute left-4 top-[15px] text-[#7f9fb5]" />
            <input aria-label="Buscar en tus cosas" [value]="query()" (input)="query.set($any($event.target).value)" placeholder="Nombre o quién lo regaló" autocomplete="off" class="campo !pl-12"></label>
        }
        @if (view() === 'falta' && list().length) {
          <a routerLink="/inventario/articulo/nuevo" [queryParams]="extra()" class="secundario">{{ texts().add }}</a>
          <button type="button" (click)="share()" class="principal">Compartir la lista</button>
        } @else {
          <a routerLink="/inventario/articulo/nuevo" [queryParams]="extra()" class="principal">{{ texts().add }}</a>
        }
      </div>
    </app-sheet>
  `,
})
export class ItemsPage extends InventoryBase implements AfterViewChecked {
  private readonly element = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly hand = inject(Hand);
  /** Llegan de la ruta: qué lista es y si se viene a buscar. */
  readonly view = input.required<View>();
  readonly buscar = input<string>();
  protected readonly filters: Choice<Category | null>[] = [
    ...CATEGORIES.filter((c) => ['SLEEP', 'HYGIENE', 'TOYS', 'OTHER'].includes(c.value)), { value: null, label: 'Todo' },
    { value: 'CLOTHING', label: 'Ropa' }, { value: 'OUTINGS', label: 'Paseo' }, { value: 'FEEDING', label: 'Comida' },
  ];
  protected readonly category = signal<Category | null>(null);
  protected readonly query = signal('');
  protected readonly notice = signal('');
  /** Lo que se acaba de marcar como "ya lo tengo": sigue a la vista por si ha sido sin querer. */
  private readonly got = signal<number[]>([]);
  /** Los regalos ya agradecidos al entrar van al final. Al tocar "Gracias" nada se mueve de sitio. */
  private readonly before = linkedSignal({ source: this.loaded, computation: () => untracked(() => new Set(this.items().filter((i) => i.thanked).map((i) => i.id))) });
  private readonly last = (item: Item) => Number(this.before().has(item.id));
  private focused = false;

  protected readonly texts = computed(() => TEXTS[this.view()]);
  protected readonly extra = computed(() => NEW_ITEM[this.view()] ?? {});
  protected readonly list = computed(() => {
    const items = this.items();
    switch (this.view()) {
      case 'pequeno': return items.filter((i) => i.status === 'STORED');
      case 'falta': return items.filter((i) => i.status === 'MISSING' || this.got().includes(i.id));
      case 'regalos': return items.filter((i) => i.giftedBy && i.status !== 'MISSING').sort((a, b) => this.last(a) - this.last(b));
      default: return items.filter((i) => (!this.category() || i.category === this.category()) && (!this.query().trim() || matches(i, this.query())));
    }
  });
  protected readonly total = computed(() => count(this.view() === 'falta' ? this.list().filter((i) => i.status === 'MISSING').length : this.list().length));

  ngAfterViewChecked(): void {
    if (this.focused || !this.buscar() || !this.loaded()) return;
    const field = this.element.querySelector('input');
    if (!field) return;
    this.focused = true;
    field.focus();
  }

  protected detail(item: Item): string {
    if (this.view() === 'regalos') return `De ${item.giftedBy}`;
    if (item.giftedBy) return `Lo regala ${item.giftedBy}`;
    return this.sections().filter((s) => item.sectionIds.includes(s.id)).map((s) => s.name).join(' · ') || CATEGORIES.find((c) => c.value === item.category)!.label;
  }

  protected done(item: Item): boolean {
    return this.view() === 'falta' ? item.status !== 'MISSING' : item.thanked;
  }

  protected label(item: Item): string {
    if (this.view() === 'falta') return this.done(item) ? 'Lo tengo' : 'Ya lo tengo';
    return this.done(item) ? 'Dadas' : 'Gracias';
  }

  protected toggle(item: Item): Promise<void> {
    const changes: Partial<ItemData> = this.view() === 'falta' ? { status: this.done(item) ? 'MISSING' : 'NEW' } : { thanked: !item.thanked };
    if (this.view() === 'falta') this.got.update((got) => (got.includes(item.id) ? got : [...got, item.id]));
    return this.submission.run(() => this.store.saveItem({ ...item, ...changes }, item.id));
  }

  protected async share(): Promise<void> {
    const lines = this.list().filter((i) => i.status === 'MISSING').map((i) => `• ${i.name}${i.giftedBy ? ` (lo regala ${i.giftedBy})` : ''}`);
    this.notice.set(lines.length ? await shareText({ text: `Lo que nos falta:\n${lines.join('\n')}` }) : 'Ya no te falta nada.');
  }
}
