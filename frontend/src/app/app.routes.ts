import { Routes } from '@angular/router';
import { Shell } from './core/shell/shell';

// Every page lives inside the shell, including "Page not found", so navigation stays visible.
export const routes: Routes = [
  {
    path: '',
    component: Shell,
    children: [
      {
        path: '',
        pathMatch: 'full',
        title: 'Home - FitApp',
        loadComponent: () => import('./features/home/home').then((m) => m.Home),
      },
      {
        path: 'nutrition',
        title: 'Nutrition - FitApp',
        loadComponent: () => import('./features/nutrition/nutrition').then((m) => m.Nutrition),
      },
      {
        path: 'workouts',
        title: 'Workouts - FitApp',
        loadComponent: () => import('./features/workouts/workouts').then((m) => m.Workouts),
      },
      {
        path: 'statistics',
        title: 'Statistics - FitApp',
        loadComponent: () => import('./features/statistics/statistics').then((m) => m.Statistics),
      },
      {
        path: 'settings',
        title: 'Settings - FitApp',
        loadComponent: () => import('./features/settings/settings').then((m) => m.Settings),
      },
      {
        path: '**',
        title: 'Page not found - FitApp',
        loadComponent: () => import('./features/not-found/not-found').then((m) => m.NotFound),
      },
    ],
  },
];
