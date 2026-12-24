import { Component, computed, ElementRef, inject, OnInit, signal, viewChild } from '@angular/core';
import { Ask } from '../ask/ask';
import { Flow } from '../ask/flow';
import { Option, Question } from '../ask/question';
import { CATEGORIES, Category, Entry, InventoryStore, Item, ItemData, ItemStatus, matches, Section, statusLabel } from '../core/inventory.store';
import { Live } from '../core/live';
import { Photos, shrink } from '../core/photos';
import { shareText } from '../core/share';
import { Submission } from '../core/submission';

const BLANK_ITEM: ItemData = {
  name: '', category: 'OTHER', size: null, quantity: 1, giftedBy: null, thanked: false, status: 'NEW', notes: null, sectionIds: [],
};

/** Los nombres más comunes de cada tipo, para no tener que escribir. */
const NAMES: Record<Category, [string, string]> = {
  CLOTHING: ['Pijama', 'Body'],
  OUTINGS: ['Mochila', 'Carrito'],
  HYGIENE: ['Toallitas', 'Pañales'],
  SLEEP: ['Saco de dormir', 'Manta'],
  FEEDING: ['Babero', 'Biberón'],
  TOYS: ['Sonajero', 'Peluche'],
  OTHER: ['Termómetro', 'Vigilabebés'],
};

const FILTERS: { label: string; includes: (item: Item) => boolean }[] = [
  { label: 'Todo', includes: () => true },
  ...CATEGORIES.map(({ value, label }) => ({ label, includes: (item: Item) => item.category === value })),
  { label: 'Regalos', includes: (item) => !!item.giftedBy },
  { label: 'Ya no le vale', includes: (item) => item.status === 'STORED' },
];

type TextKey = 'name' | 'size' | 'giftedBy' | 'notes';
const TEXTS: Record<TextKey, { question: string; max: number }> = {
  name: { question: '¿Cómo se llama?', max: 80 },
  size: { question: '¿Qué talla o edad?', max: 30 },
  giftedBy: { question: '¿Quién lo regala?', max: 80 },
  notes: { question: '¿Qué quieres apuntar?', max: 1000 },
};

interface Answers {
  /** El artículo elegido. */
  id: number;
  filter: number;
  query: string;
  item: ItemData;
  key: TextKey;
  text: string;
  /** La lista que se repasa, sus líneas por revisar y lo que va faltando. */
  section: number;
  queue: number[];
  at: number;
  missing: string[];
}

const BLANK: Answers = { id: 0, filter: 0, query: '', item: BLANK_ITEM, key: 'name', text: '', section: 0, queue: [], at: 0, missing: [] };

const matchesQuery = (item: Item, query: string) => !query.trim() || matches(item, query);

/** Las cosas del bebé: ver lo que hay, repasar listas y añadir. */
@Component({
  selector: 'app-things',
  imports: [Ask],
  template: `
    <app-ask [view]="view()" [trail]="flow.trail()" [submission]="submission" [problem]="problem()" [notice]="notice()" [ready]="!!store.snapshot()"
      [canBack]="flow.step() !== 'hecho'" (back)="back()" (retry)="load()" />
    <input #file type="file" accept="image/*" aria-label="Foto" class="hidden" (change)="photo($event)">
  `,
})
export class ThingsPage implements OnInit {
  protected readonly store = inject(InventoryStore);
  private readonly photos = inject(Photos);
  private readonly file = viewChild.required<ElementRef<HTMLInputElement>>('file');
  protected readonly submission = new Submission();
  protected readonly problem = signal('');
  protected readonly notice = signal('');
  protected readonly flow = new Flow<Answers>('menu', BLANK, () => '/inicio');
  private readonly saved = signal<{ text: string; note: string; undo: () => Promise<unknown> } | null>(null);

  private readonly items = computed(() => this.store.snapshot()?.items ?? []);
  private readonly sections = computed(() => this.store.snapshot()?.sections ?? []);
  private readonly missing = computed(() => this.items().filter((i) => i.status === 'MISSING'));
  private readonly unthanked = computed(() => this.items().filter((i) => i.giftedBy && !i.thanked && i.status !== 'MISSING'));
  private readonly found = computed(() => {
    const { filter, query } = this.flow.data();
    return this.items().filter((i) => FILTERS[filter].includes(i) && matchesQuery(i, query));
  });
  private readonly current = computed(() => this.items().find((i) => i.id === this.flow.data().id));

  constructor() {
    inject(Live).on('inventory', () => this.store.load());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    return this.submission.run(async () => {
      await this.store.load();
      await this.photos.load();
    });
  }

  protected back(): void {
    this.problem.set('');
    this.notice.set('');
    this.flow.back();
  }

  protected readonly view = computed<Question>(() => {
    const { flow } = this;
    const data = flow.data();
    const ask = (title: string, question: string, options: Option[], note?: string): Question => ({ title, icon: 'cosas', question, options, note });
    const go = (step: string, changes: Partial<Answers> = {}, mark?: string) => () => {
      this.problem.set('');
      this.notice.set('');
      flow.go(step, changes, mark);
    };
    const listo: Option = { label: 'Listo', act: () => flow.leave('/cosas') };
    const item = this.current();
    const gone = (): Question => ask('Sus cosas', 'Eso ya no está', [{ label: 'Volver', act: () => flow.leave('/cosas') }]);

    switch (flow.step()) {
      case 'menu':
        return ask('Sus cosas', '¿Qué quieres hacer?', [
          { label: 'Ver lo que hay', act: go('ver') },
          { label: 'Repasar listas', act: go('listas') },
          { label: 'Añadir algo', act: go('tipo1') },
        ]);

      // ---- Ver y cambiar
      case 'ver':
        return ask('Sus cosas', '¿Qué quieres ver?', [
          { label: 'Buscar algo', act: go('buscar', { query: '' }) },
          { label: 'Lo que me falta', act: go('falta', { id: 0 }) },
          { label: 'Lo que hay', act: go('hay', { id: 0, query: '', filter: 0 }) },
        ]);
      case 'buscar':
        return {
          title: 'Buscar', question: '¿Qué buscas?',
          field: { value: data.query, placeholder: 'Nombre o quién lo regaló', max: 80, set: (query) => flow.set({ query }) },
          options: [{ label: 'Buscar', act: go('hay', { id: 0, filter: 0 }) }],
        };
      case 'hay': {
        const list = this.found();
        const filter = { label: 'Elegir tipo', act: go('filtro') };
        const title = data.query.trim() ? `«${data.query.trim()}»` : FILTERS[data.filter].label;
        if (!list.length) return ask(title, 'Aquí no hay nada', [filter, { label: 'Añadir algo', act: go('tipo1') }]);
        const at = Math.max(0, list.findIndex((i) => i.id === data.id));
        return {
          title, question: '¿Cuál quieres?', rows: list.map((i, n) => this.row(i, n === at)),
          options: [
            filter,
            { label: 'Cambiar este', act: go('cambiar', { id: list[at].id }) },
            { label: 'Siguiente', act: () => flow.set({ id: list[(at + 1) % list.length].id }) },
          ],
        };
      }
      case 'filtro':
        return {
          title: 'Elegir tipo', question: '¿Qué tipo de cosas?', value: FILTERS[data.filter].label,
          less: () => flow.set({ filter: (data.filter + FILTERS.length - 1) % FILTERS.length }),
          more: () => flow.set({ filter: (data.filter + 1) % FILTERS.length }),
          options: [{ label: 'Ver esto', act: go('hay', { id: 0, query: '' }) }],
        };
      case 'cambiar':
        return item ? {
          ...ask(item.name, '¿Qué cambiamos?', [
            { label: 'Otra cosa', act: go('otra') },
            { label: 'Cuántos hay', act: go('cuantosHay', { item }) },
            { label: 'Su estado', act: go('estado') },
          ], `${item.quantity} ud. · ${statusLabel(item.status)}`),
          image: this.photos.url(item.id),
        } : gone();
      case 'estado': {
        if (!item) return gone();
        const to = (status: ItemStatus): Option => ({ label: statusLabel(status), act: () => this.update(item, { status }) });
        // Tres como mucho: el estado que ya tiene no hace falta
        const rest = (['STORED', 'MISSING', 'IN_USE', 'NEW'] as const).filter((status) => status !== item.status);
        return { ...ask(item.name, '¿Cómo está ahora?', rest.map(to), `Hasta ahora: ${statusLabel(item.status)}.`), equal: true };
      }
      case 'cuantosHay':
        return item ? this.count(item.name, '¿Cuántos hay?', 0, { label: 'Guardar', act: () => this.update(item, { quantity: data.item.quantity }) }) : gone();
      case 'otra':
        return item ? ask(item.name, '¿Qué cambiamos?', [
          { label: 'Borrarlo', danger: true, act: go('borrar') },
          { label: 'La foto', act: go('foto') },
          { label: 'Sus datos', act: go('datos') },
        ]) : gone();
      case 'datos':
        return item ? ask(item.name, '¿Qué dato?', [
          { label: 'Una nota', act: this.write(item, 'notes') },
          { label: 'La talla', act: this.write(item, 'size') },
          { label: 'El nombre o de quién es', act: go('datos2') },
        ]) : gone();
      case 'datos2':
        return item ? ask(item.name, '¿Qué dato?', [
          { label: 'Quién lo regala', act: this.write(item, 'giftedBy') },
          { label: 'El nombre', act: this.write(item, 'name') },
        ]) : gone();
      case 'texto':
        return item ? this.text(item.name, 'Guardar', () => this.update(item, { [data.key]: data.text.trim() || null }), data.key === 'name') : gone();
      case 'foto': {
        if (!item) return gone();
        const url = this.photos.url(item.id);
        return {
          ...ask(item.name, url ? '¿Qué hacemos con la foto?' : '¿Le ponemos una foto?', [
            url ? { label: 'Quitarla', danger: true, act: () => this.savePhoto(item, null) } : { label: 'No', act: () => flow.back() },
            { label: url ? 'Cambiarla' : 'Sí, elegir foto', act: () => this.file().nativeElement.click() },
          ], 'Se guarda solo en este dispositivo.'),
          image: url,
        };
      }
      case 'borrar':
        return item ? ask(item.name, '¿Seguro que lo borramos?', [
          { label: 'Sí, borrar', danger: true, act: () => this.remove(item) },
          { label: 'No', act: () => flow.back() },
        ]) : gone();
      case 'falta': {
        const list = this.missing();
        if (!list.length) return { ...ask('Lo que me falta', '¡No te falta nada!', [listo]), icon: 'ok' };
        const at = Math.max(0, list.findIndex((i) => i.id === data.id));
        return {
          title: 'Lo que me falta', question: `¿Ya tienes «${list[at].name}»?`, rows: list.map((i, n) => this.row(i, n === at)),
          options: [
            { label: 'Compartir la lista', act: () => this.share(list) },
            ...(list.length > 1 ? [{ label: 'Todavía no', act: () => flow.set({ id: list[(at + 1) % list.length].id }) }] : []),
            { label: 'Sí, ya lo tengo', act: () => this.got(list[at]) },
          ],
        };
      }

      // ---- Repasar
      case 'listas': {
        const lists = [
          ...this.sections().map((s) => ({ id: s.id, title: s.name, detail: `${s.entries.filter((e) => e.ready).length} de ${s.entries.length}`, start: () => this.review(s) })),
          ...(this.unthanked().length ? [{
            id: -1, title: 'Dar las gracias', detail: `${this.unthanked().length} por dar`,
            start: () => flow.go('gracias', { queue: this.unthanked().map((i) => i.id), at: 0, missing: [] }),
          }] : []),
        ];
        const at = Math.max(0, lists.findIndex((l) => l.id === data.section));
        return {
          title: 'Repasar', question: '¿Qué lista?',
          rows: lists.map((l, n) => ({ id: l.id, title: l.title, detail: l.detail, on: n === at, pick: () => flow.set({ section: l.id }) })),
          options: [
            { label: 'Lista nueva', act: go('listaNueva', { text: '' }) },
            ...(lists.length > 1 ? [{ label: 'Siguiente', act: () => flow.set({ section: lists[(at + 1) % lists.length].id }) }] : []),
            ...(lists.length ? [{ label: 'Repasar esta', act: lists[at].start }] : []),
          ],
        };
      }
      case 'listaNueva':
        return {
          title: 'Lista nueva', question: '¿Cómo se llama la lista?',
          field: { value: data.text, placeholder: 'Escríbelo o díctalo', max: 40, set: (text) => flow.set({ text }) },
          options: [{ label: 'Crear', act: () => this.needs(data.text, () => this.addSection(data.text.trim())) }],
        };
      case 'repaso': {
        const section = this.section();
        const entry = section?.entries.find((e) => e.id === data.queue[data.at]);
        if (!section || !entry) return gone();
        const left = data.queue.length - data.at;
        const ready = section.entries.filter((e) => e.ready).length;
        return {
          title: section.name, item: entry.name, left: left === 1 ? 'La última' : `Quedan ${left}`, progress: (ready * 100) / section.entries.length,
          question: section.kind === 'HOSPITAL' ? '¿Ya está en la bolsa?' : '¿Ya está lista?',
          options: [
            { label: 'Quitar de la lista', act: () => this.answer(section, entry, 'quitar') },
            { label: 'No, me falta', act: () => this.answer(section, entry, 'falta') },
            { label: 'Sí, lista', act: () => this.answer(section, entry, 'lista') },
          ],
        };
      }
      case 'finRepaso': {
        const section = this.section();
        if (!section) return gone();
        const left = section.entries.filter((e) => !e.ready);
        return {
          ...ask(section.name, !section.entries.length ? 'Esta lista está vacía' : left.length ? `Te falta: ${left.slice(0, 3).map((e) => e.name).join(', ')}${left.length > 3 ? ` y ${left.length - 3} más` : ''}` : '¡Lista completa!', [
            section.kind === 'CUSTOM' ? { label: 'Borrar la lista', danger: true, act: go('borrarLista') } : { label: 'Compartir lo que falta', act: () => this.share(this.missing()) },
            { label: 'Añadir a la lista', act: go('apuntar', { text: '' }) },
            listo,
          ]),
          icon: 'ok',
        };
      }
      case 'apuntar':
        return {
          title: this.section()?.name ?? '', question: '¿Qué añadimos?',
          field: { value: data.text, placeholder: 'Escríbelo o díctalo', max: 80, set: (text) => flow.set({ text }) },
          options: [{ label: 'Añadir', act: () => this.needs(data.text, () => this.addEntry(data.text.trim())) }],
        };
      case 'borrarLista':
        return ask(this.section()?.name ?? '', '¿Seguro que borramos la lista?', [
          { label: 'Sí, borrar', danger: true, act: () => this.removeSection() },
          { label: 'No', act: () => flow.back() },
        ], 'Las cosas que ya tienes en el inventario no se borran.');
      case 'gracias': {
        const gift = this.items().find((i) => i.id === data.queue[data.at]);
        if (!gift) return gone();
        const left = data.queue.length - data.at;
        const next = () => (left > 1 ? flow.go('gracias', { at: data.at + 1 }) : flow.finish('finGracias'));
        return {
          title: 'Dar las gracias', item: `${gift.name}, de ${gift.giftedBy}`, left: left === 1 ? 'La última' : `Quedan ${left}`,
          progress: (data.at * 100) / data.queue.length, question: '¿Le has dado las gracias?',
          options: [
            { label: 'Todavía no', act: next },
            { label: 'Sí, dadas', act: () => this.submission.run(async () => { await this.store.saveItem({ ...gift, thanked: true }, gift.id); next(); }) },
          ],
        };
      }
      case 'finGracias': {
        const left = this.unthanked().length;
        return { ...ask('Dar las gracias', left ? `Te quedan ${left} por dar` : '¡Todas dadas!', [listo]), icon: 'ok' };
      }

      // ---- Añadir
      case 'tipo1':
        return ask('Añadir', '¿Es ropa?', [{ label: 'No, otra cosa', act: go('tipo2') }, this.category('CLOTHING', 'Sí, ropa')]);
      case 'tipo2':
        return ask('Añadir', '¿Para qué es?', [{ label: 'Otra cosa', act: go('tipo3') }, this.category('OUTINGS', 'Para salir'), this.category('SLEEP', 'Para dormir')]);
      case 'tipo3':
        return ask('Añadir', '¿Para qué es?', [{ label: 'Otra cosa', act: go('tipo4') }, this.category('HYGIENE', 'Para asearlo'), this.category('FEEDING', 'Para comer')]);
      case 'tipo4':
        return ask('Añadir', '¿Es para jugar?', [this.category('OTHER', 'No, otra cosa'), this.category('TOYS', 'Sí')]);
      case 'nombre':
        return ask('Añadir', '¿Qué es?', [
          { label: 'Otro nombre', act: go('otroNombre', { key: 'name', text: '' }) },
          ...NAMES[data.item.category].map((name) => ({ label: name, act: go('tengo', { item: { ...data.item, name } }, name) })),
        ]);
      case 'otroNombre':
        return this.text('Añadir', 'Seguir', () => flow.go('tengo', { item: { ...data.item, name: data.text.trim() } }, data.text.trim()), true);
      case 'tengo':
        return ask('Añadir', '¿Ya lo tienes?', [
          { label: 'No, me falta', act: () => this.create({ ...data.item, status: 'MISSING' }) },
          { label: 'Sí', act: go('cuantos') },
        ]);
      case 'cuantos':
        return this.count('Añadir', '¿Cuántos?', 1, { label: 'Así está bien', act: go('regalo', {}, `${data.item.quantity} ud.`) });
      case 'regalo':
        return ask('Añadir', '¿Es un regalo?', [
          { label: 'Sí', act: go(this.lastGiver() ? 'quien' : 'otraPersona', { key: 'giftedBy', text: '' }, 'Regalo') },
          { label: 'No', act: () => this.create(data.item) },
        ]);
      case 'quien': {
        const last = this.lastGiver()!;
        return ask('Añadir', '¿De quién?', [
          { label: 'Otra persona', act: go('otraPersona') },
          { label: last, act: () => this.create({ ...data.item, giftedBy: last }) },
        ]);
      }
      case 'otraPersona':
        return this.text('Añadir', 'Guardar', () => this.create({ ...data.item, giftedBy: data.text.trim() }), true);

      default:
        return {
          title: 'Guardado', icon: 'ok', question: this.saved()?.text ?? '', note: this.saved()?.note,
          options: [{ label: 'Deshacer', act: () => this.undo() }, listo],
        };
    }
  });

  private row(item: Item, on: boolean) {
    const detail = [`${item.quantity} ud.`, item.size, statusLabel(item.status), item.giftedBy && `de ${item.giftedBy}`].filter(Boolean).join(' · ');
    return { id: item.id, title: item.name, detail, photo: this.photos.url(item.id), on, pick: () => this.flow.set({ id: item.id }) };
  }

  private category(category: Category, label: string): Option {
    return { label, act: () => this.flow.go('nombre', { item: { ...BLANK_ITEM, category } }, CATEGORIES.find((c) => c.value === category)!.label) };
  }

  private count(title: string, question: string, min: number, option: Option): Question {
    const { item } = this.flow.data();
    const set = (quantity: number) => this.flow.set({ item: { ...item, quantity: Math.min(999, Math.max(min, quantity)) } });
    return { title, question, value: String(item.quantity), less: () => set(item.quantity - 1), more: () => set(item.quantity + 1), options: [option] };
  }

  private text(title: string, label: string, act: () => unknown, required: boolean): Question {
    const { key, text } = this.flow.data();
    return {
      title, question: TEXTS[key].question,
      field: { value: text, placeholder: 'Escríbelo o díctalo', max: TEXTS[key].max, set: (value) => this.flow.set({ text: value }) },
      options: [{ label, act: () => (required ? this.needs(text, act) : act()) }],
    };
  }

  private write(item: Item, key: TextKey): () => void {
    return () => this.flow.go('texto', { key, text: item[key] ?? '' });
  }

  private needs(text: string, action: () => unknown): unknown {
    this.problem.set(text.trim() ? '' : 'Escribe algo para seguir.');
    return text.trim() ? action() : undefined;
  }

  private lastGiver(): string | null {
    return this.items().find((i) => i.giftedBy)?.giftedBy ?? null;
  }

  private section(): Section | undefined {
    return this.sections().find((s) => s.id === this.flow.data().section);
  }

  // ---- Guardar

  private done(text: string, note: string, undo: () => Promise<unknown>): void {
    this.saved.set({ text, note, undo });
    this.flow.finish('hecho');
  }

  private create(data: ItemData): Promise<void> {
    return this.submission.run(async () => {
      const item = await this.store.saveItem(data);
      this.done(item.name, item.status === 'MISSING' ? 'En lo que te falta' : `${item.quantity} ud.${item.giftedBy ? ` · de ${item.giftedBy}` : ''}`, () => this.store.deleteItem(item.id));
    });
  }

  private update(item: Item, changes: Partial<ItemData>): Promise<void> {
    return this.submission.run(async () => {
      const after = await this.store.saveItem({ ...item, ...changes }, item.id);
      this.done(after.name, [`${after.quantity} ud.`, after.size, statusLabel(after.status), after.giftedBy && `de ${after.giftedBy}`, after.notes].filter(Boolean).join(' · '), () => this.store.saveItem(item, item.id));
    });
  }

  private got(item: Item): Promise<void> {
    return this.submission.run(async () => {
      await this.store.saveItem({ ...item, status: 'NEW' }, item.id);
    });
  }

  private remove(item: Item): Promise<void> {
    return this.submission.run(async () => {
      await this.store.deleteItem(item.id);
      // Si no se puede borrar la foto, el artículo ya no está y no se ve en ningún sitio
      await this.photos.save(item.id, null).catch(() => undefined);
      await this.flow.reset('hay', { ...BLANK, filter: this.flow.data().filter });
    });
  }

  protected async photo(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    const picked = input.files?.[0];
    const item = this.current();
    if (picked && item) await this.savePhoto(item, picked);
    input.value = '';
  }

  private savePhoto(item: Item, picked: Blob | null): Promise<void> {
    return this.submission.run(async () => this.photos.save(item.id, picked && (await shrink(picked))));
  }

  private undo(): Promise<void> {
    return this.submission.run(async () => {
      await this.saved()!.undo();
      await this.flow.leave('/cosas');
    });
  }

  private async share(items: Item[]): Promise<void> {
    if (!items.length) {
      this.notice.set('En tu inventario no te falta nada.');
      return;
    }
    const lines = items.map((i) => `• ${i.name}${i.giftedBy ? ` (lo regala ${i.giftedBy})` : ''}`);
    this.notice.set(await shareText({ text: `Lo que nos falta:\n${lines.join('\n')}` }));
  }

  // ---- Listas

  private review(section: Section): void {
    const queue = section.entries.filter((e) => !e.ready).map((e) => e.id);
    this.flow.go(queue.length ? 'repaso' : 'finRepaso', { section: section.id, queue, at: 0 });
  }

  private answer(section: Section, entry: Entry, answer: 'lista' | 'falta' | 'quitar'): Promise<void> {
    const item = this.items().find((i) => i.id === entry.itemId);
    return this.submission.run(async () => {
      if (answer === 'quitar') await this.store.deleteEntry(section.id, entry.id);
      else if (answer === 'lista') {
        if (item?.status === 'MISSING') await this.store.saveItem({ ...item, status: 'NEW' }, item.id);
        await this.store.setReady(section.id, entry.id, true);
      } else if (item?.status !== 'MISSING') await this.store.markMissing(section.id, entry.id);
      const { queue, at } = this.flow.data();
      // Lo que se quita deja de estar en la cola: al volver atrás no hay nada que enseñar de ello
      if (answer === 'quitar') {
        const rest = queue.filter((id) => id !== entry.id);
        if (at < rest.length) this.flow.set({ queue: rest });
        else this.flow.finish('finRepaso');
      } else if (at + 1 < queue.length) this.flow.go('repaso', { at: at + 1 });
      else this.flow.finish('finRepaso');
    });
  }

  private addSection(name: string): Promise<void> {
    return this.submission.run(async () => {
      const { id } = await this.store.addSection(name);
      await this.flow.reset('finRepaso', { section: id });
    });
  }

  private addEntry(name: string): Promise<void> {
    const section = this.section()!;
    return this.submission.run(async () => {
      await this.store.addEntry(section.id, name, section.kind === 'HOSPITAL' ? 'BABY' : null);
      await this.flow.reset('finRepaso');
    });
  }

  private removeSection(): Promise<void> {
    return this.submission.run(async () => {
      await this.store.deleteSection(this.section()!.id);
      await this.flow.reset('listas', { section: 0 });
    });
  }
}
