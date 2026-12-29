import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { Subject } from 'rxjs';
import { settle } from '../../../testing/settle';
import { Auth } from '../../core/auth/auth';
import { I18n } from '../../core/i18n/i18n';
import { ToastService } from '../../shared/toast';
import { AuthPage, authErrorKey } from './auth-page';

describe('authErrorKey', () => {
  it('explains the HTTP errors in simple words', () => {
    expect(authErrorKey(401, 'login')).toBe('auth.errWrong');
    expect(authErrorKey(409, 'register')).toBe('auth.errTaken');
    expect(authErrorKey(429, 'login')).toBe('auth.errTooMany');
    expect(authErrorKey(400, 'register')).toBe('auth.errInvalid');
    expect(authErrorKey(400, 'login')).toBe('auth.errWrong');
    expect(authErrorKey(0, 'login')).toBe('auth.errServer');
    expect(authErrorKey(undefined, 'login')).toBe('auth.errServer');
  });
});

describe('Login and register page (FR-01)', () => {
  let answer: Subject<{ token: string; user: { displayName: string } }>;
  let auth: { login: ReturnType<typeof vi.fn>; register: ReturnType<typeof vi.fn>; user: unknown };

  async function open(mode: 'login' | 'register', returnUrl?: string) {
    answer = new Subject();
    auth = { login: vi.fn(() => answer), register: vi.fn(() => answer), user: signal(null) };
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: Auth, useValue: auth }] });
    TestBed.inject(I18n).set('en');
    const goTo = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const fixture = TestBed.createComponent(AuthPage);
    fixture.componentRef.setInput('mode', mode);
    fixture.componentRef.setInput('returnUrl', returnUrl);
    await settle();
    const page = fixture.nativeElement as HTMLElement;
    const type = (name: string, value: string) => {
      const field = page.querySelector<HTMLInputElement>(`[formControlName="${name}"]`)!;
      field.value = value;
      field.dispatchEvent(new Event('input'));
    };
    const submit = async () => {
      page.querySelector('form')!.dispatchEvent(new Event('submit'));
      await settle();
    };
    return { page, type, submit, goTo };
  }

  it('sends nothing until the form is right, and says what is wrong', async () => {
    const { page, type, submit } = await open('login');
    await submit();
    expect(page.querySelectorAll('.field-error')).toHaveLength(2);
    type('email', 'not-an-email');
    type('password', 'short');
    await submit();
    expect(page.querySelectorAll('.field-error')).toHaveLength(2);
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('logs in once, greets the player and goes back to the page they wanted', async () => {
    const { page, type, submit, goTo } = await open('login', '/command');
    type('email', '  ana@viralnet.test ');
    type('password', 'password123');
    await submit();
    await submit();
    expect(auth.login).toHaveBeenCalledTimes(1);
    expect(auth.login).toHaveBeenCalledWith('ana@viralnet.test', 'password123');
    expect(page.querySelector<HTMLButtonElement>('.submit')!.disabled).toBe(true);

    answer.next({ token: 't', user: { displayName: 'Ana' } });
    answer.complete();
    await settle();
    expect(goTo).toHaveBeenCalledWith('/command');
    expect(TestBed.inject(ToastService).toasts()[0].text).toContain('Ana');
    expect(page.querySelector<HTMLButtonElement>('.submit')!.disabled).toBe(false);
  });

  it.each(['//evil.example', 'https://evil.example', undefined])('never sends the player to another website (%s)', async (returnUrl) => {
    const { type, submit, goTo } = await open('login', returnUrl);
    type('email', 'ana@viralnet.test');
    type('password', 'password123');
    await submit();
    answer.next({ token: 't', user: { displayName: 'Ana' } });
    expect(goTo).toHaveBeenCalledWith('/profile');
  });

  it('shows the error of the server and lets you try again', async () => {
    const { page, type, submit } = await open('login');
    type('email', 'ana@viralnet.test');
    type('password', 'password123');
    await submit();
    answer.error({ status: 401 });
    await settle();
    expect(page.querySelector('[role="alert"]')!.textContent).toContain(TestBed.inject(I18n).t('auth.errWrong'));
    expect(page.querySelector<HTMLButtonElement>('.submit')!.disabled).toBe(false);
  });

  it('registers only with a name and the same password twice', async () => {
    const { page, type, submit } = await open('register');
    type('displayName', 'Ana');
    type('email', 'ana@viralnet.test');
    type('password', 'password123');
    type('confirm', 'password124');
    await submit();
    expect(page.textContent).toContain(TestBed.inject(I18n).t('auth.vMismatch'));
    expect(auth.register).not.toHaveBeenCalled();
    type('confirm', 'password123');
    await submit();
    expect(auth.register).toHaveBeenCalledWith('ana@viralnet.test', 'password123', 'Ana');
  });
});
