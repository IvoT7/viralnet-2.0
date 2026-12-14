import type { Routes } from '@angular/router';

/** Every page is lazy-loaded, so the heavy map and chart code only downloads when needed. */
export const routes: Routes = [
  {
    path: '',
    title: 'title.home',
    loadComponent: () => import('./features/landing/landing').then((m) => m.Landing),
  },
  {
    path: 'lab',
    title: 'title.lab',
    loadComponent: () => import('./features/lab/lab').then((m) => m.Lab),
  },
  {
    path: 'command',
    title: 'title.command',
    loadComponent: () => import('./features/command/command').then((m) => m.Command),
  },
  { path: '**', redirectTo: '' },
];
