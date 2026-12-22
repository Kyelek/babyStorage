import { Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Entry, EntryGroup, InventoryStore } from '../core/inventory.store';
import { Submission } from '../core/submission';
import { PageShell } from './page-shell';

const GROUPS: { value: EntryGroup; label: string }[] = [
  { value: 'BABY', label: 'Bebé' },
  { value: 'MOM', label: 'Mamá' },
  { value: 'PAPERS', label: 'Papeles' },
];

/** Una lista para marcar: bolsa del hospital, llegada a casa o una propia. */
@Component({
  selector: 'app-section',
  imports: [RouterLink, PageShell],
  template: `
    <app-inventory-shell [heading]="section()?.name ?? 'Sección'" [submission]="submission">
      @if (section(); as s) {
        <section class="flex flex-col gap-2 rounded-[20px] border-[5px] border-azul bg-white p-3.5 shadow-[inset_0_0_0_4px_#f8dcdf]">
          <b class="font-titulo text-[22px] text-[#8a4a58]">{{ ready() }} de {{ s.entries.length }} preparadas</b>
          <span aria-hidden="true" class="block h-2.5 overflow-hidden rounded-full bg-[#f8dcdf]">
            <span class="block h-2.5 rounded-full bg-[#8a4a58]" [style.width.%]="s.entries.length ? (ready() * 100) / s.entries.length : 0"></span>
          </span>
          @if (s.kind !== 'CUSTOM') {
            <span class="text-[13px] text-[#5f5866]">Lista sugerida: quita o añade lo que quieras.</span>
          }
        </section>

        @if (s.kind === 'HOSPITAL') {
          <div role="group" aria-label="Grupos" class="grid grid-cols-3 gap-2">
            @for (option of groups; track option.value) {
              <button type="button" [attr.aria-pressed]="group() === option.value" (click)="group.set(option.value)"
                class="min-h-11 rounded-full border-2 text-sm font-bold"
                [class]="group() === option.value ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : 'border-azul bg-white'">
                {{ option.label }} · {{ count(option.value) }}
              </button>
            }
          </div>
        }

        @for (entry of entries(); track entry.id) {
          <div class="flex min-h-[52px] items-center gap-2 rounded-2xl border border-[#f4d3d6] bg-white py-1 pl-3 pr-1">
            <button type="button" [attr.aria-pressed]="entry.ready" (click)="toggle(entry)" class="flex min-h-11 min-w-0 flex-1 items-center gap-3 text-left">
              <span aria-hidden="true" class="grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full border-2 text-sm text-white"
                [class]="entry.ready ? 'border-[#8a4a58] bg-[#8a4a58]' : 'border-azul bg-white'">{{ entry.ready ? '✓' : '' }}</span>
              <span class="flex min-w-0 flex-col">
                <span class="font-bold" [class.line-through]="entry.ready">{{ entry.name }}</span>
                <span class="text-[13px] text-[#5f5866]">{{ note(entry) }}</span>
              </span>
            </button>
            @if (!missing(entry)) {
              <button type="button" (click)="miss(entry)" [disabled]="submission.busy()" [attr.aria-label]="'Me falta: ' + entry.name"
                class="min-h-11 shrink-0 rounded-full bg-[#f8dcdf] px-3 text-xs font-bold text-[#8a4a58]">Me falta</button>
            }
            <button type="button" (click)="remove(entry)" [disabled]="submission.busy()" [attr.aria-label]="'Quitar ' + entry.name"
              class="h-11 w-9 shrink-0 text-xl text-[#5f5866]">×</button>
          </div>
        } @empty {
          <p class="text-center text-[#5f5866]">Esta lista está vacía.</p>
        }

        <form (submit)="add($event)" class="flex gap-2">
          <input aria-label="Añadir a la lista" placeholder="Añadir a la lista" maxlength="80"
            class="min-h-12 min-w-0 flex-1 rounded-full border-2 border-azul bg-white px-4">
          <button type="submit" [disabled]="submission.busy()" class="min-h-12 rounded-full bg-[#8a4a58] px-5 font-bold text-white">Añadir</button>
        </form>
        <a routerLink="/inventario/articulo/nuevo" [queryParams]="{ seccion: s.id }"
          class="flex min-h-12 items-center justify-center rounded-full border-2 border-dashed border-azul font-bold text-azul-texto">+ Artículo nuevo en esta sección</a>
        @if (s.kind === 'CUSTOM') {
          <button type="button" (click)="deleteSection()" [disabled]="submission.busy()" class="min-h-11 font-bold text-red-700">
            {{ confirming() ? 'Confirmar: borrar la sección' : 'Borrar sección' }}
          </button>
        }
      } @else {
        <p class="text-center text-[#5f5866]">Esa sección ya no existe.</p>
      }
    </app-inventory-shell>
  `,
})
export class SectionPage {
  private readonly store = inject(InventoryStore);
  private readonly router = inject(Router);
  /** Llega de la ruta. */
  readonly id = input.required<string>();
  protected readonly submission = new Submission();
  protected readonly groups = GROUPS;
  protected readonly group = signal<EntryGroup>('BABY');
  protected readonly confirming = signal(false);

  protected readonly section = computed(() => this.store.snapshot()?.sections.find((s) => s.id === Number(this.id())));
  protected readonly ready = computed(() => this.section()?.entries.filter((e) => e.ready).length ?? 0);
  protected readonly entries = computed(() => {
    const section = this.section();
    if (!section) return [];
    return section.kind === 'HOSPITAL' ? section.entries.filter((e) => e.group === this.group()) : section.entries;
  });

  count(group: EntryGroup): string {
    const list = this.section()?.entries.filter((e) => e.group === group) ?? [];
    return `${list.filter((e) => e.ready).length}/${list.length}`;
  }

  private item(entry: Entry) {
    return this.store.snapshot()?.items.find((i) => i.id === entry.itemId);
  }

  missing(entry: Entry): boolean {
    return this.item(entry)?.status === 'MISSING';
  }

  note(entry: Entry): string {
    const item = this.item(entry);
    if (!item) return '';
    if (item.status === 'MISSING') return 'Me falta';
    return item.giftedBy ? `Regalo de ${item.giftedBy}` : 'En el inventario';
  }

  toggle(entry: Entry): Promise<void> {
    return this.submission.run(() => this.store.setReady(this.section()!.id, entry.id, !entry.ready));
  }

  miss(entry: Entry): Promise<void> {
    return this.submission.run(() => this.store.markMissing(this.section()!.id, entry.id));
  }

  remove(entry: Entry): Promise<void> {
    return this.submission.run(() => this.store.deleteEntry(this.section()!.id, entry.id));
  }

  async add(event: Event): Promise<void> {
    event.preventDefault();
    const input = (event.target as HTMLFormElement).querySelector('input')!;
    const name = input.value.trim();
    if (!name) return;
    const section = this.section()!;
    await this.submission.run(async () => {
      await this.store.addEntry(section.id, name, section.kind === 'HOSPITAL' ? this.group() : null);
      input.value = '';
    });
  }

  async deleteSection(): Promise<void> {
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
