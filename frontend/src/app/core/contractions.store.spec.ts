import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Contractions } from './contractions.store';
import { Live } from './live';
import { SessionStore } from './session.store';

const URL = '/api/contractions';
const KEY = 'contracciones:1';
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('las contracciones compartidas', () => {
  let http: HttpTestingController;
  let heard: () => unknown;

  const open = () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(), provideHttpClientTesting(),
        { provide: SessionStore, useValue: { account: signal({ id: 1 }) } },
        { provide: Live, useValue: { on: (_: string, action: () => unknown) => (heard = action) } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    return TestBed.inject(Contractions);
  };
  const labour = (...contractions: [number, number | null][]) => ({
    firstBirth: null, contractions: contractions.map(([start, end]) => ({ start, end })),
  });
  const answer = async (method: string, url: string, body: object) => {
    const request = http.expectOne({ method, url });
    request.flush(body);
    await tick();
    return request.request.body;
  };

  beforeEach(() => localStorage.clear());

  it('cuenta al instante y manda después, en orden', async () => {
    const store = open();
    store.start(1000);
    store.stop(51_000);
    expect(store.list()).toEqual([{ start: 1000, end: 51_000 }]);
    expect(await answer('PUT', `${URL}/1000`, labour([1000, null]))).toEqual({ end: null });
    // Lo que responde el servidor todavía no sabe que ya paró
    expect(store.running()).toBeNull();
    expect(await answer('PUT', `${URL}/1000`, labour([1000, 51_000]))).toEqual({ end: 51_000 });
    http.verify();
    expect(JSON.parse(localStorage.getItem(KEY)!).pending).toEqual([]);
  });

  it('ve las de la otra persona y puede parar la que empezó ella', async () => {
    const store = open();
    void heard();
    await answer('GET', URL, labour([5000, null]));
    expect(store.running()?.start).toBe(5000);
    store.stop(4000);
    expect(await answer('PUT', `${URL}/5000`, labour([5000, 5000]))).toEqual({ end: 5000 });
  });

  it('las dos marcadas a la vez son la misma', async () => {
    const store = open();
    store.start(9000);
    await answer('PUT', `${URL}/9000`, labour([1000, null]));
    store.stop(50_000);
    expect(store.list()).toEqual([{ start: 1000, end: 50_000 }]);
    http.expectOne(`${URL}/1000`);
  });

  it('sin conexión se guarda y lo dice; al volver se manda', async () => {
    const store = open();
    store.start(1000);
    http.expectOne(`${URL}/1000`).error(new ProgressEvent('error'));
    await tick();
    expect(store.waiting()).toBe(true);
    expect(store.running()?.start).toBe(1000);
    window.dispatchEvent(new Event('online'));
    await answer('PUT', `${URL}/1000`, labour([1000, null]));
    expect(store.waiting()).toBe(false);
  });

  it('un aviso mientras se manda vuelve a preguntar al acabar', async () => {
    const store = open();
    store.setFirst(true);
    void heard();
    await answer('PUT', `${URL}/first-birth`, labour());
    await answer('GET', URL, labour([1000, 2000]));
    expect(store.list().length).toBe(1);
  });

  it('un cambio que el servidor rechaza no bloquea los demás', async () => {
    const store = open();
    store.start(1000);
    store.clear();
    http.expectOne(`${URL}/1000`).flush({ error: 'INVALID_DATA' }, { status: 400, statusText: 'x' });
    await tick();
    await answer('DELETE', URL, labour());
    http.verify();
  });

  it('las que solo estaban en este dispositivo se comparten', async () => {
    localStorage.setItem(KEY, JSON.stringify({ first: true, list: [{ start: 1000, end: 2000 }] }));
    const store = open();
    expect(store.first()).toBe(true);
    void store.sync();
    await answer('PUT', `${URL}/1000`, labour([1000, 2000]));
    await answer('PUT', `${URL}/first-birth`, { ...labour([1000, 2000]), firstBirth: true });
    expect(store.list()).toEqual([{ start: 1000, end: 2000 }]);
  });
});
