import { CanMatchFn, Routes } from '@angular/router';
import { Shell } from './core/shell/shell';
import { AuthLayout } from './core/auth-layout/auth-layout';

// Paths that are shown in the auth layout.
// The auth block below matches only for these. Without this check "/" would match the block
// (it has an empty path) and show an empty auth layout instead of Home.
const AUTH_PATHS = ['login', 'register', 'forgot-password'];
const isAuthPath: CanMatchFn = (_route, segments) => AUTH_PATHS.includes(segments[0]?.path ?? '');

// Every page lives inside the shell, including "Page not found", so navigation stays visible.
export const routes: Routes = [
  // Sign-in screens live outside the shell, so there is no navigation before signing in.
  // This block must stay before the shell block: the shell has a catch-all route.
  {
    path: '',
    component: AuthLayout,
    canMatch: [isAuthPath],
    children: [
      {
        path: 'login',
        title: 'Sign in - FitApp',
        loadComponent: () => import('./features/auth/login/login').then((m) => m.Login),
      },
      {
        path: 'register',
        title: 'Create account - FitApp',
        loadComponent: () => import('./features/auth/register/register').then((m) => m.Register),
      },
      {
        path: 'forgot-password',
        title: 'Forgot password - FitApp',
        loadComponent: () =>
          import('./features/auth/forgot-password/forgot-password').then((m) => m.ForgotPassword),
      },
    ],
  },
  // Every other page lives inside the shell, including "Page not found", so navigation stays visible.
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
