import { computed, Directive, inject, OnInit } from '@angular/core';
import { InventoryStore } from '../core/inventory.store';
import { Live } from '../core/live';
import { Photos } from '../core/photos';
import { Submission } from '../core/submission';

/** Lo común a las pantallas del inventario: cargarlo y tenerlo al día. */
@Directive()
export abstract class InventoryBase implements OnInit {
  protected readonly store = inject(InventoryStore);
  protected readonly photos = inject(Photos);
  protected readonly submission = new Submission();
  protected readonly loaded = computed(() => !!this.store.snapshot());
  protected readonly items = computed(() => this.store.snapshot()?.items ?? []);
  protected readonly sections = computed(() => this.store.snapshot()?.sections ?? []);

  constructor() {
    inject(Live).on('inventory', () => this.store.load());
  }

  ngOnInit(): void {
    void this.load();
  }

  load(): Promise<void> {
    const load = async () => {
      await this.store.load();
      await this.photos.load();
    };
    // Con algo ya a la vista se pone al día por detrás, sin perder lo que se toque mientras
    return this.loaded() ? this.submission.quick(load) : this.submission.run(load);
  }
}
