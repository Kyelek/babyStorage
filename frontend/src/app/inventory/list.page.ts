import { Component, computed, inject, input, linkedSignal, signal, untracked } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Entry, EntryGroup } from '../core/inventory.store';
import { Hand } from '../core/hand';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Icon } from '../ui/icon';
import { Sheet } from '../ui/sheet';
import { InventoryBase } from './inventory-base';

const GROUPS: Choice<EntryGroup>[] = [{ value: 'BABY', label: 'Bebé' }, { value: 'MOM', label: 'Mamá' }, { value: 'PAPERS', label: 'Papeles' }];

/** Una lista para marcar. Lo que queda por preparar sale primero. */
@Component({
  selector: 'app-list',
  imports: [RouterLink, Sheet, Icon, ChoiceGroup],
  template: `
    <app-sheet active="inventario" [heading]="section()?.name ?? 'Lista'" [submission]="submission" [ready]="loaded()" (retry)="load()">
      @if (section(); as s) {
        <section class="marco">
          <p class="mb-1.5 font-titulo text-[22px] font-extrabold leading-tight text-[#8a4a58]">{{ ready() }} de {{ s.entries.length }} preparadas</p>
          <span aria-hidden="true" class="block h-2.5 overflow-hidden rounded-full bg-rosa-claro"><span class="block h-2.5 rounded-full bg-[#8a4a58]" [style.width.%]="s.entries.length ? (ready() * 100) / s.entries.length : 0"></span></span>
        </section>
        @for (entry of entries(); track entry.id) {
          <div class="fila shrink-0 !py-1 !pr-1.5" [class.flex-row-reverse]="hand.left()" [class.mt-auto]="$first">
            <button type="button" [attr.aria-pressed]="entry.ready" (click)="toggle(entry)" [disabled]="editing()" class="flex min-h-[46px] min-w-0 flex-1 touch-manipulation items-center gap-2.5 text-left leading-tight" [class.flex-row-reverse]="hand.left()">
              <span class="min-w-0 flex-1 break-words"><span class="block font-bold" [class]="entry.ready ? 'gris line-through' : ''">{{ entry.name }}</span>
                @if (note(entry); as text) { <span class="gris block text-[13px]">{{ text }}</span> }</span>
              @if (!editing()) {
                <span aria-hidden="true" class="grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 text-white" [class]="entry.ready ? 'border-[#8a4a58] bg-[#8a4a58]' : 'border-azul bg-white'"><app-icon name="ok" [size]="20" [weight]="3" /></span>
              }
            </button>
            @if (editing()) {
              @if (!missing(entry)) {
                <button type="button" (click)="miss(entry)" [disabled]="submission.busy()" [attr.aria-label]="'Me falta: ' + entry.name" class="min-h-[46px] shrink-0 rounded-full bg-rosa-claro px-3 text-sm font-bold text-[#8a4a58]">Me falta</button>
              }
              <button type="button" (click)="remove(entry)" [disabled]="submission.busy()" [attr.aria-label]="'Quitar ' + entry.name" class="grid h-[46px] w-[46px] shrink-0 place-items-center rounded-full bg-[#e6f0f7] text-red-700"><app-icon name="borrar" [size]="22" /></button>
            }
          </div>
        } @empty {
          <p class="gris mt-4 text-center">Esta lista está vacía.</p>
        }
        @if (editing()) {
          <a routerLink="/inventario/articulo/nuevo" [queryParams]="{ seccion: s.id }" class="secundario shrink-0">+ Artículo nuevo en esta lista</a>
          @if (s.kind === 'CUSTOM') {
            <button type="button" (click)="deleteList()" [disabled]="submission.busy()" class="min-h-12 shrink-0 font-bold text-red-700">{{ confirming() ? '¿Seguro? Borrar la lista' : 'Borrar la lista' }}</button>
          }
        }
      } @else {
        <p class="gris">Esa lista ya no existe.</p>
      }
      <div opciones class="contents">
        @if (section(); as s) {
          @if (s.kind === 'HOSPITAL') { <app-choice label="Grupos" [options]="groups()" [columns]="3" [value]="group()" (pick)="group.set($event)" /> }
          @if (adding()) {
            <form (submit)="add($event)" class="flex flex-col gap-2" novalidate>
              <input aria-label="Añadir a la lista" maxlength="80" placeholder="¿Qué añadimos?" autocomplete="off" class="campo">
              <div class="grid grid-cols-2 gap-2">
                <button type="button" (click)="adding.set(false)" class="secundario">Cerrar</button>
                <button type="submit" [disabled]="submission.busy()" class="principal min-h-[54px] text-[17px]">Añadir</button>
              </div>
            </form>
          } @else {
            <button type="button" (click)="editing.set(!editing())" class="secundario min-h-[50px]">{{ editing() ? 'He terminado de cambiar' : 'Cambiar la lista' }}</button>
            <button type="button" (click)="adding.set(true)" class="principal">+ Añadir a la lista</button>
          }
        } @else {
          <a routerLink="/inventario" class="principal">Volver al inventario</a>
        }
      </div>
    </app-sheet>
  `,
})
export class ListPage extends InventoryBase {
  private readonly router = inject(Router);
  protected readonly hand = inject(Hand);
  /** Llega de la ruta. */
  readonly id = input.required<string>();
  protected readonly group = signal<EntryGroup>('BABY');
  /** Para quitar cosas o marcar que faltan, sin llenar de botones la lista de siempre. */
  protected readonly editing = signal(false);
  protected readonly adding = signal(false);
  protected readonly confirming = signal(false);

  protected readonly section = computed(() => this.sections().find((s) => s.id === Number(this.id())));
  protected readonly ready = computed(() => this.section()?.entries.filter((e) => e.ready).length ?? 0);
  /** Lo que ya estaba preparado al entrar va al final. Al marcar nada se mueve de sitio bajo el dedo. */
  private readonly before = linkedSignal({
    source: () => [this.loaded(), this.group()],
    computation: () => untracked(() => new Set(this.section()?.entries.filter((e) => e.ready).map((e) => e.id))),
  });
  protected readonly entries = computed(() => {
    const section = this.section();
    if (!section) return [];
    const list = section.kind === 'HOSPITAL' ? section.entries.filter((e) => e.group === this.group()) : section.entries;
    const last = (entry: Entry) => Number(this.before().has(entry.id));
    return [...list].sort((a, b) => last(a) - last(b));
  });
  protected readonly groups = computed(() => GROUPS.map(({ value, label }) => {
    const list = this.section()?.entries.filter((e) => e.group === value) ?? [];
    return { value, label: `${label} ${list.filter((e) => e.ready).length}/${list.length}` };
  }));

  private item(entry: Entry) {
    return this.items().find((i) => i.id === entry.itemId);
  }

  protected missing(entry: Entry): boolean {
    return this.item(entry)?.status === 'MISSING';
  }

  protected note(entry: Entry): string {
    const item = this.item(entry);
    if (!item) return '';
    if (item.status === 'MISSING') return 'Me falta';
    return item.giftedBy ? `Regalo de ${item.giftedBy}` : 'En el inventario';
  }

  protected toggle(entry: Entry): Promise<void> {
    return this.submission.quick(() => this.store.setReady(this.section()!.id, entry.id, !entry.ready));
  }

  protected miss(entry: Entry): Promise<void> {
    return this.submission.run(() => this.store.markMissing(this.section()!.id, entry.id));
  }

  protected remove(entry: Entry): Promise<void> {
    return this.submission.run(() => this.store.deleteEntry(this.section()!.id, entry.id));
  }

  protected async add(event: Event): Promise<void> {
    event.preventDefault();
    const field = (event.target as HTMLFormElement).querySelector('input')!;
    const name = field.value.trim();
    if (!name) return;
    const section = this.section()!;
    await this.submission.run(async () => {
      await this.store.addEntry(section.id, name, section.kind === 'HOSPITAL' ? this.group() : null);
      field.value = '';
    });
  }

  protected async deleteList(): Promise<void> {
    if (!this.confirming()) {
      this.confirming.set(true);
      return;
    }
    await this.submission.run(async () => {
      await this.store.deleteSection(this.section()!.id);
      await this.router.navigateByUrl('/inventario');
    });
  }
}
