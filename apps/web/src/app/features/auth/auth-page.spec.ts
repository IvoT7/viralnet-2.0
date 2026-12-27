import { FormControl, FormGroup } from '@angular/forms';
import { passwordsMatch } from '../../core/auth/password';
import { authErrorKey } from './auth-page';

describe('Login / register helpers', () => {
  it('checks that both passwords match', () => {
    const group = new FormGroup({ password: new FormControl('secret123'), confirm: new FormControl('secret123') });
    expect(passwordsMatch(group)).toBeNull();
    group.controls.confirm.setValue('secret124');
    expect(passwordsMatch(group)).toEqual({ mismatch: true });
  });

  it('turns HTTP errors into messages people understand', () => {
    expect(authErrorKey(401, 'login')).toBe('auth.errWrong');
    expect(authErrorKey(409, 'register')).toBe('auth.errTaken');
    expect(authErrorKey(429, 'login')).toBe('auth.errTooMany');
    expect(authErrorKey(400, 'register')).toBe('auth.errInvalid');
    expect(authErrorKey(0, 'login')).toBe('auth.errServer');
  });
});
