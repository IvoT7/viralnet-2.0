import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router, type UrlTree } from '@angular/router';
import { firstValueFrom, type Observable } from 'rxjs';
import { API_URL } from '../api/api-url';
import { Auth, type User } from './auth';
import { adminGuard, authGuard } from './auth.guards';
import { authInterceptor } from './auth.interceptor';

const API = 'http://api.test/api';
const ana: User = { id: 'u1', email: 'ana@x.mk', displayName: 'Ана', role: 'user', createdAt: '2026-12-18T09:00:00Z' };

function setup() {
  TestBed.configureTestingModule({
    providers: [
      provideHttpClient(withInterceptors([authInterceptor])),
      provideHttpClientTesting(),
      provideRouter([]),
      { provide: API_URL, useValue: API },
    ],
  });
  return { auth: TestBed.inject(Auth), http: TestBed.inject(HttpTestingController), client: TestBed.inject(HttpClient) };
}

function login(auth: Auth, http: HttpTestingController, user: User = ana) {
  auth.login(user.email, 'password123').subscribe();
  http.expectOne(`${API}/auth/login`).flush({ token: 'jwt-token', user });
}

describe('Auth service + interceptor', () => {
  beforeEach(() => localStorage.clear());

  it('logs in, keeps the token and logs out', () => {
    const { auth, http } = setup();
    expect(auth.isLoggedIn()).toBe(false);
    login(auth, http);
    expect(auth.isLoggedIn()).toBe(true);
    expect(auth.user()?.displayName).toBe('Ана');
    expect(localStorage.getItem('viralnet.token')).toBe('jwt-token');
    auth.logout();
    expect(auth.isLoggedIn()).toBe(false);
    expect(localStorage.getItem('viralnet.token')).toBeNull();
  });

  it('adds the token to API requests only, never to other sites', () => {
    const { auth, http, client } = setup();
    login(auth, http);
    client.get(`${API}/scenarios/mine`).subscribe();
    client.get('https://example.com/data.json').subscribe();
    expect(http.expectOne(`${API}/scenarios/mine`).request.headers.get('Authorization')).toBe('Bearer jwt-token');
    expect(http.expectOne('https://example.com/data.json').request.headers.has('Authorization')).toBe(false);
  });

  it('logs out when the API rejects the token', () => {
    const { auth, http, client } = setup();
    login(auth, http);
    client.get(`${API}/scenarios/mine`).subscribe({ error: () => undefined });
    http.expectOne(`${API}/scenarios/mine`).flush({}, { status: 401, statusText: 'Unauthorized' });
    expect(auth.isLoggedIn()).toBe(false);
  });

  it('restores the session from a stored token after a refresh', async () => {
    localStorage.setItem('viralnet.token', 'stored-token');
    const { auth, http } = setup();
    expect(auth.ready()).toBe(false);
    await Promise.resolve(); // restore() is deferred by a microtask
    const req = http.expectOne(`${API}/auth/me`);
    expect(req.request.headers.get('Authorization')).toBe('Bearer stored-token');
    req.flush(ana);
    expect(auth.ready()).toBe(true);
    expect(auth.user()?.id).toBe('u1');
  });
});

describe('Route guards', () => {
  beforeEach(() => localStorage.clear());

  const run = (guard: typeof authGuard, url: string) =>
    TestBed.runInInjectionContext(
      () => guard({} as never, { url } as never) as Observable<boolean | UrlTree>,
    );

  it('authGuard sends guests to /login and remembers where they wanted to go', async () => {
    setup();
    const result = await firstValueFrom(run(authGuard, '/profile'));
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/login?returnUrl=%2Fprofile');
  });

  it('adminGuard lets admins in and sends other users to their profile', async () => {
    const { auth, http } = setup();
    login(auth, http);
    const asUser = await firstValueFrom(run(adminGuard, '/admin'));
    expect(TestBed.inject(Router).serializeUrl(asUser as UrlTree)).toBe('/profile');

    login(auth, http, { ...ana, role: 'admin' });
    expect(await firstValueFrom(run(adminGuard, '/admin'))).toBe(true);
  });
});
