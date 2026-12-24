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

describe('la cartilla', () => {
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

  // Cada pantalla pide lo suyo al abrirse; lo que se comprueba es que no quede nada sin mirar que guarde o borre
  afterEach(() => {
    http.match((r) => r.method === 'GET' || r.url === '/api/live/ticket');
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

  async function tap(label: string) {
    harness.detectChanges();
    const buttons = [...harness.routeNativeElement!.querySelectorAll('button')];
    const button = buttons.find((b) => (b.getAttribute('aria-label') ?? b.textContent ?? '').trim().startsWith(label));
    if (!button || button.disabled) throw new Error(`No se puede tocar «${label}» en: ${text()}`);
    button.click();
    await wait(10);
    harness.detectChanges();
  }

  it('sin sesión, enseña el registro', async () => {
    await open('/');

    expect(url()).toBe('/registro');
    expect(text()).toContain('Ya tengo cuenta');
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
    expect(harness.routeNativeElement!.querySelector('.flex-row-reverse nav')).not.toBeNull();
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
      expect(text()).toContain('Háblanos de tu bebé');
    });

    it('antes de nacer, ofrece preparar sus cosas', async () => {
      const opening = open('/inicio', true);
      (await pending('/api/baby')).flush({ ...leo, name: null, born: false, dueDate: '2099-01-01', birthDate: null });
      await opening;
      await harness.fixture.whenStable();

      expect(text()).toContain('¡Ya ha nacido!');
      expect(text()).toContain('Fecha prevista');
      expect(text()).not.toContain('Lo último');
    });

    it('nacido, enseña el día y ofrece repetir la última toma', async () => {
      const opening = open('/inicio', true);
      (await pending('/api/baby')).flush(leo);
      await opening;
      const now = new Date().toISOString();
      const bottle = { id: 1, kind: 'FEEDING', startedAt: now, endedAt: null, detail: 'BOTTLE', amount: 120, notes: null };
      (await pending('/api/log/summary')).flush({ feedings: 3, diapers: 2, sleepMinutes: 80, sleepingSince: null, latest: [bottle] });
      await wait(10);
      for (const request of http.match((r) => r.url === '/api/log')) {
        request.flush(request.request.urlWithParams.includes('FEEDING') ? [bottle] : []);
      }
      await wait(10);
      harness.detectChanges();
      expect(text()).toContain('1 h 20 min');
      expect(text()).toContain('Biberón · 120 ml');

      const saving = tap('Repetir la toma');
      const request = await pending('/api/log');
      expect(request.request.method).toBe('POST');
      expect(request.request.body).toMatchObject({ kind: 'FEEDING', detail: 'BOTTLE', amount: 120, endedAt: null });
      request.flush({ ...bottle, id: 2 });
      await saving;
    });

    it('una toma se apunta con un toque, se ajusta y se puede deshacer', async () => {
      await open('/tomas', true);
      (await pending('/api/log')).flush([]);
      await wait(10);
      await tap('Biberón');
      const saving = await pending('/api/log');
      expect(saving.request.body).toMatchObject({ kind: 'FEEDING', detail: 'BOTTLE', amount: 90 });
      const saved = { ...saving.request.body, id: 8 };
      saving.flush(saved);
      (await pending('/api/log')).flush([saved]);
      await wait(10);
      await tap('Biberón: más');
      expect(text()).toContain('95 ml');

      await tap('Deshacer');
      expect((await pending('/api/log/8')).request.method).toBe('DELETE');
    });
  });

  it('con una invitación y sin sesión, la recuerda y avisa en el registro', async () => {
    await open('/unirse#pase');

    expect(url()).toBe('/registro');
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

  it('registrarse dice lo que falla en cada campo', async () => {
    await open('/registro');
    const type = (name: string, value: string) => (harness.routeNativeElement!.querySelector<HTMLInputElement>(`input[name=${name}]`)!.value = value);
    const send = () => {
      harness.routeNativeElement!.querySelector('form')!.dispatchEvent(new Event('submit', { cancelable: true }));
      harness.detectChanges();
    };
    type('username', 'An');
    send();
    expect(text()).toContain('De 3 a 30');
    expect(text()).toContain('Tienes que aceptarlos');
    type('username', 'Ana');
    type('email', 'ana@example.com');
    type('password', 'una-clave-larga');
    await tap('Acepto');
    send();

    const request = await pending('/api/auth/register');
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
