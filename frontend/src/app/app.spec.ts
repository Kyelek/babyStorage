import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { todayIso } from './core/dates';
import { PENDING_KEY, SessionStore } from './core/session.store';

const ana = { id: 1, username: 'Ana', role: 'USER', plan: 'FREE' } as const;
const leo = { name: 'Leo', sex: 'BOY', born: true, dueDate: null, birthDate: todayIso() };
const wait = (ms = 0) => new Promise((resolve) => setTimeout(resolve, ms));

describe('una pregunta cada vez', () => {
  let http: HttpTestingController;
  let harness: RouterTestingHarness;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  // Al abrir el inicio también se pide el resumen del día
  const summaries = () => http.match((r) => r.url === '/api/log/summary');

  afterEach(() => {
    summaries();
    http.match('/api/live/ticket');
    http.verify();
  });

  /** La petición sale cuando el router llega a la comprobación de sesión. */
  async function pending(url: string) {
    for (let i = 0; ; i++) {
      if (i > 300) throw new Error(`No se ha pedido ${url}. En ${TestBed.inject(Router).url}: ${harness?.routeNativeElement?.textContent}`);
      const [request] = http.match((r) => r.url === url);
      if (request) return request;
      await wait(5);
    }
  }

  async function open(url: string, signedIn = false) {
    const opening = RouterTestingHarness.create(url).then((h) => (harness = h));
    (await pending('/api/me')).flush(
      signedIn ? ana : { error: 'UNAUTHENTICATED' },
      signedIn ? {} : { status: 401, statusText: 'Unauthorized' },
    );
    return opening;
  }

  const text = () => harness.routeNativeElement?.textContent ?? '';
  const url = () => TestBed.inject(Router).url;

  /** Contesta tocando, cuando la pregunta ya admite toques. */
  async function tap(label: string) {
    await wait(330);
    harness.detectChanges();
    const button = [...harness.routeNativeElement!.querySelectorAll('button')].find((b) => b.textContent?.trim() === label);
    if (!button || button.disabled) throw new Error(`No se puede tocar «${label}» en: ${text()}`);
    button.click();
    await wait(10);
    harness.detectChanges();
  }

  it('sin sesión, pregunta si ya tienes cuenta', async () => {
    await open('/');

    expect(url()).toBe('/hola');
    expect(text()).toContain('¿Ya tienes cuenta?');
  });

  it('la primera vez que entra una cuenta pregunta con qué mano, y lo recuerda', async () => {
    await open('/inicio', true);
    expect(url()).toBe('/mano');

    const choosing = tap('Izquierda');
    (await pending('/api/baby')).flush(leo);
    await choosing;
    await harness.fixture.whenStable();

    expect(url()).toBe('/inicio');
    expect(localStorage.getItem('mano:1')).toBe('izquierda');
    expect(harness.routeNativeElement!.querySelector('.rounded-r-\\[48px\\]')).not.toBeNull();
  });

  it('otra cuenta del mismo móvil tiene su propia mano', async () => {
    localStorage.setItem('mano:2', 'izquierda');
    localStorage.setItem('mano', 'izquierda');
    await open('/inicio', true);

    expect(url()).toBe('/mano');
  });

  describe('con la mano elegida', () => {
    beforeEach(() => localStorage.setItem('mano:1', 'derecha'));

    it('sin bebé, pide sus datos primero', async () => {
      const opening = open('/inicio', true);
      (await pending('/api/baby')).flush({ error: 'BABY_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
      await opening;
      await harness.fixture.whenStable();

      expect(url()).toBe('/bebe');
      expect(text()).toContain('¿Ya ha nacido?');
    });

    it('antes de nacer, ofrece preparar sus cosas', async () => {
      const opening = open('/inicio', true);
      (await pending('/api/baby')).flush({ ...leo, name: null, born: false, dueDate: '2099-01-01', birthDate: null });
      await opening;
      await harness.fixture.whenStable();

      expect(text()).toContain('Faltan');
      expect(text()).toContain('¡Ya ha nacido!');
      expect(text()).not.toContain('Toma');
    });

    it('nacido, enseña el día y los tres apuntes', async () => {
      const opening = open('/inicio', true);
      (await pending('/api/baby')).flush(leo);
      await opening;
      const [request] = summaries();
      const now = new Date().toISOString();
      request.flush({
        feedings: 3, diapers: 2, sleepMinutes: 80, sleepingSince: now,
        latest: [{ id: 1, kind: 'FEEDING', startedAt: now, endedAt: null, detail: 'BOTTLE', amount: 120, notes: null }],
      });
      await wait();
      await harness.fixture.whenStable();

      expect(text()).toContain('1 h 20 min');
      expect(text()).toContain('Biberón · 120 ml');
      expect(text()).toContain('Se despierta');
    });

    it('una toma como la última son cuatro toques, y se puede deshacer', async () => {
      const opening = open('/toma', true);
      await opening;
      (await pending('/api/baby')).flush(leo);
      const before = { id: 7, kind: 'FEEDING', startedAt: '2026-12-01T08:00:00Z', endedAt: null, detail: 'BOTTLE', amount: 90, notes: null };
      (await pending('/api/log')).flush([before]);

      await tap('Biberón');
      expect(text()).toContain('¿90 ml, como la última vez?');
      await tap('Sí, 90 ml');
      await tap('Sí, ahora');
      const saving = http.expectOne('/api/log');
      expect(saving.request.method).toBe('POST');
      expect(saving.request.body).toMatchObject({ kind: 'FEEDING', detail: 'BOTTLE', amount: 90, endedAt: null });
      saving.flush({ ...saving.request.body, id: 8 });
      await wait();
      harness.detectChanges();
      expect(text()).toContain('Biberón · 90 ml');

      const undoing = tap('Deshacer');
      (await pending('/api/log/8')).flush(null);
      await undoing;
    });

    it('volver recupera la pregunta anterior', async () => {
      await open('/panal', true);
      (await pending('/api/baby')).flush(leo);
      (await pending('/api/log')).flush([]);

      await tap('Pis');
      expect(text()).toContain('¿Y caca también?');
      harness.routeNativeElement!.querySelector<HTMLButtonElement>('[aria-label=Volver]')!.click();
      await wait(50);
      harness.detectChanges();
      expect(text()).toContain('¿Qué había?');
      expect(url()).toBe('/panal');
    });
  });

  it('con una invitación y sin sesión, la recuerda y pregunta si ya tienes cuenta', async () => {
    await open('/unirse#pase');

    expect(url()).toBe('/hola');
    expect(text()).toContain('Te han invitado');
    expect(localStorage.getItem('invitacion')).toBe('pase');
  });

  it('con una invitación pendiente la enseña antes que nada', async () => {
    localStorage.setItem('invitacion', 'pase');
    const opening = open('/inicio', true);
    const request = await pending('/api/family/invitation/check');
    expect(request.request.body).toEqual({ token: 'pase' });
    request.flush({ invitedBy: 'Ana', babyName: 'Lucía', hasData: true });
    await opening;
    await wait();
    await harness.fixture.whenStable();

    expect(text()).toContain('Ana te invita');
    expect(text()).toContain('no se puede deshacer');
  });

  it('registrarse pide un dato cada vez y no deja seguir si no vale', async () => {
    await open('/registro');
    const type = (value: string) => {
      const input = harness.routeNativeElement!.querySelector<HTMLInputElement>('form input:not([readonly])')!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    };
    type('An');
    await tap('Seguir');
    expect(text()).toContain('De 3 a 30');
    type('Ana');
    await tap('Seguir');
    type('ana@example.com');
    await tap('Seguir');
    type('una-clave-larga');
    await tap('Seguir');
    expect(text()).toContain('¿Aceptas los términos');
    await tap('Sí, acepto');
    await tap('No');

    const request = http.expectOne('/api/auth/register');
    expect(request.request.body).toEqual({
      username: 'Ana', email: 'ana@example.com', password: 'una-clave-larga', acceptedTerms: true, acceptsNews: false,
    });
    request.flush({ registrationToken: 'pase' }, { status: 202, statusText: 'Accepted' });
    for (let i = 0; i < 50 && url() !== '/registro/codigo'; i++) await wait(20);

    expect(sessionStorage.getItem(PENDING_KEY)).toBe('pase');
    expect(url()).toBe('/registro/codigo');
  });

  it('confirmar el código inicia la sesión', async () => {
    sessionStorage.setItem(PENDING_KEY, 'pase');
    const session = TestBed.inject(SessionStore);

    const confirming = session.confirm('123456');
    const request = http.expectOne('/api/auth/register/confirm');
    expect(request.request.body).toEqual({ registrationToken: 'pase', code: '123456' });
    request.flush(ana);
    await confirming;

    expect(session.account()?.username).toBe('Ana');
    expect(sessionStorage.getItem(PENDING_KEY)).toBeNull();
  });
});
