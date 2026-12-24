// Los mismos límites que comprueba el backend.

const EMAIL = /^\s*[^@\s]+@[^@\s]+\.[^@\s]+\s*$/;
const USERNAME = /^\s*[\p{L}\p{N} ._-]{3,30}\s*$/u;

/** Lo que le pasa a cada dato, o vacío si vale. */
export const problems = {
  username: (value: string) => (USERNAME.test(value) ? '' : 'De 3 a 30 letras o números.'),
  email: (value: string) => (EMAIL.test(value) ? '' : 'Escribe un correo válido.'),
  // bcrypt no lee más de 72 bytes, y una letra con tilde ocupa dos
  password: (value: string) => (value.length >= 8 && new TextEncoder().encode(value).length <= 72 ? '' : 'Entre 8 y 72 caracteres.'),
  code: (value: string) => (/^\s*\d{6}\s*$/.test(value) ? '' : 'Son 6 cifras.'),
};
