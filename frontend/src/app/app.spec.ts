import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { PENDING_KEY, SessionStore } from './core/session.store';
import { RegisterPage } from './auth/register.page';
import { todayIso } from './core/dates';

const ana = { id: 1, username: 'Ana', role: 'USER', plan: 'FREE' } as const;
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('acceso', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  // Al abrir el inicio también se pide el resumen del día
  const summaries = () => http.match((r) => r.url === '/api/log/summary');
  const tickets = () => http.match('/api/live/ticket');

  afterEach(() => {
    summaries();
    tickets();
    http.verify();
  });

  /** La petición sale cuando el router llega a la comprobación de sesión. */
  async function pending(url: string) {
    for (;;) {
      const [request] = http.match(url);
      if (request) return request;
      await tick();
    }
  }

  async function open(url: string, signedIn = false) {
    const opening = RouterTestingHarness.create(url);
    (await pending('/api/me')).flush(
      signedIn ? ana : { error: 'UNAUTHENTICATED' },
      signedIn ? {} : { status: 401, statusText: 'Unauthorized' },
    );
    return opening;
  }

  it('sin sesión, el inicio lleva a entrar', async () => {
    await open('/inicio');

    expect(TestBed.inject(Router).url).toBe('/entrar');
  });

  it('con sesión y bebé, va al inicio de antes de nacer', async () => {
    const opening = open('/registro', true);
    (await pending('/api/baby')).flush({ name: null, sex: 'UNKNOWN', born: false, dueDate: '2099-01-01', birthDate: null });
    const harness = await opening;
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/inicio');
    expect(harness.routeNativeElement?.textContent).toContain('Faltan');
    expect(harness.routeNativeElement?.textContent).toContain('¡Ya ha nacido!');
  });

  it('con sesión y sin bebé, pide sus datos primero', async () => {
    const opening = open('/inicio', true);
    (await pending('/api/baby')).flush({ error: 'BABY_NOT_FOUND' }, { status: 404, statusText: 'Not Found' });
    const harness = await opening;
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/bebe');
    expect(harness.routeNativeElement?.textContent).toContain('Háblanos de tu bebé');
  });

  it('con el bebé nacido, enseña su edad', async () => {
    const opening = open('/inicio', true);
    (await pending('/api/baby')).flush({ name: 'Leo', sex: 'BOY', born: true, dueDate: null, birthDate: todayIso() });
    const harness = await opening;
    await harness.fixture.whenStable();

    expect(harness.routeNativeElement?.textContent).toContain('Hoy');
    expect(harness.routeNativeElement?.textContent).toContain('Todavía no ha nacido');
  });

  it('el inicio enseña lo de hoy y lo último apuntado', async () => {
    const opening = open('/inicio', true);
    (await pending('/api/baby')).flush({ name: 'Leo', sex: 'BOY', born: true, dueDate: null, birthDate: todayIso() });
    const harness = await opening;
    const [request] = summaries();
    const now = new Date().toISOString();
    request.flush({
      feedings: 3, diapers: 2, sleepMinutes: 80, sleepingSince: null,
      latest: [{ id: 1, kind: 'FEEDING', startedAt: now, endedAt: null, detail: 'BOTTLE', amount: 120, notes: null }],
    });
    await tick();
    await harness.fixture.whenStable();

    expect(harness.routeNativeElement?.textContent).toContain('1 h 20 min');
    expect(harness.routeNativeElement?.textContent).toContain('Biberón · 120 ml');
  });

  it('con una invitación y sin sesión, pide crear la cuenta y la recuerda', async () => {
    const harness = await open('/unirse#pase');

    expect(TestBed.inject(Router).url).toBe('/registro');
    expect(harness.routeNativeElement?.textContent).toContain('Te han invitado');
    expect(localStorage.getItem('invitacion')).toBe('pase');
  });

  it('con una invitación pendiente la enseña antes de pedir los datos del bebé', async () => {
    localStorage.setItem('invitacion', 'pase');
    const opening = open('/inicio', true);
    const request = await pending('/api/family/invitation/check');
    expect(request.request.body).toEqual({ token: 'pase' });
    request.flush({ invitedBy: 'Ana', babyName: 'Lucía', hasData: true });
    const harness = await opening;
    await tick();
    await harness.fixture.whenStable();

    expect(harness.routeNativeElement?.textContent).toContain('Ana te invita');
    expect(harness.routeNativeElement?.textContent).toContain('no se puede deshacer');
  });

  it('no registra sin aceptar los términos', async () => {
    const harness = await open('/registro');
    const page = harness.routeDebugElement?.componentInstance as RegisterPage;
    page.form.setValue({
      username: 'Ana', email: 'ana@example.com', password: 'una-clave-larga', acceptedTerms: false, acceptsNews: false,
    });

    await page.submit();
    await harness.fixture.whenStable();

    expect(harness.routeNativeElement?.textContent).toContain('Acepta los términos');
  });

  it('registra y pasa a pedir el código', async () => {
    const harness = await open('/registro');
    const page = harness.routeDebugElement?.componentInstance as RegisterPage;
    page.form.setValue({
      username: 'Ana', email: 'ana@example.com', password: 'una-clave-larga', acceptedTerms: true, acceptsNews: false,
    });

    const sending = page.submit();
    const request = http.expectOne('/api/auth/register');
    expect(request.request.body.acceptsNews).toBe(false);
    request.flush({ registrationToken: 'pase' }, { status: 202, statusText: 'Accepted' });
    await sending;

    expect(sessionStorage.getItem(PENDING_KEY)).toBe('pase');
    expect(TestBed.inject(Router).url).toBe('/registro/codigo');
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
