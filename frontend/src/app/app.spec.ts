import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';
import { PENDING_KEY, SessionStore } from './core/session.store';
import { RegisterPage } from './auth/register.page';

const ana = { id: 1, username: 'Ana', role: 'USER', plan: 'FREE' } as const;
const tick = () => new Promise((resolve) => setTimeout(resolve));

describe('acceso', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    sessionStorage.clear();
    TestBed.configureTestingModule({
      providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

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

  it('con sesión, se salta el registro y saluda', async () => {
    const harness = await open('/registro', true);
    await harness.fixture.whenStable();

    expect(TestBed.inject(Router).url).toBe('/inicio');
    expect(harness.routeNativeElement?.textContent).toContain('Hola, Ana');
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
