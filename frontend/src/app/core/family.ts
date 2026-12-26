import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Router } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { BabyStore } from './baby.store';
import { Contractions } from './contractions.store';
import { InventoryStore } from './inventory.store';

export interface Member {
  id: number;
  username: string;
  you: boolean;
  /** Quien empezó: puede quitar a la otra persona. */
  owner: boolean;
}

export interface Family {
  members: Member[];
  limit: number;
  invitationExpiresAt: string | null;
}

export interface Invitation {
  invitedBy: string;
  babyName: string | null;
  hasData: boolean;
}

const URL = '/api/family';

/** Con quién se comparte el bebé. */
@Injectable({ providedIn: 'root' })
export class FamilyApi {
  private readonly http = inject(HttpClient);
  private readonly babies = inject(BabyStore);
  private readonly inventory = inject(InventoryStore);
  private readonly contractions = inject(Contractions);
  private readonly router = inject(Router);

  find(): Promise<Family> {
    return firstValueFrom(this.http.get<Family>(URL));
  }

  /** El enlace para mandar. Lo que va detrás de `#` no llega a ningún servidor. */
  async invite(): Promise<string> {
    const { token } = await firstValueFrom(this.http.post<{ token: string }>(`${URL}/invitation`, null));
    return `${location.origin}/unirse#${token}`;
  }

  cancelInvitation(): Promise<unknown> {
    return firstValueFrom(this.http.delete(`${URL}/invitation`));
  }

  check(token: string): Promise<Invitation> {
    return firstValueFrom(this.http.post<Invitation>(`${URL}/invitation/check`, { token }));
  }

  async join(token: string): Promise<void> {
    await firstValueFrom(this.http.post(`${URL}/join`, { token }));
  }

  async leave(): Promise<void> {
    await firstValueFrom(this.http.post(`${URL}/leave`, null));
  }

  remove(member: number): Promise<unknown> {
    return firstValueFrom(this.http.delete(`${URL}/members/${member}`));
  }

  /** La cuenta tiene ahora otro inventario: nada de lo que había en memoria vale. */
  async restart(): Promise<void> {
    this.babies.clear();
    this.inventory.clear();
    this.contractions.renew();
    // Si ya está en el inicio, sin esto no se volvería a cargar
    await this.router.navigateByUrl('/', { skipLocationChange: true });
    await this.router.navigateByUrl('/inicio');
  }
}
