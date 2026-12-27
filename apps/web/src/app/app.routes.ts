import type { Routes } from '@angular/router';
import { adminGuard, authGuard, guestGuard } from './core/auth/auth.guards';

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
  {
    path: 'data',
    title: 'title.data',
    loadComponent: () => import('./features/data/data').then((m) => m.RealData),
  },
  {
    path: 'multiplayer',
    title: 'title.multiplayer',
    loadComponent: () => import('./features/multiplayer/multiplayer').then((m) => m.Multiplayer),
  },
  {
    path: 'audience',
    title: 'title.audience',
    loadComponent: () => import('./features/audience/audience-host').then((m) => m.AudienceHost),
  },
  {
    path: 'audience/:code',
    title: 'title.audience',
    loadComponent: () => import('./features/audience/audience-phone').then((m) => m.AudiencePhone),
  },
  {
    path: 'leaderboard',
    title: 'title.leaderboard',
    loadComponent: () => import('./features/leaderboard/leaderboard').then((m) => m.Leaderboard),
  },
  {
    path: 'login',
    title: 'title.login',
    canActivate: [guestGuard],
    data: { mode: 'login' },
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'register',
    title: 'title.register',
    canActivate: [guestGuard],
    data: { mode: 'register' },
    loadComponent: () => import('./features/auth/auth-page').then((m) => m.AuthPage),
  },
  {
    path: 'profile',
    title: 'title.profile',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/profile').then((m) => m.Profile),
  },
  {
    path: 'profile/settings',
    title: 'title.settings',
    canActivate: [authGuard],
    loadComponent: () => import('./features/profile/settings').then((m) => m.Settings),
  },
  {
    path: 'admin',
    title: 'title.admin',
    canActivate: [adminGuard],
    loadComponent: () => import('./features/admin/admin').then((m) => m.Admin),
  },
  { path: '**', redirectTo: '' },
];
