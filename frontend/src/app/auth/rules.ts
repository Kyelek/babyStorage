import { AbstractControl, ValidationErrors } from '@angular/forms';

export const EMAIL = /^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$/;

// bcrypt no lee más de 72 bytes, y una letra con tilde ocupa dos
export const maxBytes = (control: AbstractControl<string>): ValidationErrors | null =>
  new TextEncoder().encode(control.value).length > 72 ? { maxBytes: true } : null;
