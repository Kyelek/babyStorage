import { Component, inject, input, OnInit } from '@angular/core';
import { InventoryStore } from '../core/inventory.store';
import { Live } from '../core/live';
import { Photos } from '../core/photos';
import { Submission } from '../core/submission';
import { Screen } from '../screen';

/** Una pantalla del inventario: lo carga al entrar y enseña el contenido cuando hay datos. */
@Component({
  selector: 'app-inventory-shell',
  imports: [Screen],
  template: `
    <app-screen [heading]="heading()" [back]="back()" [submission]="submission()" [ready]="!!store.snapshot()" (retry)="load()">
      <ng-content />
    </app-screen>
  `,
  host: { class: 'block' },
})
export class PageShell implements OnInit {
  protected readonly store = inject(InventoryStore);
  private readonly photos = inject(Photos);
  readonly heading = input.required<string>();
  readonly back = input('/inventario');
  readonly submission = input.required<Submission>();

  constructor() {
    inject(Live).on('inventory', () => this.store.load());
  }

  ngOnInit(): void {
    void this.load();
  }

  protected load(): Promise<void> {
    return this.submission().run(async () => {
      await this.store.load();
      await this.photos.load();
    });
  }
}
