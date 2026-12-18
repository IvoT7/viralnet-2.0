import type { HttpErrorResponse, HttpInterceptorFn } from '@angular/common/http';
import { inject } from '@angular/core';
import { catchError, throwError } from 'rxjs';
import { API_URL } from '../api/api-url';
import { Auth } from './auth';

/**
 * Adds `Authorization: Bearer <token>` to requests for our API (never to other sites),
 * and logs out when the API says the token is no longer valid.
 */
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(Auth);
  const apiUrl = inject(API_URL);
  const token = auth.token();
  const forApi = apiUrl !== '' && req.url.startsWith(apiUrl);

  const request = forApi && token ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } }) : req;
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      // A 401 on login itself just means a wrong password.
      if (forApi && token && error.status === 401 && !req.url.endsWith('/auth/login')) auth.logout();
      return throwError(() => error);
    }),
  );
};
