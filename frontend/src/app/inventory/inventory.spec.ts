import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { InventoryStore, Item, matches, Snapshot } from '../core/inventory.store';

const item: Item = {
  id: 7, name: 'Pañales', category: 'HYGIENE', size: null, quantity: 1, giftedBy: 'Tío Luis', thanked: false,
  status: 'NEW', notes: null, sectionIds: [],
};
const snapshot: Snapshot = { items: [item], sections: [] };

describe('inventario', () => {
  it('busca sin tildes ni mayúsculas, también por quién lo regaló', () => {
    expect(matches(item, 'panal')).toBe(true);
    expect(matches(item, ' TIO ')).toBe(true);
    expect(matches(item, 'cuna')).toBe(false);
  });

  it('después de guardar vuelve a pedir el inventario, y al salir lo olvida', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(InventoryStore);

    const saving = store.saveItem(item, item.id);
    const request = http.expectOne('/api/inventory/items/7');
    expect(request.request.method).toBe('PUT');
    expect(request.request.body).not.toHaveProperty('id');
    request.flush(item);
    await new Promise((resolve) => setTimeout(resolve));
    http.expectOne('/api/inventory').flush(snapshot);
    await saving;

    expect(store.snapshot()?.items[0].name).toBe('Pañales');
    store.clear();
    expect(store.snapshot()).toBeNull();
    http.verify();
  });

  it('si se pide dos veces seguidas, una respuesta que llega tarde no pisa la última', async () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const store = TestBed.inject(InventoryStore);

    const loads = [store.load(), store.load()];
    const [first, second] = http.match('/api/inventory');
    second.flush(snapshot);
    first.flush({ items: [], sections: [] });
    await Promise.all(loads);

    expect(store.snapshot()?.items).toHaveLength(1);
  });
});
