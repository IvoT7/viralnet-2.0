import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { API_URL } from '../../core/api/api-url';
import { Auth, type User } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { Settings, settingsErrorKey } from './settings';

const API = 'http://api.test/api';
const ana: User = { id: 'u1', email: 'ana@x.mk', displayName: 'Ana', role: 'user', createdAt: '2026-12-18T09:00:00Z' };

function setup() {
  localStorage.clear();
  TestBed.configureTestingModule({
    providers: [provideHttpClient(), provideHttpClientTesting(), provideRouter([]), { provide: API_URL, useValue: API }],
  });
  TestBed.inject(I18n).set('en');
  const auth = TestBed.inject(Auth);
  const http = TestBed.inject(HttpTestingController);
  auth.login(ana.email, 'password123').subscribe();
  http.expectOne(`${API}/auth/login`).flush({ token: 'old-token', user: ana });
  const fixture = TestBed.createComponent(Settings);
  fixture.detectChanges();
  const el = fixture.nativeElement as HTMLElement;
  /** Fills the fields of one section (0 = name, 1 = password, 2 = delete) and sends the form. */
  const submit = (section: number, values: Record<string, string>) => {
    const form = el.querySelectorAll('form')[section];
    for (const [name, value] of Object.entries(values)) {
      const input = form.querySelector<HTMLInputElement>(`[formcontrolname="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    form.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    return form;
  };
  return { fixture, auth, http, el, submit };
}

describe('Account settings (/profile/settings) (FR-01)', () => {
  it('starts with your name and saves a new one', () => {
    const { auth, http, el, submit } = setup();
    expect(el.querySelector<HTMLInputElement>('[formcontrolname="displayName"]')!.value).toBe('Ana');
    submit(0, { displayName: 'A' });
    expect(submit(0, { displayName: '   ' }).querySelector('.field-error')).not.toBeNull();
    submit(0, { displayName: ' Marija ' });
    const req = http.expectOne({ method: 'PATCH', url: `${API}/auth/me` });
    expect(req.request.body).toEqual({ displayName: 'Marija' });
    req.flush({ ...ana, displayName: 'Marija' });
    expect(auth.user()?.displayName).toBe('Marija');
    http.verify();
  });

  it('changes the password, keeps this device logged in and clears the fields', () => {
    const { fixture, auth, http, submit } = setup();
    let form = submit(1, { current: 'password123', password: 'new-password', confirm: 'new-passwort' });
    expect(form.textContent).toContain('The passwords do not match');
    http.verify();

    form = submit(1, { confirm: 'new-password' });
    http.expectOne(`${API}/auth/password`).flush({}, { status: 403, statusText: 'Forbidden' });
    fixture.detectChanges();
    expect(form.querySelector('[role="alert"]')!.textContent).toBe('Wrong password');

    submit(1, {});
    const req = http.expectOne({ method: 'POST', url: `${API}/auth/password` });
    expect(req.request.body).toEqual({ current: 'password123', password: 'new-password' });
    req.flush({ token: 'new-token', user: ana });
    fixture.detectChanges();
    expect(auth.token()).toBe('new-token');
    expect(localStorage.getItem('viralnet.token')).toBe('new-token');
    expect(form.querySelector('[role="alert"]')).toBeNull();
    expect(form.querySelector<HTMLInputElement>('[formcontrolname="current"]')!.value).toBe('');
  });

  it('deletes the account only after a yes, then logs out and goes home', () => {
    const { auth, http, submit } = setup();
    const go = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    submit(2, { password: 'password123' });
    http.verify();
    ask.mockReturnValue(true);
    submit(2, {});
    const req = http.expectOne({ method: 'DELETE', url: `${API}/auth/me` });
    expect(req.request.body).toEqual({ password: 'password123' });
    req.flush(null);
    expect(auth.isLoggedIn()).toBe(false);
    expect(go).toHaveBeenCalledWith('/');
    ask.mockRestore();
  });

  it('has a message for every answer', () => {
    expect(settingsErrorKey(403)).toBe('settings.errPassword');
    expect(settingsErrorKey(409)).toBe('settings.errLastAdmin');
    expect(settingsErrorKey(429)).toBe('auth.errTooMany');
    expect(settingsErrorKey(0)).toBe('auth.errServer');
  });
});
