import { Component, computed, effect, inject, input, OnDestroy, signal, untracked } from '@angular/core';
import { Router } from '@angular/router';
import { CATEGORIES, Category, InventoryStore, ItemData, STATUSES } from '../core/inventory.store';
import { Photos, shrink } from '../core/photos';
import { Submission } from '../core/submission';
import { PageShell } from './page-shell';

const BLANK: ItemData = {
  name: '', category: 'OTHER', size: null, quantity: 1, giftedBy: null, thanked: false,
  status: 'NEW', notes: null, sectionIds: [],
};

/** Alta y edición de un artículo. */
@Component({
  selector: 'app-item',
  imports: [PageShell],
  template: `
    <app-inventory-shell [heading]="id() ? 'Editar artículo' : 'Nuevo artículo'" [submission]="submission">
      @if (id() && !loaded()) {
        <p class="text-center text-[#5f5866]">Ese artículo ya no existe.</p>
      } @else {
        <form (submit)="save($event)" class="flex flex-col gap-3" novalidate>
          <label class="flex flex-col gap-1 text-sm font-bold">Nombre
            <input [value]="form().name" (input)="set('name', value($event))" maxlength="80" placeholder="Por ejemplo: body de algodón" [class]="field">
          </label>
          @if (nameMissing()) {
            <p role="alert" class="-mt-2 px-4 text-sm text-red-700">Ponle un nombre.</p>
          }
          <div class="grid grid-cols-2 gap-2.5">
            <label class="flex flex-col gap-1 text-sm font-bold">Categoría
              <select (change)="set('category', category($event))" [class]="field">
                @for (option of categories; track option.value) {
                  <option [value]="option.value" [selected]="form().category === option.value">{{ option.label }}</option>
                }
              </select>
            </label>
            <div class="flex flex-col gap-1 text-sm font-bold"><span>Cantidad</span>
              <div class="flex items-center justify-between">
                <button type="button" aria-label="Uno menos" (click)="step(-1)" class="h-11 w-11 rounded-full border-2 border-azul bg-white text-2xl">−</button>
                <span aria-live="polite" class="text-xl">{{ form().quantity }}</span>
                <button type="button" aria-label="Uno más" (click)="step(1)" class="h-11 w-11 rounded-full border-2 border-azul bg-white text-2xl">+</button>
              </div>
            </div>
          </div>
          <label class="flex flex-col gap-1 text-sm font-bold">Talla o edad
            <input [value]="form().size ?? ''" (input)="set('size', value($event))" maxlength="30" placeholder="0-3 meses" [class]="field">
          </label>
          <div role="radiogroup" aria-label="Estado" class="grid grid-cols-2 gap-2">
            @for (option of statuses; track option.value) {
              <button type="button" role="radio" [attr.aria-checked]="form().status === option.value" (click)="set('status', option.value)"
                class="min-h-11 rounded-full border-2 font-bold"
                [class]="form().status === option.value ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : 'border-azul bg-white'">{{ option.label }}</button>
            }
          </div>
          <label class="flex flex-col gap-1 text-sm font-bold">{{ form().status === 'MISSING' ? 'Quién lo va a regalar' : 'Quién lo regaló' }}
            <input [value]="form().giftedBy ?? ''" (input)="set('giftedBy', value($event))" maxlength="80" placeholder="Opcional" [class]="field">
          </label>
          @if (form().giftedBy && form().status !== 'MISSING') {
            <label class="flex min-h-11 items-center gap-2 px-2">
              <input type="checkbox" [checked]="form().thanked" (change)="set('thanked', checked($event))" class="h-5 w-5">Ya he dado las gracias
            </label>
          }
          @if (sections().length) {
            <div role="group" aria-label="Secciones" class="flex flex-col gap-1 text-sm font-bold"><span>Secciones</span>
              <div class="flex flex-wrap gap-2">
                @for (section of sections(); track section.id) {
                  <button type="button" [attr.aria-pressed]="inSection(section.id)" (click)="toggle(section.id)"
                    class="min-h-11 rounded-full border-2 px-4"
                    [class]="inSection(section.id) ? 'border-azul-fuerte bg-[#cfe2ee]' : 'border-azul bg-white'">
                    {{ inSection(section.id) ? '✓ ' : '' }}{{ section.name }}
                  </button>
                }
              </div>
            </div>
          }
          <label class="flex flex-col gap-1 text-sm font-bold">Notas
            <textarea rows="2" maxlength="1000" [value]="form().notes ?? ''" (input)="set('notes', value($event))"
              class="rounded-2xl border-2 border-azul bg-white px-4 py-2 text-base font-normal"></textarea>
          </label>
          <label class="flex flex-col gap-1 text-sm font-bold">Foto (opcional)
            <input type="file" accept="image/*" (change)="pick($event)" class="min-h-11 font-normal">
            <span class="font-normal text-[#5f5866]">Se guarda solo en este dispositivo.</span>
          </label>
          @if (preview(); as url) {
            <img [src]="url" alt="Foto del artículo" class="max-h-48 self-center rounded-2xl">
            <button type="button" (click)="removePhoto()" class="min-h-11 font-bold text-azul-texto">Quitar foto</button>
          }
          <button type="submit" [disabled]="submission.busy()" class="min-h-[50px] rounded-full bg-[#8a4a58] text-lg font-bold text-white disabled:opacity-60">Guardar</button>
          @if (id()) {
            <button type="button" (click)="remove()" [disabled]="submission.busy()" class="min-h-11 font-bold text-red-700">
              {{ confirming() ? 'Confirmar borrado' : 'Borrar' }}
            </button>
          }
        </form>
      }
    </app-inventory-shell>
  `,
})
export class ItemPage implements OnDestroy {
  private readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  private readonly photos = inject(Photos);
  /** Llegan de la ruta: el artículo a editar y la sección desde la que se añade. */
  readonly id = input<string>();
  readonly seccion = input<string>();

  protected readonly submission = new Submission();
  protected readonly categories = CATEGORIES;
  protected readonly statuses = STATUSES;
  protected readonly field = 'min-h-[46px] w-full rounded-full border-2 border-azul bg-white px-4 text-base font-normal';
  readonly form = signal<ItemData>(BLANK);
  protected readonly loaded = signal(false);
  protected readonly nameMissing = signal(false);
  protected readonly confirming = signal(false);

  protected readonly sections = computed(() => this.store.snapshot()?.sections ?? []);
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
    // El formulario se rellena una sola vez: recargar el inventario no pisa lo escrito
    effect(() => {
      const snapshot = this.store.snapshot();
      if (!snapshot || untracked(this.loaded)) return;
      const id = this.id();
      if (id) {
        const item = snapshot.items.find((i) => i.id === Number(id));
        if (!item) return;
        this.form.set({ ...item });
      } else {
        const section = snapshot.sections.find((s) => s.id === Number(this.seccion()));
        this.form.set({ ...BLANK, sectionIds: section ? [section.id] : [] });
      }
      this.loaded.set(true);
    });
  }

  value(event: Event): string {
    return (event.target as HTMLInputElement).value;
  }

  checked(event: Event): boolean {
    return (event.target as HTMLInputElement).checked;
  }

  category(event: Event): Category {
    return this.value(event) as Category;
  }

  set<K extends keyof ItemData>(key: K, value: ItemData[K]): void {
    this.form.update((form) => ({ ...form, [key]: value }));
  }

  step(by: number): void {
    this.set('quantity', Math.min(999, Math.max(0, this.form().quantity + by)));
  }

  inSection(id: number): boolean {
    return this.form().sectionIds.includes(id);
  }

  toggle(id: number): void {
    const ids = this.form().sectionIds;
    this.set('sectionIds', this.inSection(id) ? ids.filter((i) => i !== id) : [...ids, id]);
  }

  async pick(event: Event): Promise<void> {
    const file = (event.target as HTMLInputElement).files?.[0];
    if (!file) return;
    await this.submission.run(async () => {
      const blob = await shrink(file);
      this.discard();
      this.photo.set({ blob, url: URL.createObjectURL(blob) });
    });
  }

  removePhoto(): void {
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

  async save(event: Event): Promise<void> {
    event.preventDefault();
    this.nameMissing.set(!this.form().name.trim());
    if (this.nameMissing()) return;
    const id = this.id();
    await this.submission.run(async () => {
      const item = await this.store.saveItem(this.form(), id ? Number(id) : this.created);
      this.created = item.id;
      const picked = this.photo();
      if (picked !== undefined) await this.photos.save(item.id, picked?.blob ?? null);
      await this.router.navigateByUrl('/inventario');
    });
  }

  async remove(): Promise<void> {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.store.deleteItem(Number(this.id()));
      // Si no se puede borrar la foto, el artículo ya no está y no se ve en ningún sitio
      await this.photos.save(Number(this.id()), null).catch(() => undefined);
      await this.router.navigateByUrl('/inventario');
    });
  }
}
