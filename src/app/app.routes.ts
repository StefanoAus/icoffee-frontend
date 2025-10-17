import { Routes } from '@angular/router';
import { LoginComponent } from './login/login.component';
import { DashboardComponent } from './dashboard/dashboard.component';
import { AdminComponent } from './admin/admin.component';
import { GroupAdminComponent } from './group-admin/group-admin.component';
import { MenuAdminComponent } from './menu-admin/menu-admin.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'login' },
  { path: 'login', component: LoginComponent },
  { path: 'dashboard', component: DashboardComponent },
  { path: 'admin', component: AdminComponent },
  { path: 'admin/groups', component: GroupAdminComponent },
  { path: 'admin/menu', component: MenuAdminComponent }
];
