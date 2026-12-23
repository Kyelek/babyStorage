import { inject, Injectable, signal } from '@angular/core';
import { SessionStore } from './session.store';

const DB = 'mi-bebe-fotos';
const STORE = 'fotos';
/** Lado mayor de la foto guardada: de sobra para verla en el móvil. */
const MAX_SIDE = 1280;

const done = <T>(request: IDBRequest<T>) =>
  new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

async function store(mode: IDBTransactionMode): Promise<IDBObjectStore> {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE);
  return (await done(open)).transaction(STORE, mode).objectStore(STORE);
}

/** Reduce la foto. De paso se pierden sus metadatos, como el lugar donde se hizo. */
export async function shrink(file: Blob): Promise<Blob> {
  const image = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(image.width, image.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(image.width * scale);
  canvas.height = Math.round(image.height * scale);
  canvas.getContext('2d')!.drawImage(image, 0, 0, canvas.width, canvas.height);
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('No se ha podido leer la foto'))), 'image/jpeg', 0.8),
  );
}

/**
 * Las fotos de los artículos. Se guardan solo en este dispositivo (IndexedDB) y nunca se envían
 * a ningún servidor. Cada cuenta ve las suyas, y siguen ahí al salir y volver a entrar.
 */
@Injectable({ providedIn: 'root' })
export class Photos {
  private readonly session = inject(SessionStore);
  private readonly urls = signal(new Map<string, string>());

  private key(item: number): string {
    return `${this.session.account()?.id}:${item}`;
  }

  /** La dirección local de la foto de un artículo, si la tiene. */
  url(item: number): string | undefined {
    return this.urls().get(this.key(item));
  }

  async load(): Promise<void> {
    try {
      const photos = await store('readonly');
      const [keys, blobs] = await Promise.all([done(photos.getAllKeys()), done<Blob[]>(photos.getAll())]);
      this.urls().forEach((url) => URL.revokeObjectURL(url));
      this.urls.set(new Map(keys.map((key, i) => [String(key), URL.createObjectURL(blobs[i])])));
    } catch {
      // Sin almacenamiento (navegación privada, por ejemplo) el inventario funciona sin fotos
    }
  }

  async save(item: number, photo: Blob | null): Promise<void> {
    const photos = await store('readwrite');
    const request: IDBRequest = photo ? photos.put(photo, this.key(item)) : photos.delete(this.key(item));
    await done(request);
    // Pide al navegador que no las borre si le falta espacio
    if (photo) void navigator.storage?.persist?.();
    await this.load();
  }

  /** Borra de este dispositivo todas las fotos de una cuenta. */
  async clear(account: number): Promise<void> {
    const photos = await store('readwrite');
    // Todas las claves de la cuenta empiezan por "id:", y ";" es la letra siguiente a ":"
    const request: IDBRequest = photos.delete(IDBKeyRange.bound(`${account}:`, `${account};`, false, true));
    await done(request);
    await this.load();
  }
}
