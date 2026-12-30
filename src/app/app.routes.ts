import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Store } from './core/store';

/** Pages with somebody's shares on them open for members and for the demo */
const withPortfolio: CanActivateFn = async () => {
  const store = inject(Store), router = inject(Router);
  await store.start();
  return store.mode() !== 'visitor' || router.parseUrl('/sign-in');
};
const members: CanActivateFn = async () => {
  const store = inject(Store), router = inject(Router);
  await store.start();
  return store.mode() === 'member' || router.parseUrl('/sign-in');
};
const demo: CanActivateFn = async () => {
  const store = inject(Store), router = inject(Router);
  await store.start();
  if (store.mode() !== 'member') await store.demo();
  return router.parseUrl('/');
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Stock Radar: the market news, explained', loadComponent: () => import('./pages/today').then((m) => m.Today) },
  { path: 'live', title: 'Live | Stock Radar', loadComponent: () => import('./pages/live').then((m) => m.Live) },
  { path: 'shares', title: 'Shares | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/shares').then((m) => m.Shares) },
  { path: 'news', redirectTo: '' }, // the address of the first version, still on home screens
  { path: 'demo', canActivate: [demo], children: [] },
  { path: 'outlook', title: 'Outlook | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/outlook').then((m) => m.Outlook) },
  { path: 'dates', title: 'Dates | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/dates').then((m) => m.Dates) },
  { path: 'holdings', title: 'Holdings | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/holdings').then((m) => m.Holdings) },
  { path: 'stock/:symbol', title: 'Share | Stock Radar', loadComponent: () => import('./pages/stock').then((m) => m.Stock) },
  { path: 'alerts', title: 'Notifications | Stock Radar', canActivate: [members], loadComponent: () => import('./pages/alerts').then((m) => m.Alerts) },
  { path: 'account', title: 'Account | Stock Radar', canActivate: [members], loadComponent: () => import('./pages/account').then((m) => m.Account) },
  { path: 'sign-in', title: 'Sign in | Stock Radar', loadComponent: () => import('./pages/sign-in').then((m) => m.SignIn) },
  { path: 'join', title: 'Join | Stock Radar', loadComponent: () => import('./pages/join').then((m) => m.Join) },
  { path: 'method', title: 'How it works | Stock Radar', loadComponent: () => import('./pages/method').then((m) => m.Method) },
  { path: '**', title: 'Page not found | Stock Radar', loadComponent: () => import('./pages/not-found').then((m) => m.NotFound) },
];
