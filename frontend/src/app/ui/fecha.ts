/** Fechas para mostrar y tipear como en Argentina (DD/MM/AAAA), guardadas como ISO (AAAA-MM-DD). */

export const MESES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
] as const;

/** "2026-12-23" → "23/12/2026"; cualquier otra cosa → "". */
export function isoATexto(iso: string | null | undefined): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? '');
  return m ? `${m[3]}/${m[2]}/${m[1]}` : '';
}

/**
 * "23/12/2026", "23-12-2026" o "23.12.26" → "2026-12-23".
 * Devuelve null si la fecha no existe (31/02) o el texto no se entiende.
 */
export function textoAIso(texto: string): string | null {
  const m = /^\s*(\d{1,2})[/.-](\d{1,2})[/.-](\d{2}|\d{4})\s*$/.exec(texto);
  if (!m) return null;
  const dia = Number(m[1]);
  const mes = Number(m[2]);
  let anio = Number(m[3]);
  if (m[3].length === 2) anio += anio > 50 ? 1900 : 2000;
  const fecha = new Date(Date.UTC(anio, mes - 1, dia));
  if (fecha.getUTCFullYear() !== anio || fecha.getUTCMonth() !== mes - 1 || fecha.getUTCDate() !== dia) return null;
  return `${String(anio).padStart(4, '0')}-${String(mes).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}

/** Mientras se tipea solo números, agrega las barras: "2312" → "23/12", "23122026" → "23/12/2026". */
export function agregarBarras(texto: string): string {
  if (/[^\d]/.test(texto)) return texto;
  const d = texto.slice(0, 8);
  if (d.length <= 2) return d;
  if (d.length <= 4) return `${d.slice(0, 2)}/${d.slice(2)}`;
  return `${d.slice(0, 2)}/${d.slice(2, 4)}/${d.slice(4)}`;
}
