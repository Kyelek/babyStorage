import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DestroyRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Live } from './live';
import { SessionStore } from './session.store';

const tick = () => new Promise((resolve) => setTimeout(resolve));

class FakeSocket {
  static last: FakeSocket;
  sent: string[] = [];
  closed = false;
  onopen?: () => void;
  onclose?: () => void;
  onmessage?: (event: { data: string }) => void;
  constructor(readonly url: string) {
    FakeSocket.last = this;
  }
  send(text: string) {
    this.sent.push(text);
  }
  close() {
    this.closed = true;
  }
}

describe('avisos en directo', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('se conecta al entrar, avisa de cada tema y se corta al salir', async () => {
    vi.stubGlobal('WebSocket', FakeSocket);
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const http = TestBed.inject(HttpTestingController);
    const session = TestBed.inject(SessionStore);
    const live = TestBed.inject(Live);
    const heard: string[] = [];
    live.on('log', () => heard.push('log'), TestBed.inject(DestroyRef));
    live.on('moved', () => heard.push('moved'), TestBed.inject(DestroyRef));
    TestBed.tick();
    http.expectNone('/api/live/ticket');

    const entering = session.login('Ana', 'clave');
    http.expectOne('/api/auth/login').flush({ id: 1, username: 'Ana', role: 'USER', plan: 'FREE' });
    await entering;
    TestBed.tick();
    http.expectOne('/api/live/ticket').flush({ ticket: 'pase', url: 'wss://api.example.com/api/live' });
    await tick();
    const socket = FakeSocket.last;
    expect(socket.url).toBe('wss://api.example.com/api/live');
    socket.onopen!();
    expect(socket.sent).toEqual(['pase']);

    socket.onmessage!({ data: 'ready' });
    socket.onmessage!({ data: 'inventory' });
    socket.onmessage!({ data: 'log' });
    socket.onmessage!({ data: 'moved' });
    expect(heard).toEqual(['log', 'log', 'moved']);

    const leaving = session.logout();
    http.expectOne('/api/auth/logout').flush(null);
    await leaving;
    TestBed.tick();
    expect(socket.closed).toBe(true);
    http.verify();
  });
});
