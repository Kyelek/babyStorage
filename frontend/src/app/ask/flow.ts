import { Location } from '@angular/common';
import { computed, DestroyRef, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

interface Step<D> {
  name: string;
  data: D;
  /** Las respuestas que se enseñan arriba, para no perder el hilo. */
  trail: string[];
}

/**
 * Una serie de preguntas. Cada respuesta se apila, y volver recupera la anterior tal como estaba.
 * También con el botón de atrás del móvil: cada paso es una entrada del historial del navegador.
 */
export class Flow<D extends object> {
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly steps;
  /** Entradas del historial que ha añadido esta serie. */
  private depth = 0;
  private finished = false;
  private rewinding?: () => void;

  readonly step = computed(() => this.steps().at(-1)!.name);
  readonly data = computed(() => this.steps().at(-1)!.data);
  readonly trail = computed(() => this.steps().at(-1)!.trail);

  constructor(private readonly first: string, private readonly blank: D, private readonly exit: () => string) {
    this.steps = signal<Step<D>[]>([{ name: first, data: blank, trail: [] }]);
    const subscription = this.location.subscribe((event) => this.popped((event.state as { paso?: number } | null)?.paso ?? 0));
    inject(DestroyRef).onDestroy(() => subscription.unsubscribe());
  }

  /** Pasa a otra pregunta. `mark` es lo que se enseña arriba de esta respuesta. */
  go(name: string, changes: Partial<D> = {}, mark?: string): void {
    const now = this.steps().at(-1)!;
    this.steps.update((steps) => [
      ...steps,
      { name, data: { ...now.data, ...changes }, trail: mark ? [...now.trail, mark] : now.trail },
    ]);
    this.depth++;
    this.location.go(this.location.path(), '', { paso: this.depth });
  }

  /** Cambia los datos sin salir de la pregunta. */
  set(changes: Partial<D>): void {
    this.steps.update((steps) => {
      const now = steps.at(-1)!;
      return [...steps.slice(0, -1), { ...now, data: { ...now.data, ...changes } }];
    });
  }

  /** Ya está guardado: desde aquí no se vuelve a las preguntas, para no repetirlo. */
  finish(name: string, changes: Partial<D> = {}): void {
    const { data } = this.steps().at(-1)!;
    this.steps.set([{ name, data: { ...data, ...changes }, trail: [] }]);
    this.finished = true;
  }

  /** Vuelve a una pregunta de partida, como la lista después de cambiar algo, sin salir de la pantalla. */
  async reset(name: string, changes: Partial<D> = {}): Promise<void> {
    await this.rewind();
    this.finished = false;
    this.steps.set([{ name, data: { ...this.data(), ...changes }, trail: [] }]);
  }

  back(): void {
    if (this.finished || this.steps().length === 1) void this.leave(this.exit());
    else this.location.back();
  }

  /** Sale a otra pantalla sin dejar las preguntas en el historial. */
  async leave(url: string): Promise<void> {
    await this.rewind();
    if (this.location.path() === url) {
      this.finished = false;
      this.steps.set([{ name: this.first, data: this.blank, trail: [] }]);
    } else {
      await this.router.navigateByUrl(url, { replaceUrl: true });
    }
  }

  private popped(paso: number): void {
    this.depth = paso;
    if (this.rewinding) {
      this.rewinding();
      return;
    }
    if (this.finished) {
      void this.leave(this.exit());
      return;
    }
    this.steps.update((steps) => (steps.length > paso + 1 ? steps.slice(0, paso + 1) : steps));
  }

  private async rewind(): Promise<void> {
    if (!this.depth) return;
    await new Promise<void>((resolve) => {
      const timer = setTimeout(resolve, 500);
      this.rewinding = () => {
        clearTimeout(timer);
        // El router también atiende este salto: se le deja acabar
        setTimeout(resolve);
      };
      this.location.historyGo(-this.depth);
    });
    this.rewinding = undefined;
    this.depth = 0;
  }
}
