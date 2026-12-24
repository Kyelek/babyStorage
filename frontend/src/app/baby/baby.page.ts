import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';
import { Baby, BabyStore, Sex } from '../core/baby.store';
import { addDays, daysBetween, todayIso } from '../core/dates';
import { Exit } from '../core/exit';
import { Submission } from '../core/submission';
import { Choice, ChoiceGroup } from '../ui/choice';
import { Stepper } from '../ui/stepper';
import { Welcome } from '../ui/welcome';

/** Los mismos límites que comprueba el backend: días desde hoy. */
const LIMITS = { birth: [1 - 365 * 3, 0], due: [-60, 300] } as const;

const clamp = (iso: string, born: boolean): string => {
  const [min, max] = born ? LIMITS.birth : LIMITS.due;
  return addDays(todayIso(), Math.min(max, Math.max(min, daysBetween(todayIso(), iso))));
};

/** El mismo día de otro mes; si ese mes es más corto, su último día. */
export const addMonths = (iso: string, months: number): string => {
  const [year, month, day] = iso.split('-').map(Number);
  const last = new Date(Date.UTC(year, month + months, 0));
  last.setUTCDate(Math.min(day, last.getUTCDate()));
  return last.toISOString().slice(0, 10);
};

/** Los datos del bebé: se piden antes del primer inicio y se cambian desde "Más". */
@Component({
  selector: 'app-baby',
  imports: [RouterLink, Welcome, Stepper, ChoiceGroup],
  template: `
    <app-welcome [heading]="editing() ? 'Datos del bebé' : 'Háblanos de tu bebé'" [sub]="editing() ? '' : 'Lo puedes cambiar cuando quieras.'" [submission]="submission">
      <p class="text-center"><span class="font-titulo text-[26px] font-extrabold text-[#8a4a58]">{{ long() }}</span><span class="gris block">{{ born() ? 'Fecha de nacimiento' : 'Fecha prevista de parto' }}</span></p>
      <label class="flex flex-col gap-0.5 text-sm font-bold">Nombre
        <input [value]="name()" (input)="name.set($any($event.target).value)" maxlength="40" placeholder="Si ya lo sabes" autocomplete="off" class="campo"></label>
      <app-choice label="Sexo" [options]="sexes" [columns]="3" [value]="sex()" (pick)="sex.set($event)" />
      <div botones class="flex flex-col gap-2.5">
        <app-stepper label="Mes" [value]="month()" (step)="date.set(limit(months(date(), $event)))" />
        <app-stepper label="Día" [value]="day()" (step)="date.set(limit(days(date(), $event)))" />
        <app-choice label="¿Ha nacido?" [options]="states" [value]="born()" (pick)="setBorn($event)" />
        @if (editing()) {
          <a routerLink="/mas" class="secundario">Cancelar</a>
        } @else {
          <button type="button" (click)="submission.run(leave)" [disabled]="submission.busy()" class="min-h-11 font-bold text-azul-texto">Salir de la cuenta</button>
        }
        <button type="button" (click)="save()" [disabled]="submission.busy()" class="principal">{{ editing() ? 'Guardar' : 'Continuar' }}</button>
      </div>
    </app-welcome>
  `,
})
export class BabyPage implements OnInit {
  private readonly store = inject(BabyStore);
  private readonly router = inject(Router);
  private readonly exit = inject(Exit);
  protected readonly submission = new Submission();
  protected readonly leave = () => this.exit.logout();
  protected readonly months = addMonths;
  protected readonly days = addDays;
  protected readonly sexes: Choice<Sex>[] = [{ value: 'UNKNOWN', label: 'No lo sé' }, { value: 'BOY', label: 'Niño' }, { value: 'GIRL', label: 'Niña' }];
  protected readonly states: Choice<boolean>[] = [{ value: true, label: 'Ya ha nacido' }, { value: false, label: 'Aún no' }];

  protected readonly editing = computed(() => !!this.store.baby());
  protected readonly born = signal(false);
  protected readonly date = signal(addDays(todayIso(), 90));
  protected readonly sex = signal<Sex>('UNKNOWN');
  protected readonly name = signal('');

  protected readonly long = computed(() => this.format({ day: 'numeric', month: 'long', year: 'numeric' }));
  protected readonly month = computed(() => this.format({ month: 'long' }));
  protected readonly day = computed(() => this.format({ day: 'numeric' }));

  ngOnInit(): void {
    // Sin servidor se rellena de cero; al guardar se verá el error
    void this.store.load().then((baby) => baby && this.fill(baby)).catch(() => null);
  }

  private fill(baby: Baby): void {
    this.name.set(baby.name ?? '');
    this.sex.set(baby.sex);
    this.setBorn(baby.born);
  }

  private format(options: Intl.DateTimeFormatOptions): string {
    const [year, month, day] = this.date().split('-').map(Number);
    return new Date(year, month - 1, day).toLocaleDateString('es-ES', options);
  }

  protected limit(iso: string): string {
    return clamp(iso, this.born());
  }

  protected setBorn(born: boolean): void {
    const baby = this.store.baby();
    this.born.set(born);
    this.date.set((born ? baby?.birthDate : baby?.dueDate) ?? (born ? todayIso() : addDays(todayIso(), 90)));
  }

  protected save(): Promise<void> {
    const born = this.born();
    return this.submission.run(async () => {
      await this.store.save({
        born, sex: this.sex(), name: this.name().trim() || null,
        dueDate: born ? (this.store.baby()?.dueDate ?? null) : this.date(),
        birthDate: born ? this.date() : null,
      });
      await this.router.navigateByUrl('/inicio');
    });
  }
}
