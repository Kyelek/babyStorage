import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors } from '@angular/forms';
import { Router } from '@angular/router';
import { ButtonModule } from 'primeng/button';
import { AuthCard } from '../auth/auth-card';
import { Field } from '../auth/field';
import { BabyStore, Sex } from '../core/baby.store';
import { daysBetween, todayIso } from '../core/dates';
import { Submission } from '../core/submission';

/** Los mismos límites que comprueba el backend. */
function dateRule(control: AbstractControl): ValidationErrors | null {
  const form = control.parent;
  if (!form) return null;
  const today = todayIso();
  const value: string = control.value;
  const born: boolean = form.get('born')?.value;
  const isBirth = control === form.get('birthDate');
  if (isBirth !== born) return null;
  if (!value) return { required: true };
  const days = daysBetween(today, value);
  const ok = born ? days <= 0 && days > -365 * 3 : days >= -60 && days <= 300;
  return ok ? null : { range: true };
}

const SEXES: { value: Sex; label: string }[] = [
  { value: 'GIRL', label: 'Niña' },
  { value: 'BOY', label: 'Niño' },
  { value: 'UNKNOWN', label: 'Aún no lo sé' },
];

/** Los datos del bebé: se piden antes del primer inicio y se editan desde el menú. */
@Component({
  selector: 'app-baby',
  imports: [ReactiveFormsModule, ButtonModule, AuthCard, Field],
  template: `
    <app-auth-card [submission]="submission">
      <form [formGroup]="form" (ngSubmit)="submit()" class="flex flex-col gap-3" novalidate>
        <h2 class="text-center font-titulo text-2xl font-extrabold text-[#8a4a58]">{{ editing() ? 'Datos del bebé' : 'Háblanos de tu bebé' }}</h2>
        <div role="radiogroup" aria-label="¿Ha nacido?" class="grid grid-cols-2 gap-2">
          @for (option of [false, true]; track option) {
            <button type="button" role="radio" [attr.aria-checked]="born() === option" (click)="setBorn(option)"
              class="min-h-11 rounded-full border-2 font-bold"
              [class]="born() === option ? 'border-[#8a4a58] bg-[#8a4a58] text-white' : 'border-azul bg-white text-tinta'">
              {{ option ? 'Ya ha nacido' : 'Lo esperamos' }}
            </button>
          }
        </div>
        <app-field [control]="form.controls.name" label="Nombre (opcional)" icon="user" error="Como mucho 40 letras." />
        <div role="radiogroup" aria-label="Sexo" class="grid grid-cols-3 gap-2">
          @for (option of sexes; track option.value) {
            <button type="button" role="radio" [attr.aria-checked]="sex() === option.value" (click)="form.controls.sex.setValue(option.value)"
              class="min-h-11 rounded-full border-2 text-sm font-bold"
              [class]="sex() === option.value ? 'border-azul-fuerte bg-[#cfe2ee]' : 'border-azul bg-white'">
              {{ option.label }}
            </button>
          }
        </div>
        @if (born()) {
          <label class="-mb-2 px-4 text-sm font-semibold">Fecha de nacimiento</label>
          <app-field [control]="form.controls.birthDate" label="Fecha de nacimiento" icon="calendar" type="date"
            error="Pon una fecha de los últimos 3 años, no futura." />
        } @else {
          <label class="-mb-2 px-4 text-sm font-semibold">Fecha prevista de parto</label>
          <app-field [control]="form.controls.dueDate" label="Fecha prevista de parto" icon="calendar" type="date"
            error="Pon una fecha de los próximos 10 meses." />
        }
        <p-button type="submit" [label]="editing() ? 'Guardar' : 'Continuar'"
          styleClass="w-full !rounded-full !text-lg !font-bold !text-white" [loading]="submission.busy()" />
        @if (editing()) {
          <button type="button" (click)="back()" class="min-h-11 font-bold text-azul-texto">Volver sin guardar</button>
        }
      </form>
    </app-auth-card>
  `,
})
export class BabyPage implements OnInit {
  private readonly store = inject(BabyStore);
  private readonly router = inject(Router);
  protected readonly submission = new Submission();
  protected readonly sexes = SEXES;
  protected readonly editing = signal(false);

  readonly form = inject(FormBuilder).nonNullable.group({
    born: [false],
    name: [''],
    sex: ['UNKNOWN' as Sex],
    dueDate: ['', dateRule],
    birthDate: ['', dateRule],
  });

  private readonly value = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });
  protected readonly born = computed(() => !!this.value().born);
  protected readonly sex = computed(() => this.value().sex);

  async ngOnInit(): Promise<void> {
    this.form.controls.name.addValidators((c) => (c.value.trim().length > 40 ? { long: true } : null));
    try {
      const baby = await this.store.load();
      if (!baby) return;
      this.editing.set(true);
      this.form.setValue({
        born: baby.born,
        name: baby.name ?? '',
        sex: baby.sex,
        dueDate: baby.dueDate ?? '',
        birthDate: baby.birthDate ?? '',
      });
    } catch {
      // Sin servidor se rellena de cero; al guardar se verá el error
    }
  }

  setBorn(born: boolean): void {
    this.form.controls.born.setValue(born);
    if (born && !this.form.controls.birthDate.value) this.form.controls.birthDate.setValue(todayIso());
    this.form.controls.dueDate.updateValueAndValidity();
    this.form.controls.birthDate.updateValueAndValidity();
  }

  async submit(): Promise<void> {
    this.form.controls.dueDate.updateValueAndValidity();
    this.form.controls.birthDate.updateValueAndValidity();
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    const { born, name, sex, dueDate, birthDate } = this.form.getRawValue();
    await this.submission.run(async () => {
      await this.store.save({
        born,
        name: name.trim() || null,
        sex,
        dueDate: dueDate || null,
        birthDate: born ? birthDate : null,
      });
      await this.router.navigateByUrl('/inicio');
    });
  }

  back(): void {
    void this.router.navigateByUrl('/inicio');
  }
}
