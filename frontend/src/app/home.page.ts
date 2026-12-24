import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Ask } from './ask/ask';
import { Flow } from './ask/flow';
import { Icon, IconName } from './ask/icon';
import { Question } from './ask/question';
import { BabyStore } from './core/baby.store';
import { ageText, todayIso, untilText } from './core/dates';
import { dayText, Diary, durationText, Kind, minutesBetween, recordText, Summary, timeText } from './core/diary';
import { Hand } from './core/hand';
import { Live } from './core/live';
import { Submission } from './core/submission';

interface Tab {
  label: string;
  detail: string;
  icon: IconName;
  color: string;
  url: string;
}

/** El inicio: cómo va el día y los tres apuntes de siempre. Todo lo demás está en "Más". */
@Component({
  selector: 'app-home',
  imports: [RouterLink, Ask, Icon],
  template: `
    <app-ask [view]="view()" [submission]="submission" [ready]="!!baby()" [canBack]="flow.step() !== 'inicio'" (back)="flow.back()" (retry)="reload()">
      @if (baby(); as b) {
        <div class="flex flex-col gap-2">
          <section class="flex items-center gap-3.5 rounded-3xl border-[5px] border-azul bg-white px-3 py-2 shadow-[inset_0_0_0_4px_#f8dcdf]">
            <img src="bebe.png" alt="" width="100" height="72" class="h-auto w-[100px] shrink-0">
            <div class="min-w-0">
              <p class="font-titulo text-[28px] font-extrabold leading-none text-[#8a4a58]">{{ b.born ? age() : until() }}</p>
              <p class="mt-1 break-words text-[#5f5866]">{{ b.name || (b.born ? 'Nació el ' + date(b.birthDate) : date(b.dueDate)) }}</p>
            </div>
          </section>
          @if (b.born) {
            <dl class="grid grid-cols-3 rounded-[20px] border border-[#f4d3d6] bg-white px-2 py-2 text-center">
              <div><dt class="text-sm text-[#5f5866]">Tomas</dt><dd class="text-lg font-bold">{{ summary()?.feedings ?? '–' }}</dd></div>
              <div><dt class="text-sm text-[#5f5866]">Sueño</dt><dd class="text-lg font-bold">{{ slept() }}</dd></div>
              <div><dt class="text-sm text-[#5f5866]">Pañales</dt><dd class="text-lg font-bold">{{ summary()?.diapers ?? '–' }}</dd></div>
            </dl>
            @if (summary(); as s) {
              <ul class="px-2">
                @for (record of s.latest.slice(0, 3); track record.id) {
                  <li class="flex justify-between gap-3 py-0.5"><span class="font-semibold">{{ text(record) }}</span><span class="shrink-0 text-sm text-[#5f5866]">{{ day(record.startedAt) }}, {{ time(record.startedAt) }}</span></li>
                } @empty {
                  <li class="text-[#5f5866]">Todavía no has apuntado nada.</li>
                }
              </ul>
            } @else if (failed()) {
              <p role="alert" class="px-2 text-sm">No hemos podido cargar lo último.</p>
            }
          }
        </div>
      }
      @if (baby()?.born && flow.step() === 'inicio') {
        <ng-container ngProjectAs="[opciones]">
          @for (tab of tabs(); track tab.url) {
            <a [routerLink]="tab.url" class="flex h-[min(96px,12dvh)] min-h-[60px] w-[300px] touch-manipulation items-center gap-4 px-7"
              [class]="tab.color + (hand.left() ? ' flex-row-reverse rounded-r-[48px]' : ' rounded-l-[48px]')">
              <app-icon [name]="tab.icon" [size]="44" [weight]="1.6" class="shrink-0" />
              <span class="flex min-w-0 flex-1 flex-col leading-tight"><b class="text-[22px]">{{ tab.label }}</b><span class="text-sm text-[#5f5866]">{{ tab.detail }}</span></span>
            </a>
          }
        </ng-container>
      }
      @if (flow.step() === 'inicio') {
        <a esquina routerLink="/mas" class="grid h-[60px] w-[60px] place-items-center rounded-full bg-[#e6f0f7] font-bold">Más</a>
      }
    </app-ask>
  `,
})
export class HomePage implements OnInit {
  private readonly babies = inject(BabyStore);
  private readonly router = inject(Router);
  private readonly diary = inject(Diary);
  protected readonly hand = inject(Hand);
  protected readonly submission = new Submission();
  protected readonly flow = new Flow('inicio', {}, () => '/inicio');
  protected readonly summary = signal<Summary | null>(null);
  protected readonly failed = signal(false);
  protected readonly time = timeText;
  protected readonly day = dayText;
  protected readonly text = recordText;
  private readonly today = todayIso();

  protected readonly baby = this.babies.baby;
  protected readonly until = computed(() => untilText(this.baby()?.dueDate ?? this.today, this.today));
  protected readonly age = computed(() => ageText(this.baby()?.birthDate ?? this.today, this.today));
  protected readonly slept = computed(() => {
    const summary = this.summary();
    return summary ? durationText(summary.sleepMinutes) : '–';
  });

  protected readonly view = computed<Question>(() => {
    const title = 'Mi bebé y yo';
    if (this.flow.step() === 'nacido') {
      return {
        title, question: '¡Enhorabuena! ¿Ha nacido hoy?',
        options: [
          { label: 'No, otro día', act: () => this.flow.leave('/bebe') },
          { label: 'Sí, hoy', act: () => this.bornToday() },
        ],
      };
    }
    if (this.baby()?.born) return { title, question: '¿Qué apuntamos?', options: [] };
    return {
      title, question: '¿Qué hacemos?',
      options: [
        { label: '¡Ya ha nacido!', act: () => this.flow.go('nacido') },
        { label: 'Preparar sus cosas', act: () => this.router.navigateByUrl('/cosas') },
      ],
    };
  });

  protected readonly tabs = computed<Tab[]>(() => {
    const since = this.summary()?.sleepingSince;
    return [
      { label: 'Pañal', detail: this.last('DIAPER'), icon: 'panales', color: 'bg-[#fbeed8]', url: '/panal' },
      {
        label: since ? 'Se despierta' : 'Sueño', detail: since ? `Durmiendo desde las ${timeText(since)}` : 'Está despierto',
        icon: 'sueno', color: 'bg-[#cfe2ee]', url: '/sueno',
      },
      { label: 'Toma', detail: this.last('FEEDING'), icon: 'tomas', color: 'bg-[#f9dde1]', url: '/toma' },
    ];
  });

  constructor() {
    const live = inject(Live);
    live.on('log', async () => this.summary.set(await this.diary.summary()));
    live.on('baby', () => this.babies.refresh());
  }

  ngOnInit(): void {
    if (!this.baby()) void this.reload();
    void this.loadSummary();
  }

  /** Cuándo fue el último de ese tipo, si está entre lo último apuntado. */
  private last(kind: Kind): string {
    const record = this.summary()?.latest.find((r) => r.kind === kind);
    if (!record) return 'Apuntar';
    const minutes = minutesBetween(record.startedAt, new Date());
    if (!minutes) return 'Ahora mismo';
    return minutes < 24 * 60 ? `Hace ${durationText(minutes)}` : dayText(record.startedAt);
  }

  protected date(iso: string | null): string {
    if (!iso) return '';
    const [year, month, day] = iso.split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' });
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
    if (this.failed()) void this.loadSummary();
  }

  private async bornToday(): Promise<void> {
    await this.submission.run(async () => {
      await this.babies.save({ ...this.baby()!, born: true, birthDate: todayIso() });
      await this.flow.reset('inicio');
    });
  }
}
