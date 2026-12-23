import { Routes } from '@angular/router';
import { CodePage } from './auth/code.page';
import { LoginPage } from './auth/login.page';
import { RecoverPage } from './auth/recover.page';
import { RegisterPage } from './auth/register.page';
import { BabyPage } from './baby/baby.page';
import { authGuard, babyGuard, guestGuard, joinGuard } from './core/guards';
import { AppointmentsPage } from './diary/appointments.page';
import { DiaryPage } from './diary/diary.page';
import { FamilyPage } from './family/family.page';
import { JoinPage } from './family/join.page';
import { HomePage } from './home.page';
import { InventoryPage } from './inventory/inventory.page';
import { ItemPage } from './inventory/item.page';
import { ListPage } from './inventory/list.page';
import { SectionPage } from './inventory/section.page';
import { DeleteAccountPage } from './more/delete-account.page';
import { LegalPage } from './more/legal.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'registro' },
  { path: 'registro', component: RegisterPage, canActivate: [guestGuard] },
  { path: 'registro/codigo', component: CodePage, canActivate: [guestGuard] },
  { path: 'entrar', component: LoginPage, canActivate: [guestGuard] },
  { path: 'recuperar', component: RecoverPage, canActivate: [guestGuard] },
  { path: 'privacidad', component: LegalPage, data: { page: 'privacy' } },
  { path: 'terminos', component: LegalPage, data: { page: 'terms' } },
  { path: 'bebe', component: BabyPage, canActivate: [authGuard] },
  { path: 'inicio', component: HomePage, canActivate: [authGuard, babyGuard] },
  { path: 'diario/tomas', component: DiaryPage, data: { kind: 'FEEDING' }, canActivate: [authGuard] },
  { path: 'diario/sueno', component: DiaryPage, data: { kind: 'SLEEP' }, canActivate: [authGuard] },
  { path: 'diario/panales', component: DiaryPage, data: { kind: 'DIAPER' }, canActivate: [authGuard] },
  { path: 'diario/peso', component: DiaryPage, data: { kind: 'WEIGHT' }, canActivate: [authGuard] },
  { path: 'citas', component: AppointmentsPage, canActivate: [authGuard] },
  { path: 'familia', component: FamilyPage, canActivate: [authGuard] },
  { path: 'unirse', component: JoinPage, canActivate: [joinGuard] },
  { path: 'borrar-cuenta', component: DeleteAccountPage, canActivate: [authGuard] },
  { path: 'inventario', component: InventoryPage, canActivate: [authGuard] },
  { path: 'inventario/lista/:view', component: ListPage, canActivate: [authGuard] },
  { path: 'inventario/seccion/:id', component: SectionPage, canActivate: [authGuard] },
  { path: 'inventario/articulo/nuevo', component: ItemPage, canActivate: [authGuard] },
  { path: 'inventario/articulo/:id', component: ItemPage, canActivate: [authGuard] },
  { path: '**', redirectTo: 'registro' },
];
