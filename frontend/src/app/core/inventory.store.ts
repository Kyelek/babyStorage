import { HttpClient } from '@angular/common/http';
import { inject } from '@angular/core';
import { patchState, signalStore, withMethods, withState } from '@ngrx/signals';
import { firstValueFrom } from 'rxjs';

export type Category = 'CLOTHING' | 'OUTINGS' | 'HYGIENE' | 'SLEEP' | 'FEEDING' | 'TOYS' | 'OTHER';
export type ItemStatus = 'MISSING' | 'NEW' | 'IN_USE' | 'STORED';
export type SectionKind = 'HOSPITAL' | 'HOME' | 'CUSTOM';
export type EntryGroup = 'BABY' | 'MOM' | 'PAPERS';

export interface ItemData {
  name: string;
  category: Category;
  size: string | null;
  quantity: number;
  giftedBy: string | null;
  thanked: boolean;
  status: ItemStatus;
  notes: string | null;
  photoUrl: string | null;
  sectionIds: number[];
}

export interface Item extends ItemData {
  id: number;
}

export interface Entry {
  id: number;
  itemId: number | null;
  name: string;
  group: EntryGroup | null;
  ready: boolean;
}

export interface Section {
  id: number;
  kind: SectionKind;
  name: string;
  entries: Entry[];
}

export interface Snapshot {
  items: Item[];
  sections: Section[];
  photos: boolean;
}

export const CATEGORIES: { value: Category; label: string }[] = [
  { value: 'CLOTHING', label: 'Ropa' },
  { value: 'OUTINGS', label: 'Paseo' },
  { value: 'HYGIENE', label: 'Higiene' },
  { value: 'SLEEP', label: 'Sueño' },
  { value: 'FEEDING', label: 'Alimentación' },
  { value: 'TOYS', label: 'Juguetes' },
  { value: 'OTHER', label: 'Otros' },
];

export const STATUSES: { value: ItemStatus; label: string }[] = [
  { value: 'MISSING', label: 'Me falta' },
  { value: 'NEW', label: 'Nuevo' },
  { value: 'IN_USE', label: 'En uso' },
  { value: 'STORED', label: 'Ya no le vale' },
];

export const statusLabel = (status: ItemStatus) => STATUSES.find((s) => s.value === status)!.label;

/** Sin distinguir mayúsculas ni tildes. */
const plain = (text: string) => text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();

export function matches(item: Item, text: string): boolean {
  const wanted = plain(text.trim());
  return plain(item.name).includes(wanted) || plain(item.giftedBy ?? '').includes(wanted);
}

const URL = '/api/inventory';

/** El inventario compartido. Cada cambio se guarda y se vuelve a pedir entero. */
export const InventoryStore = signalStore(
  { providedIn: 'root' },
  withState<{ snapshot: Snapshot | null }>({ snapshot: null }),
  withMethods((store, http = inject(HttpClient)) => {
    const load = async () => patchState(store, { snapshot: await firstValueFrom(http.get<Snapshot>(URL)) });
    const change = async <T>(request: Parameters<typeof firstValueFrom<T>>[0]): Promise<T> => {
      const result = await firstValueFrom(request);
      await load();
      return result;
    };

    return {
      load,

      saveItem(data: ItemData, id?: number): Promise<Item> {
        // La API rechaza campos de más, y al editar llega el artículo entero con su id
        const { id: _, ...body } = data as ItemData & { id?: number };
        return change(id ? http.put<Item>(`${URL}/items/${id}`, body) : http.post<Item>(`${URL}/items`, body));
      },
      deleteItem(id: number) {
        return change(http.delete(`${URL}/items/${id}`));
      },
      addSection(name: string) {
        return change(http.post<Section>(`${URL}/sections`, { name }));
      },
      deleteSection(id: number) {
        return change(http.delete(`${URL}/sections/${id}`));
      },
      addEntry(section: number, name: string, group: EntryGroup | null) {
        return change(http.post<Section>(`${URL}/sections/${section}/entries`, { name, group }));
      },
      setReady(section: number, entry: number, ready: boolean) {
        return change(http.put<Section>(`${URL}/sections/${section}/entries/${entry}`, { ready }));
      },
      markMissing(section: number, entry: number) {
        return change(http.post<Item>(`${URL}/sections/${section}/entries/${entry}/missing`, null));
      },
      deleteEntry(section: number, entry: number) {
        return change(http.delete(`${URL}/sections/${section}/entries/${entry}`));
      },

      /** Sube la foto a Cloudinary con una firma del servidor y devuelve su dirección. */
      async uploadPhoto(file: File): Promise<string> {
        const signed = await firstValueFrom(
          http.post<{ cloudName: string; apiKey: string; timestamp: number; folder: string; signature: string }>(
            `${URL}/photo-signature`,
            null,
          ),
        );
        const body = new FormData();
        body.set('file', file);
        body.set('api_key', signed.apiKey);
        body.set('timestamp', String(signed.timestamp));
        body.set('folder', signed.folder);
        body.set('signature', signed.signature);
        const { secure_url } = await firstValueFrom(
          http.post<{ secure_url: string }>(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, body),
        );
        return secure_url;
      },

      /** Al salir, para que la siguiente cuenta no vea este inventario. */
      clear(): void {
        patchState(store, { snapshot: null });
      },
    };
  }),
);
