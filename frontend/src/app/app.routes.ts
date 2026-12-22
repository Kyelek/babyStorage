import { Routes } from '@angular/router';
import { CodePage } from './auth/code.page';
import { LoginPage } from './auth/login.page';
import { RegisterPage } from './auth/register.page';
import { BabyPage } from './baby/baby.page';
import { authGuard, babyGuard, guestGuard } from './core/guards';
import { HomePage } from './home.page';
import { InventoryPage } from './inventory/inventory.page';
import { ItemPage } from './inventory/item.page';
import { ListPage } from './inventory/list.page';
import { SectionPage } from './inventory/section.page';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'registro' },
  { path: 'registro', component: RegisterPage, canActivate: [guestGuard] },
  { path: 'registro/codigo', component: CodePage, canActivate: [guestGuard] },
  { path: 'entrar', component: LoginPage, canActivate: [guestGuard] },
  { path: 'bebe', component: BabyPage, canActivate: [authGuard] },
  { path: 'inicio', component: HomePage, canActivate: [authGuard, babyGuard] },
  { path: 'inventario', component: InventoryPage, canActivate: [authGuard] },
  { path: 'inventario/lista/:view', component: ListPage, canActivate: [authGuard] },
  { path: 'inventario/seccion/:id', component: SectionPage, canActivate: [authGuard] },
  { path: 'inventario/articulo/nuevo', component: ItemPage, canActivate: [authGuard] },
  { path: 'inventario/articulo/:id', component: ItemPage, canActivate: [authGuard] },
  { path: '**', redirectTo: 'registro' },
];
