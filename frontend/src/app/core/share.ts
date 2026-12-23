/** Abre el menú de compartir del móvil o, si no lo hay, copia. Devuelve lo que hay que contar. */
export async function shareText(data: { text: string; url?: string; title?: string }): Promise<string> {
  try {
    if (navigator.share) {
      await navigator.share(data);
      return '';
    }
    return await copyText(data.url ?? data.text);
  } catch (error) {
    // Cerrar el menú de compartir no es un fallo
    return (error as Error).name === 'AbortError' ? '' : 'No se ha podido compartir.';
  }
}

export async function copyText(text: string): Promise<string> {
  try {
    await navigator.clipboard.writeText(text);
    return 'Copiado. Pégalo donde quieras.';
  } catch {
    return 'No se ha podido copiar.';
  }
}
