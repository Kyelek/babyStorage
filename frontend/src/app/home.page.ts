import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { BabyStore } from './core/baby.store';
import { ageText, daysBetween, todayIso, untilText } from './core/dates';
import { dayText, Diary, durationText, recordText, Summary, timeText } from './core/diary';
import { Exit } from './core/exit';
import { Live } from './core/live';
import { SessionStore } from './core/session.store';
import { Submission } from './core/submission';

type Tile = { label: string; icon: string; color: string; url: string; wide?: boolean };

const LINKS = [
  { label: 'Datos del bebé', url: '/bebe' },
  { label: 'Compartir con otra persona', url: '/familia' },
  { label: 'Privacidad', url: '/privacidad' },
  { label: 'Términos de uso', url: '/terminos' },
];

// Accesos del diseño: el día a día arriba y lo demás debajo.
const TILES: Tile[] = [
  { label: 'Tomas', icon: 'tomas', color: 'bg-[#f9dde1]', url: '/diario/tomas' },
  { label: 'Sueño', icon: 'sueno', color: 'bg-[#cfe2ee]', url: '/diario/sueno' },
  { label: 'Pañales', icon: 'panales', color: 'bg-[#fbeed8]', url: '/diario/panales' },
  { label: 'Inventario', icon: 'inventario', color: 'bg-[#e6f0f7]', url: '/inventario' },
  { label: 'Peso', icon: 'peso', color: 'bg-[#f4e1e6]', url: '/diario/peso' },
  { label: 'Citas del médico', icon: 'citas', color: 'bg-[#d9e9f4]', url: '/citas' },
];

@Component({
  selector: 'app-home',
  imports: [RouterLink],
  template: `
    <header class="sticky top-0 z-10 border-b border-[#f4d3d6] bg-white">
      <div class="mx-auto flex h-[60px] max-w-[640px] items-center gap-3 px-3">
        <button type="button" (click)="menu.set(!menu())" [attr.aria-expanded]="menu()" aria-label="Menú"
          class="flex h-11 w-11 items-center justify-center rounded-xl bg-[#e6f0f7]">
          <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#2f2a33" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 7h16M4 12h16M4 17h16" /></svg>
        </button>
        <span class="font-titulo text-2xl font-extrabold text-[#b5616e]">Mi bebé y yo</span>
      </div>
      @if (menu()) {
        <nav class="mx-auto max-w-[640px] px-3 pb-3">
          <div class="flex flex-col overflow-hidden rounded-2xl border border-[#f4d3d6] bg-white">
            <p class="px-4 pt-3 text-sm text-[#5f5866]">Hola, {{ session.account()?.username }}</p>
            @for (link of links; track link.url) {
              <a [routerLink]="link.url" class="flex min-h-12 items-center px-4 font-semibold">{{ link.label }}</a>
            }
            <button type="button" (click)="logout()" class="flex min-h-12 items-center px-4 text-left font-semibold text-[#8a4a58]">Salir</button>
            <a routerLink="/borrar-cuenta" class="flex min-h-12 items-center border-t border-[#f4d3d6] px-4 text-sm text-red-700">Borrar mi cuenta</a>
          </div>
        </nav>
      }
    </header>

    <main class="mx-auto flex max-w-[640px] flex-col gap-3 px-4 py-4">
      @if (baby(); as b) {
        <section class="flex items-center gap-3 rounded-[24px] border-[5px] border-azul bg-white p-3 shadow-[inset_0_0_0_4px_#f8dcdf]">
          <img src="bebe.png" alt="" width="120" height="87" class="h-auto w-[34%] max-w-[150px] shrink-0">
          <div class="flex min-w-0 flex-1 flex-col gap-1.5">
            @if (b.born) {
              <h1 class="font-titulo text-[32px] font-extrabold leading-tight text-[#8a4a58]">{{ age() }}</h1>
              <label class="flex flex-col gap-1 text-sm">Nació el
                <input type="date" [value]="b.birthDate" [max]="today" (change)="setBirthDate($event)" class="min-h-11 w-full rounded-xl border-2 border-azul bg-white px-3 text-base">
              </label>
              <button type="button" (click)="notBornYet()" [disabled]="submission.busy()" class="min-h-11 text-left font-bold text-azul-texto">Todavía no ha nacido</button>
            } @else {
              <h1 class="font-titulo text-[22px] font-extrabold leading-tight">{{ until() }}</h1>
              <label class="flex flex-col gap-1 text-sm">Fecha esperada
                <input type="date" [value]="b.dueDate" (change)="setDueDate($event)" class="min-h-11 w-full rounded-xl border-2 border-azul bg-white px-3 text-base">
              </label>
              <button type="button" (click)="bornToday()" [disabled]="submission.busy()" class="mt-1 min-h-12 rounded-full bg-[#8a4a58] font-bold text-white disabled:opacity-60">¡Ya ha nacido!</button>
            }
          </div>
        </section>
        @if (submission.error()) {
          <p role="alert" class="text-center text-sm text-red-700">{{ submission.error() }}</p>
        }

        <section aria-label="Accesos" class="grid grid-cols-3 gap-2">
          @for (tile of tiles; track tile.label) {
            <a [routerLink]="tile.url"
              class="flex min-h-[92px] flex-col items-center justify-center gap-1.5 rounded-2xl px-1 text-center text-sm font-bold leading-tight {{ tile.color }}">
              <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="#2f2a33" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                @switch (tile.icon) {
                  @case ('tomas') { <path d="M10 2h4M10.5 2v3M13.5 2v3M9 7.5A2.5 2.5 0 0 1 11.5 5h1A2.5 2.5 0 0 1 15 7.5V20a2 2 0 0 1-2 2h-2a2 2 0 0 1-2-2z" /><path d="M9 12h3M9 15.5h3" /> }
                  @case ('sueno') { <path d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" /><path d="M15 3h4l-4 4h4" /> }
                  @case ('panales') { <path d="M3 7h18v3a9 9 0 0 1-18 0z" /><path d="M8 12.5a4 4 0 0 0 8 0" /> }
                  @case ('inventario') { <rect x="3" y="4" width="18" height="5" rx="1" /><path d="M5 9v10a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9M10 13h4" /> }
                  @case ('peso') { <rect x="4" y="4" width="16" height="16" rx="2" /><path d="M8.5 10a4 4 0 0 1 7 0M12 10l1.5-2" /> }
                  @case ('citas') { <rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2M12 10.5v6M9 13.5h6" /> }
                }
              </svg>
              {{ tile.label }}
            </a>
          }
        </section>

        <section class="rounded-[20px] border border-[#f4d3d6] bg-white p-4">
          <h2 class="font-titulo text-xl font-extrabold">Hoy</h2>
          <dl class="mt-2 grid grid-cols-3 text-center">
            <div><dt class="text-sm text-[#5f5866]">Tomas</dt><dd class="text-lg font-bold">{{ summary()?.feedings ?? '–' }}</dd></div>
            <div><dt class="text-sm text-[#5f5866]">Sueño</dt><dd class="text-lg font-bold">{{ slept() }}</dd></div>
            <div><dt class="text-sm text-[#5f5866]">Pañales</dt><dd class="text-lg font-bold">{{ summary()?.diapers ?? '–' }}</dd></div>
          </dl>
          @if (summary()?.sleepingSince; as since) {
            <p class="mt-2 text-center text-sm font-bold text-azul-texto">Durmiendo desde las {{ time(since) }}</p>
          }
        </section>

        <section class="rounded-[20px] border border-[#f4d3d6] bg-white p-4">
          <h2 class="font-titulo text-xl font-extrabold">Actividad</h2>
          @if (summary(); as s) {
            <ul class="mt-1">
              @for (record of s.latest; track record.id) {
                <li class="flex justify-between gap-3 border-t border-[#f4d3d6] py-2 first:border-t-0">
                  <span class="font-semibold">{{ text(record) }}</span>
                  <span class="shrink-0 text-sm text-[#5f5866]">{{ day(record.startedAt) }}, {{ time(record.startedAt) }}</span>
                </li>
              } @empty {
                <li class="py-1 text-[#5f5866]">Todavía no has apuntado nada.</li>
              }
            </ul>
          } @else if (failed()) {
            <p role="alert" class="mt-2">No hemos podido cargar lo último.</p>
            <button type="button" (click)="loadSummary()" class="min-h-11 font-bold text-azul-texto">Reintentar</button>
          } @else {
            <p role="status" class="mt-2 text-[#5f5866]">Cargando…</p>
          }
        </section>
      } @else {
        <section class="rounded-[20px] border border-[#f4d3d6] bg-white p-4 text-center">
          <p role="alert">No hemos podido cargar los datos del bebé.</p>
          <button type="button" (click)="reload()" class="mt-2 min-h-11 font-bold text-azul-texto">Reintentar</button>
        </section>
      }
    </main>
  `,
})
export class HomePage implements OnInit {
  protected readonly session = inject(SessionStore);
  private readonly babies = inject(BabyStore);
  private readonly router = inject(Router);
  private readonly diary = inject(Diary);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();
  protected readonly tiles = TILES;
  protected readonly links = LINKS;
  protected readonly menu = signal(false);
  protected readonly summary = signal<Summary | null>(null);
  protected readonly failed = signal(false);
  protected readonly slept = computed(() => {
    const summary = this.summary();
    return summary ? durationText(summary.sleepMinutes) : '–';
  });
  protected readonly time = timeText;
  protected readonly day = dayText;
  protected readonly text = recordText;
  protected readonly today = todayIso();

  protected readonly baby = this.babies.baby;
  protected readonly until = computed(() => untilText(this.baby()?.dueDate ?? this.today, this.today));
  protected readonly age = computed(() => ageText(this.baby()?.birthDate ?? this.today, this.today));

  constructor() {
    const live = inject(Live);
    live.on('log', async () => this.summary.set(await this.diary.summary()));
    live.on('baby', () => this.babies.refresh());
  }

  ngOnInit(): void {
    if (!this.baby()) void this.reload();
    void this.loadSummary();
  }

  async loadSummary(): Promise<void> {
    this.failed.set(false);
    try {
      this.summary.set(await this.diary.summary());
    } catch {
      this.failed.set(true);
    }
  }

  async reload(): Promise<void> {
    await this.submission.run(async () => {
      if (!(await this.babies.load())) await this.router.navigateByUrl('/bebe');
    });
  }

  bornToday(): Promise<void> {
    return this.update({ born: true, birthDate: this.today });
  }

  /** Vuelve a "esperando". Si la fecha prevista ya no vale, se propone hoy y se puede cambiar. */
  notBornYet(): Promise<void> {
    const due = this.baby()?.dueDate;
    const valid = due && daysBetween(this.today, due) >= -60;
    return this.update({ born: false, birthDate: null, dueDate: valid ? due : this.today });
  }

  setDueDate(event: Event): Promise<void> {
    const value = (event.target as HTMLInputElement).value;
    return value ? this.update({ dueDate: value }) : Promise.resolve();
  }

  setBirthDate(event: Event): Promise<void> {
    const value = (event.target as HTMLInputElement).value;
    return value ? this.update({ birthDate: value }) : Promise.resolve();
  }

  logout(): Promise<void> {
    return this.submission.run(() => this.exit.logout());
  }

  private async update(changes: Partial<{ born: boolean; dueDate: string | null; birthDate: string | null }>): Promise<void> {
    const current = this.baby();
    if (!current) return;
    await this.submission.run(() => this.babies.save({ ...current, ...changes }));
  }
}
