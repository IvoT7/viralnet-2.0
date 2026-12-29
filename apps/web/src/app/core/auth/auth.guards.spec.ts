import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { Auth } from './auth';
import { adminGuard, authGuard, guestGuard } from './auth.guards';

@Component({ template: '' })
class Page {}

function setup(who: 'guest' | 'user' | 'admin', { enabled = true, ready = true } = {}) {
  const auth = { enabled, ready: signal(ready), isLoggedIn: signal(who !== 'guest'), isAdmin: signal(who === 'admin') };
  TestBed.configureTestingModule({
    providers: [
      { provide: Auth, useValue: auth },
      provideRouter([
        { path: '', component: Page },
        { path: 'login', component: Page, canActivate: [guestGuard] },
        { path: 'profile', component: Page, canActivate: [authGuard] },
        { path: 'admin', component: Page, canActivate: [adminGuard] },
      ]),
    ],
  });
  return auth;
}

describe('Route guards (FR-01, FR-17)', () => {
  it.each([
    ['guest', '/profile', '/login?returnUrl=%2Fprofile'],
    ['guest', '/admin', '/login?returnUrl=%2Fadmin'],
    ['guest', '/login', '/login'],
    ['user', '/profile', '/profile'],
    ['user', '/admin', '/profile'],
    ['user', '/login', '/profile'],
    ['admin', '/admin', '/admin'],
  ] as const)('%s opens %s and lands on %s', async (who, url, landsOn) => {
    setup(who);
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe(landsOn);
  });

  it.each(['/profile', '/admin', '/login'])('without an API %s goes home', async (url) => {
    setup('admin', { enabled: false });
    await (await RouterTestingHarness.create()).navigateByUrl(url);
    expect(TestBed.inject(Router).url).toBe('/');
  });

  it('waits until the stored login has been checked', async () => {
    const auth = setup('guest', { ready: false });
    const router = TestBed.inject(Router);
    const going = router.navigateByUrl('/profile');
    TestBed.tick();
    expect(router.url).toBe('/');
    auth.isLoggedIn.set(true);
    auth.ready.set(true);
    TestBed.tick();
    await going;
    expect(router.url).toBe('/profile');
  });
});
