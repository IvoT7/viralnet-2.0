import type { AbstractControl, ValidationErrors } from '@angular/forms';

/** Cross-field validator: "repeat password" must match (register and account settings). */
export function passwordsMatch(group: AbstractControl): ValidationErrors | null {
  const { password, confirm } = group.value as { password: string; confirm: string };
  return confirm && password !== confirm ? { mismatch: true } : null;
}
