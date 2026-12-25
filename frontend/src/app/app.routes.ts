import { Routes } from '@angular/router';
import { CodePage } from './auth/code.page';
import { LoginPage } from './auth/login.page';
import { RecoverPage } from './auth/recover.page';
import { RegisterPage } from './auth/register.page';
import { BabyPage } from './baby/baby.page';
import { authGuard, babyGuard, guestGuard, joinGuard } from './core/guards';
import { AppointmentPage } from './diary/appointment.page';
import { AppointmentsPage } from './diary/appointments.page';
import { DiaryPage } from './diary/diary.page';
import { FamilyPage } from './family/family.page';
import { JoinPage } from './family/join.page';
import { HomePage } from './home.page';
import { InventoryPage } from './inventory/inventory.page';
import { ItemPage } from './inventory/item.page';
import { ItemsPage } from './inventory/items.page';
import { ListPage } from './inventory/list.page';
import { LabourPage } from './labour/labour.page';
import { DeleteAccountPage } from './more/delete-account.page';
import { HandPage } from './more/hand.page';
import { LegalPage } from './more/legal.page';
import { MorePage } from './more/more.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'registro' },
  { path: 'registro', component: RegisterPage, canActivate: [guestGuard] },
  { path: 'registro/codigo', component: CodePage, canActivate: [guestGuard] },
  { path: 'entrar', component: LoginPage, canActivate: [guestGuard] },
  { path: 'recuperar', component: RecoverPage, canActivate: [guestGuard] },
  { path: 'privacidad', component: LegalPage, data: { page: 'privacy' } },
  { path: 'terminos', component: LegalPage, data: { page: 'terms' } },
  { path: 'mano', component: HandPage, canActivate: [authGuard] },
  { path: 'bebe', component: BabyPage, canActivate: [authGuard] },
  { path: 'inicio', component: HomePage, canActivate: [authGuard, babyGuard] },
  { path: 'tomas', component: DiaryPage, data: { kind: 'FEEDING' }, canActivate: [authGuard] },
  { path: 'sueno', component: DiaryPage, data: { kind: 'SLEEP' }, canActivate: [authGuard] },
  { path: 'panales', component: DiaryPage, data: { kind: 'DIAPER' }, canActivate: [authGuard] },
  { path: 'peso', component: DiaryPage, data: { kind: 'WEIGHT' }, canActivate: [authGuard] },
  { path: 'parto', component: LabourPage, canActivate: [authGuard] },
  { path: 'citas', component: AppointmentsPage, canActivate: [authGuard] },
  { path: 'citas/nueva', component: AppointmentPage, canActivate: [authGuard] },
  { path: 'citas/:id', component: AppointmentPage, canActivate: [authGuard] },
  { path: 'inventario', component: InventoryPage, canActivate: [authGuard] },
  ...['todo', 'pequeno', 'falta', 'regalos'].map((view) => ({ path: `inventario/${view}`, component: ItemsPage, data: { view }, canActivate: [authGuard] })),
  { path: 'inventario/lista/:id', component: ListPage, canActivate: [authGuard] },
  { path: 'inventario/articulo/nuevo', component: ItemPage, canActivate: [authGuard] },
  { path: 'inventario/articulo/:id', component: ItemPage, canActivate: [authGuard] },
  { path: 'mas', component: MorePage, canActivate: [authGuard] },
  { path: 'familia', component: FamilyPage, canActivate: [authGuard] },
  { path: 'unirse', component: JoinPage, canActivate: [joinGuard] },
  { path: 'borrar-cuenta', component: DeleteAccountPage, canActivate: [authGuard] },
  { path: '**', redirectTo: 'inicio' },
];
