import { Routes } from '@angular/router';
import { CodePage } from './account/code.page';
import { DeleteAccountPage } from './account/delete-account.page';
import { LoginPage } from './account/login.page';
import { RecoverPage } from './account/recover.page';
import { RegisterPage } from './account/register.page';
import { StartPage } from './account/start.page';
import { BabyPage } from './baby/baby.page';
import { authGuard, babyGuard, guestGuard, joinGuard } from './core/guards';
import { FamilyPage } from './family/family.page';
import { JoinPage } from './family/join.page';
import { HomePage } from './home.page';
import { AppointmentsPage } from './log/appointments.page';
import { HistoryPage } from './log/history.page';
import { LogPage } from './log/log.page';
import { HandPage } from './menu/hand.page';
import { MenuPage, MENUS } from './menu/menu.page';
import { LegalPage } from './more/legal.page';
import { ThingsPage } from './things/things.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'hola' },
  { path: 'hola', component: StartPage, canActivate: [guestGuard] },
  { path: 'registro', component: RegisterPage, canActivate: [guestGuard] },
  { path: 'registro/codigo', component: CodePage, canActivate: [guestGuard] },
  { path: 'entrar', component: LoginPage, canActivate: [guestGuard] },
  { path: 'recuperar', component: RecoverPage, canActivate: [guestGuard] },
  { path: 'privacidad', component: LegalPage, data: { page: 'privacy' } },
  { path: 'terminos', component: LegalPage, data: { page: 'terms' } },
  { path: 'mano', component: HandPage, canActivate: [authGuard] },
  { path: 'bebe', component: BabyPage, canActivate: [authGuard] },
  { path: 'inicio', component: HomePage, canActivate: [authGuard, babyGuard] },
  { path: 'toma', component: LogPage, data: { kind: 'FEEDING' }, canActivate: [authGuard] },
  { path: 'sueno', component: LogPage, data: { kind: 'SLEEP' }, canActivate: [authGuard] },
  { path: 'panal', component: LogPage, data: { kind: 'DIAPER' }, canActivate: [authGuard] },
  { path: 'peso', component: LogPage, data: { kind: 'WEIGHT' }, canActivate: [authGuard] },
  { path: 'apuntes', component: HistoryPage, canActivate: [authGuard] },
  { path: 'citas', component: AppointmentsPage, canActivate: [authGuard] },
  { path: 'cosas', component: ThingsPage, canActivate: [authGuard] },
  ...Object.keys(MENUS).map((name) => ({ path: name, component: MenuPage, data: { name }, canActivate: [authGuard] })),
  { path: 'familia', component: FamilyPage, canActivate: [authGuard] },
  { path: 'unirse', component: JoinPage, canActivate: [joinGuard] },
  { path: 'borrar-cuenta', component: DeleteAccountPage, canActivate: [authGuard] },
  { path: '**', redirectTo: 'hola' },
];
