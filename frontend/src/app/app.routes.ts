import { Routes } from '@angular/router';
import { CodePage } from './auth/code.page';
import { LoginPage } from './auth/login.page';
import { RegisterPage } from './auth/register.page';
import { authGuard, guestGuard } from './core/guards';
import { HomePage } from './home.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'registro' },
  { path: 'registro', component: RegisterPage, canActivate: [guestGuard] },
  { path: 'registro/codigo', component: CodePage, canActivate: [guestGuard] },
  { path: 'entrar', component: LoginPage, canActivate: [guestGuard] },
  { path: 'inicio', component: HomePage, canActivate: [authGuard] },
  { path: '**', redirectTo: 'registro' },
];
