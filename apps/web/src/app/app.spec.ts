import { provideHttpClient } from '@angular/common/http';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, type Route, Router } from '@angular/router';
import { settle } from '../testing/settle';
import { App } from './app';
import { routes } from './app.routes';
import { API_URL } from './core/api/api-url';
import { Auth } from './core/auth/auth';
import { I18n } from './core/i18n/i18n';

@Component({ template: '<h1>Page</h1>' })
class Page {}

describe('App shell', () => {
  let page: HTMLElement;
  const user = signal<{ displayName: string } | null>(null);

  async function open(url: string, enabled = true) {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(),
        provideRouter([{ path: '**', component: Page }]),
        { provide: API_URL, useValue: enabled ? 'http://api.test/api' : '' },
        { provide: Auth, useValue: { enabled, user, ready: signal(true) } },
      ],
    });
    TestBed.inject(I18n).set('en');
    const fixture = TestBed.createComponent(App);
    page = fixture.nativeElement;
    document.body.appendChild(page);
    await settle();
    expect(page.querySelector('footer')).toBeNull();
    await TestBed.inject(Router).navigateByUrl(url);
    await settle();
  }
  beforeEach(() => user.set(null));

  it('shows the footer on a page, but not in the Command Center', async () => {
    await open('/lab');
    expect(page.querySelector('footer')).not.toBeNull();
    await TestBed.inject(Router).navigateByUrl('/command?replay=1');
    await settle();
    expect(page.querySelector('footer')).toBeNull();
    expect(page.querySelector('main')!.classList).toContain('main-full');
  });

  it('"Skip to content" moves the focus to the page and does not leave it', async () => {
    await open('/lab');
    page.querySelector<HTMLAnchorElement>('.skip-link')!.click();
    expect(document.activeElement).toBe(page.querySelector('main'));
    expect(TestBed.inject(Router).url).toBe('/lab');
  });

  it('switches the language and the theme for everything', async () => {
    await open('/lab');
    const lab = () => page.querySelector('nav a[href="/lab"]')!.textContent;
    const english = lab();
    page.querySelector<HTMLButtonElement>('.topbar .seg button')!.click();
    await settle();
    expect(lab()).not.toBe(english);
    const before = document.documentElement.dataset['theme'];
    page.querySelector<HTMLButtonElement>('.theme-toggle')!.click();
    await settle();
    expect(document.documentElement.dataset['theme']).not.toBe(before);
  });

  it('shows the login or the player', async () => {
    await open('/lab');
    expect(page.querySelector('.login-link')).not.toBeNull();
    user.set({ displayName: 'ana' });
    await settle();
    expect(page.querySelector('.login-link')).toBeNull();
    expect(page.querySelector('.account')!.textContent).toContain('ana');
    expect(page.querySelector('.account-avatar')!.textContent).toBe('A');
  });

  it('hides everything that needs the server when there is none', async () => {
    await open('/lab', false);
    expect(page.querySelector('.login-link, a[href="/leaderboard"], a[href="/multiplayer"]')).toBeNull();
    expect(page.querySelector('.nav-soon')).not.toBeNull();
  });
});

describe('Routes', () => {
  const pages = routes.filter((r): r is Route & { title: string } => r.path !== '**');

  it.each(pages.map((r) => [r.path || '(home)', r] as const))('%s loads its own page and has a translated title', async (_path, route) => {
    const i18n = TestBed.inject(I18n);
    for (const lang of ['mk', 'en'] as const) {
      i18n.set(lang);
      expect(i18n.t(route.title)).not.toBe(route.title);
    }
    expect(await route.loadComponent!()).toBeTypeOf('function');
  }, 20_000);

  it('an unknown address goes home', () => {
    expect(routes.at(-1)).toEqual({ path: '**', redirectTo: '' });
  });

  it('pages with private data have a guard', () => {
    const guarded = pages.filter((r) => r.canActivate?.length).map((r) => r.path);
    expect(guarded).toEqual(['login', 'register', 'profile', 'profile/settings', 'admin']);
  });
});
