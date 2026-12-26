import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { BabyStore } from './baby.store';
import { Contractions } from './contractions.store';
import { Hand } from './hand';
import { InventoryStore } from './inventory.store';
import { Photos } from './photos';
import { SessionStore } from './session.store';

/** Salir de la cuenta o borrarla, sin dejar en memoria datos que vería la siguiente. */
@Injectable({ providedIn: 'root' })
export class Exit {
  private readonly session = inject(SessionStore);
  private readonly babies = inject(BabyStore);
  private readonly inventory = inject(InventoryStore);
  private readonly hand = inject(Hand);
  private readonly contractions = inject(Contractions);
  private readonly photos = inject(Photos);
  private readonly router = inject(Router);

  async logout(): Promise<void> {
    await this.session.logout();
    await this.leave('/entrar');
  }

  async deleteAccount(password: string): Promise<void> {
    const id = this.session.account()!.id;
    await this.session.deleteAccount(password);
    // La cuenta ya no existe: si el dispositivo no deja borrar las fotos, no hay que parar por eso
    await this.photos.clear(id).catch(() => undefined);
    this.hand.forget(id);
    this.contractions.forget(id);
    await this.leave('/registro');
  }

  private async leave(url: string): Promise<void> {
    this.babies.clear();
    this.inventory.clear();
    await this.router.navigateByUrl(url);
  }
}
