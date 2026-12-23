const KEY = 'invitacion';

/**
 * El pase del enlace para compartir, guardado mientras la persona entra o crea su cuenta.
 * En localStorage porque al buscar el código en el correo se puede volver en otra pestaña.
 */
export const pendingInvitation = {
  get(): string | null {
    try {
      return localStorage.getItem(KEY);
    } catch {
      return null;
    }
  },
  set(token: string): void {
    try {
      localStorage.setItem(KEY, token);
    } catch {
      // Sin almacenamiento habrá que volver a abrir el enlace después de entrar
    }
  },
  clear(): void {
    try {
      localStorage.removeItem(KEY);
    } catch {
      // No había nada guardado
    }
  },
};
