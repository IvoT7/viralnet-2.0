import { inject } from '@angular/core';
import { toObservable } from '@angular/core/rxjs-interop';
import { type CanActivateFn, Router } from '@angular/router';
import { filter, map, take } from 'rxjs';
import { Auth } from './auth';

/** Waits until the stored token has been checked, then decides. */
function whenReady<T>(decide: () => T) {
  const auth = inject(Auth);
  return toObservable(auth.ready).pipe(
    filter(Boolean),
    take(1),
    map(() => decide()),
  );
}

/** Pages for logged-in users (profile). Guests go to /login and come back after. */
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!auth.enabled) return router.createUrlTree(['/']);
  return whenReady(() =>
    auth.isLoggedIn() ? true : router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } }),
  );
};

/** Admin pages. Logged-in non-admins go to their profile. */
export const adminGuard: CanActivateFn = (_route, state) => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!auth.enabled) return router.createUrlTree(['/']);
  return whenReady(() => {
    if (!auth.isLoggedIn()) return router.createUrlTree(['/login'], { queryParams: { returnUrl: state.url } });
    return auth.isAdmin() ? true : router.createUrlTree(['/profile']);
  });
};

/** Login/register pages: already logged in → profile. No API → home. */
export const guestGuard: CanActivateFn = () => {
  const auth = inject(Auth);
  const router = inject(Router);
  if (!auth.enabled) return router.createUrlTree(['/']);
  return whenReady(() => (auth.isLoggedIn() ? router.createUrlTree(['/profile']) : true));
};
