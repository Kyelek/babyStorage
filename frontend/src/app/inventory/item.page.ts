import { Location } from '@angular/common';
import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CATEGORIES, Category, ItemData, STATUSES, statusLabel } from '../core/inventory.store';
import { shrink } from '../core/photos';
import { Notice } from '../core/submission';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Sheet } from '../ui/sheet';
import { Stepper } from '../ui/stepper';
import { InventoryBase } from './inventory-base';

const BLANK: ItemData = {
  name: '', category: 'CLOTHING', size: null, quantity: 1, giftedBy: null, thanked: false, status: 'NEW', notes: null, sectionIds: [],
};

/** Los nombres más comunes de cada tipo, para no tener que escribir. */
const NAMES: Record<Category, string[]> = {
  CLOTHING: ['Body', 'Pijama', 'Gorro', 'Calcetines'],
  OUTINGS: ['Carrito', 'Mochila', 'Bolso', 'Silla del coche'],
  HYGIENE: ['Pañales', 'Toallitas', 'Bañera', 'Crema'],
  SLEEP: ['Cuna', 'Manta', 'Saco', 'Sábanas'],
  FEEDING: ['Biberón', 'Babero', 'Trona', 'Sacaleches'],
  TOYS: ['Sonajero', 'Peluche', 'Mordedor', 'Móvil'],
  OTHER: ['Termómetro', 'Vigilabebés', 'Cambiador', 'Libro'],
};

/** Añadir algo o cambiarlo. */
@Component({
  selector: 'app-item',
  imports: [Sheet, Stepper, ChoiceGroup],
  template: `
    <app-sheet active="inventario" [heading]="id() ? 'Cambiar' : 'Añadir algo'" [submission]="submission" [ready]="loaded()" (retry)="load()">
      @if (id() && !filled()) {
        <p class="gris">Ese artículo ya no existe.</p>
      } @else {
        <section class="marco flex items-center gap-3">
          <label class="relative grid h-[74px] w-[74px] shrink-0 cursor-pointer place-items-center overflow-hidden rounded-[18px] border-2 border-dashed border-azul-fuerte text-sm font-bold text-azul-texto focus-within:outline focus-within:outline-2 focus-within:outline-[#8a4a58]">
            @if (preview(); as url) { <img [src]="url" alt="Foto del artículo" class="h-full w-full object-cover"> } @else { + Foto }
            <input type="file" accept="image/*" aria-label="Foto" (change)="pick($event)" class="absolute inset-0 cursor-pointer opacity-0">
          </label>
          <p class="min-w-0"><span class="block break-words font-titulo text-[26px] font-extrabold leading-tight text-[#8a4a58]">{{ form().name || 'Sin nombre' }}</span>
            <span class="gris">{{ form().quantity }} ud. · {{ status() }}</span></p>
        </section>
        @if (preview()) { <button type="button" (click)="removePhoto()" class="min-h-11 shrink-0 font-bold text-azul-texto">Quitar la foto</button> }
        <p class="gris mx-0.5 text-[13px]">La foto se guarda solo en este dispositivo.</p>

        <h2 class="subtitulo">¿De qué tipo?</h2>
        <app-choice label="Tipo" [options]="categories" [columns]="3" [value]="form().category" (pick)="set('category', $event)" />
        <h2 class="subtitulo">¿Qué es?</h2>
        @if (!id()) { <app-choice label="Qué es" [options]="names()" [value]="form().name" (pick)="set('name', $event)" /> }
        <input aria-label="Nombre" [value]="form().name" (input)="set('name', $any($event.target).value)" maxlength="80" placeholder="Otro nombre" autocomplete="off" class="campo">

        @if (more() || id()) {
          <label class="flex flex-col gap-1 text-sm font-bold">Talla o edad
            <input [value]="form().size ?? ''" (input)="set('size', $any($event.target).value || null)" maxlength="30" placeholder="0-3 meses" autocomplete="off" class="campo"></label>
          <label class="flex flex-col gap-1 text-sm font-bold">{{ form().status === 'MISSING' ? 'Quién lo va a regalar' : 'Quién lo regaló' }}
            <input [value]="form().giftedBy ?? ''" (input)="set('giftedBy', $any($event.target).value || null)" maxlength="80" placeholder="Opcional" autocomplete="off" class="campo"></label>
          @if (form().giftedBy && form().status !== 'MISSING') {
            <button type="button" [attr.aria-pressed]="form().thanked" (click)="set('thanked', !form().thanked)" class="min-h-[50px] shrink-0 rounded-full border-2 font-bold"
              [class]="form().thanked ? 'border-azul-fuerte bg-[#cfe2ee]' : 'border-azul bg-white'">{{ form().thanked ? '✓ Gracias dadas' : 'Ya he dado las gracias' }}</button>
          }
          @if (sections().length) {
            <h2 class="subtitulo">¿En qué listas?</h2>
            <div role="group" aria-label="Listas" class="grid grid-cols-2 gap-1.5">
              @for (section of sections(); track section.id) {
                <button type="button" [attr.aria-pressed]="inSection(section.id)" (click)="toggle(section.id)" class="min-h-[50px] break-words rounded-full border-2 px-2 text-sm font-bold leading-tight"
                  [class]="inSection(section.id) ? 'border-azul-fuerte bg-[#cfe2ee]' : 'border-azul bg-white'">{{ inSection(section.id) ? '✓ ' : '' }}{{ section.name }}</button>
              }
            </div>
          }
          <label class="flex flex-col gap-1 text-sm font-bold">Notas
            <textarea rows="2" maxlength="1000" [value]="form().notes ?? ''" (input)="set('notes', $any($event.target).value || null)"
              class="rounded-2xl border-2 border-azul bg-white px-4 py-2 text-base font-normal outline-none focus:border-[#8a4a58]"></textarea></label>
        } @else {
          <button type="button" (click)="more.set(true)" class="secundario shrink-0">Talla, regalo, listas y notas</button>
        }
        @if (id()) {
          <button type="button" (click)="remove()" [disabled]="submission.busy()" class="min-h-12 shrink-0 font-bold text-red-700">{{ confirming() ? '¿Seguro? Borrar' : 'Borrar' }}</button>
        }
      }
      <div opciones class="contents">
        @if (!id() || filled()) {
          <app-stepper label="Cantidad" [value]="form().quantity + ''" (step)="step($event)" />
          <app-choice label="Estado" [options]="statuses" [value]="form().status" (pick)="set('status', $event)" />
          @if (nameMissing()) { <p role="alert" class="px-1 font-semibold text-red-700">Elige qué es o escribe un nombre.</p> }
          <button type="button" (click)="save()" [disabled]="submission.busy()" class="principal">Guardar</button>
        }
      </div>
    </app-sheet>
  `,
})
export class ItemPage extends InventoryBase implements OnDestroy {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  /** Llegan de la ruta: el artículo a cambiar, o la lista desde la que se añade. */
  readonly id = input<string>();
  readonly seccion = input<string>();
  readonly falta = input<string>();
  readonly regalo = input<string>();

  protected readonly categories: Choice<Category>[] = CATEGORIES.map((c) => (c.value === 'FEEDING' ? { ...c, label: 'Comida' } : c));
  protected readonly statuses = ['NEW', 'MISSING', 'IN_USE', 'STORED'].map((value) => STATUSES.find((s) => s.value === value)!);
  protected readonly form = signal<ItemData>(BLANK);
  protected readonly filled = signal(false);
  protected readonly more = signal(false);
  protected readonly nameMissing = signal(false);
  protected readonly confirming = signal(false);

  protected readonly status = computed(() => statusLabel(this.form().status));
  protected readonly names = computed(() => NAMES[this.form().category].map((name) => ({ value: name, label: name })));
  /** La foto elegida y aún sin guardar; `null` si se ha quitado y `undefined` si no se ha tocado. */
  private readonly photo = signal<{ blob: Blob; url: string } | null | undefined>(undefined);
  protected readonly preview = computed(() => {
    const picked = this.photo();
    if (picked !== undefined) return picked?.url;
    return this.id() ? this.photos.url(Number(this.id())) : undefined;
  });
  /** El artículo ya creado, para no duplicarlo si al guardar falla la foto y se reintenta. */
  private created?: number;

  constructor() {
    super();
    // El formulario se rellena una sola vez: recargar el inventario no pisa lo escrito
    effect(() => {
      const snapshot = this.store.snapshot();
      if (!snapshot || untracked(this.filled)) return;
      const id = this.id();
      if (id) {
        const item = snapshot.items.find((i) => i.id === Number(id));
        if (!item) return;
        this.form.set({ ...item });
      } else {
        const section = snapshot.sections.find((s) => s.id === Number(this.seccion()));
        this.form.set({ ...BLANK, status: this.falta() ? 'MISSING' : 'NEW', sectionIds: section ? [section.id] : [] });
        this.more.set(!!this.regalo() || !!section);
      }
      this.filled.set(true);
    });
  }

  protected set<K extends keyof ItemData>(key: K, value: ItemData[K]): void {
    if (key === 'name') this.nameMissing.set(false);
    this.form.update((form) => ({ ...form, [key]: value }));
  }

  protected step(by: number): void {
    this.set('quantity', Math.min(999, Math.max(0, this.form().quantity + by)));
  }

  protected inSection(id: number): boolean {
    return this.form().sectionIds.includes(id);
  }

  protected toggle(id: number): void {
    const ids = this.form().sectionIds;
    this.set('sectionIds', this.inSection(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  }

  protected async pick(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    await this.submission.quick(async () => {
      const blob = await shrink(file).catch(() => { throw new Notice('Esa foto no se puede usar. Prueba con otra.'); });
      this.discard();
      this.photo.set({ blob, url: URL.createObjectURL(blob) });
    });
  }

  protected removePhoto(): void {
    this.discard();
    this.photo.set(null);
  }

  private discard(): void {
    const picked = this.photo();
    if (picked) URL.revokeObjectURL(picked.url);
  }

  ngOnDestroy(): void {
    this.discard();
  }

  protected async save(): Promise<void> {
    this.nameMissing.set(!this.form().name.trim());
    if (this.nameMissing()) return;
    const id = this.id();
    await this.submission.run(async () => {
      const item = await this.store.saveItem({ ...this.form(), name: this.form().name.trim() }, id ? Number(id) : this.created);
      this.created = item.id;
      const picked = this.photo();
      if (picked !== undefined) await this.photos.save(item.id, picked?.blob ?? null);
      await this.leave();
    });
  }

  protected async remove(): Promise<void> {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.store.deleteItem(Number(this.id()));
      // Si no se puede borrar la foto, el artículo ya no está y no se ve en ningún sitio
      await this.photos.save(Number(this.id()), null).catch(() => undefined);
      await this.leave();
    });
  }

  /** A la lista de la que se venía. */
  private async leave(): Promise<void> {
    if (this.router.lastSuccessfulNavigation()?.previousNavigation) this.location.back();
    else await this.router.navigateByUrl('/inventario');
  }
}
