import { HttpClient } from '@angular/common/http';
import { computed, inject, Injectable, signal } from '@angular/core';
import { type Observable, tap } from 'rxjs';
import { API_URL } from '../api/api-url';

export type Role = 'user' | 'admin';

/** The logged-in user as the API returns it (never a password hash). */
export interface User {
  id: string;
  email: string;
  displayName: string;
  role: Role;
  createdAt: string;
}

interface AuthResult {
  token: string;
  user: User;
}

const TOKEN_KEY = 'viralnet.token';

/**
 * Login state for the whole app (FR-01), as signals. The JWT is kept in localStorage, so a
 * refresh keeps you logged in; `authInterceptor` adds it to every API request.
 */
@Injectable({ providedIn: 'root' })
export class Auth {
  private readonly http = inject(HttpClient);
  private readonly baseUrl = inject(API_URL);

  /** False when the app has no API (Netlify demo): no login there. */
  readonly enabled = this.baseUrl !== '';

  private readonly tokenSig = signal<string | null>(readToken());
  private readonly userSig = signal<User | null>(null);
  /** True once we know whether the stored token is still valid. Guards wait for it. */
  private readonly readySig = signal(false);

  readonly token = this.tokenSig.asReadonly();
  readonly user = this.userSig.asReadonly();
  readonly ready = this.readySig.asReadonly();
  readonly isLoggedIn = computed(() => this.userSig() !== null);
  readonly isAdmin = computed(() => this.userSig()?.role === 'admin');

  constructor() {
    // Deferred: the request goes through authInterceptor, which injects this service.
    if (this.enabled && this.tokenSig()) queueMicrotask(() => this.restore());
    else this.readySig.set(true);
  }

  login(email: string, password: string): Observable<AuthResult> {
    return this.http
      .post<AuthResult>(`${this.baseUrl}/auth/login`, { email, password })
      .pipe(tap((result) => this.start(result)));
  }

  register(email: string, password: string, displayName: string): Observable<AuthResult> {
    return this.http
      .post<AuthResult>(`${this.baseUrl}/auth/register`, { email, password, displayName })
      .pipe(tap((result) => this.start(result)));
  }

  /** Account settings: a new display name. */
  rename(displayName: string): Observable<User> {
    return this.http.patch<User>(`${this.baseUrl}/auth/me`, { displayName }).pipe(tap((user) => this.userSig.set(user)));
  }

  /** The server logs out every other device and sends a new token for this one. */
  changePassword(current: string, password: string): Observable<AuthResult> {
    return this.http
      .post<AuthResult>(`${this.baseUrl}/auth/password`, { current, password })
      .pipe(tap((result) => this.start(result)));
  }

  deleteAccount(password: string): Observable<void> {
    return this.http.delete<void>(`${this.baseUrl}/auth/me`, { body: { password } }).pipe(tap(() => this.logout()));
  }

  /** Logging out on this device = forgetting the token. */
  logout(): void {
    this.tokenSig.set(null);
    this.userSig.set(null);
    writeToken(null);
  }

  private start({ token, user }: AuthResult): void {
    this.tokenSig.set(token);
    this.userSig.set(user);
    this.readySig.set(true);
    writeToken(token);
  }

  /** After a refresh: ask the API who the stored token belongs to. */
  private restore(): void {
    this.http.get<User>(`${this.baseUrl}/auth/me`).subscribe({
      next: (user) => {
        this.userSig.set(user);
        this.readySig.set(true);
      },
      error: (error: { status?: number }) => {
        // Expired or unknown token: log out. Server down: keep the token for next time.
        if (error.status === 401 || error.status === 404) this.logout();
        this.readySig.set(true);
      },
    });
  }
}

function readToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

function writeToken(token: string | null): void {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    // Storage blocked: the login lasts until the tab is closed.
  }
}
