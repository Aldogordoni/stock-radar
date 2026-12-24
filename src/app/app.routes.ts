import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { Store } from './core/store';

/** Pages with a portfolio on them open for members and for the demo */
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
  return router.parseUrl('/news');
};
/** Members go straight to their feed */
const front: CanActivateFn = async () => {
  const store = inject(Store), router = inject(Router);
  await store.start();
  return store.mode() !== 'member' || router.parseUrl('/news');
};

export const routes: Routes = [
  { path: '', pathMatch: 'full', title: 'Stock Radar: every story on your shares in one feed', canActivate: [front], loadComponent: () => import('./pages/home').then((m) => m.Home) },
  { path: 'demo', canActivate: [demo], children: [] },
  { path: 'outlook', title: 'Outlook | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/outlook').then((m) => m.Outlook) },
  { path: 'dates', title: 'Dates | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/dates').then((m) => m.Dates) },
  { path: 'news', title: 'News | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/news').then((m) => m.News) },
  { path: 'holdings', title: 'Holdings | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/holdings').then((m) => m.Holdings) },
  { path: 'stock/:symbol', title: 'Stock | Stock Radar', canActivate: [withPortfolio], loadComponent: () => import('./pages/stock').then((m) => m.Stock) },
  { path: 'account', title: 'Account | Stock Radar', canActivate: [members], loadComponent: () => import('./pages/account').then((m) => m.Account) },
  { path: 'sign-in', title: 'Sign in | Stock Radar', loadComponent: () => import('./pages/sign-in').then((m) => m.SignIn) },
  { path: 'join', title: 'Join | Stock Radar', loadComponent: () => import('./pages/join').then((m) => m.Join) },
  { path: 'method', title: 'How it works | Stock Radar', loadComponent: () => import('./pages/method').then((m) => m.Method) },
  { path: '**', title: 'Page not found | Stock Radar', loadComponent: () => import('./pages/not-found').then((m) => m.NotFound) },
];
