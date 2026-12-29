import type { ValidatorFn } from '@angular/forms';

/** Like Validators.minLength, but spaces around the text don't count, because the server cuts them off. */
export const minTrimmedLength =
  (min: number): ValidatorFn =>
  ({ value }) => {
    const length = String(value ?? '').trim().length;
    return length < min ? { minlength: { requiredLength: min, actualLength: length } } : null;
  };
