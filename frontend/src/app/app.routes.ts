import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth/auth.guard';
const sociosPage = () => import('./features/socios/socios-page').then((module) => module.SociosPage);
const actividadesPage = () => import('./features/actividades/actividades-page').then((module) => module.ActividadesPage);
const emptyRoute = () => import('./core/routing/empty-route.component').then((module) => module.EmptyRouteComponent);

const protectedSections = [
  'consulta-global',
  'solicitudes',
];

export const routes: Routes = [
  { path: 'login', loadComponent: emptyRoute, canActivate: [guestGuard] },
  ...protectedSections.map((path) => ({ path, loadComponent: emptyRoute, canActivate: [authGuard] })),
  // Pantallas ya separadas de App.
  { path: 'dashboard', loadComponent: () => import('./features/dashboard/dashboard-page').then((module) => module.DashboardPage), canActivate: [authGuard] },
  { path: 'socios', loadComponent: sociosPage, canActivate: [authGuard] },
  { path: 'socios/nuevo', loadComponent: () => import('./features/socios/nuevo-socio-page').then((module) => module.NuevoSocioPage), canActivate: [authGuard] },
  { path: 'socios/:id', loadComponent: sociosPage, canActivate: [authGuard] },
  { path: 'cuotas', loadComponent: () => import('./features/cuotas/cuotas-page').then((module) => module.CuotasPage), canActivate: [authGuard] },
  { path: 'deudores', loadComponent: () => import('./features/cuotas/deudores-page').then((module) => module.DeudoresPage), canActivate: [authGuard] },
  { path: 'configuracion', loadComponent: () => import('./features/configuracion/configuracion-page').then((module) => module.ConfiguracionPage), canActivate: [authGuard] },
  { path: 'usuarios', loadComponent: () => import('./features/usuarios/usuarios-page').then((module) => module.UsuariosPage), canActivate: [authGuard] },
  { path: 'clubes', loadComponent: () => import('./features/clubes/clubes-page').then((module) => module.ClubesPage), canActivate: [authGuard] },
  { path: 'actividades', loadComponent: actividadesPage, canActivate: [authGuard] },
  { path: 'actividades/:id', loadComponent: actividadesPage, canActivate: [authGuard] },
  { path: 'inscripciones', loadComponent: () => import('./features/inscripciones/inscripciones-page').then((module) => module.InscripcionesPage), canActivate: [authGuard] },
  { path: 'asistencias', loadComponent: () => import('./features/asistencias/asistencias-page').then((module) => module.AsistenciasPage), canActivate: [authGuard] },
  {
    path: 'reportes',
    loadComponent: () => import('./features/reportes/reportes-page').then((module) => module.ReportesPage),
    canActivate: [authGuard],
  },
  { path: 'nuevo-socio', redirectTo: 'socios/nuevo' },
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  { path: 'no-encontrado', loadComponent: emptyRoute },
  { path: '**', redirectTo: 'no-encontrado' },
];
