/** Días y horarios de los grupos, guardados como texto ("Martes 10:00 hs"). Funciones puras. */

export const DIAS_SEMANA = ['Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo'];

export function formatearFechaIso(fecha: Date): string {
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}-${String(fecha.getDate()).padStart(2, '0')}`;
}

export function fechaActualIso(): string {
  return formatearFechaIso(new Date());
}

function sinAcentos(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

/** Un grupo sin días cargados se puede tomar cualquier día. */
export function esFechaDeClase(dias: string, fechaIso: string): boolean {
  if (!dias?.trim()) return true;
  const dia = new Date(`${fechaIso}T12:00:00`).getDay();
  const nombres = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  return sinAcentos(dias).includes(nombres[dia]);
}

/** Hoy o el próximo día de la semana pedido, en AAAA-MM-DD. */
export function proximaFechaParaDia(dia: string, desde = new Date()): string {
  const nombres = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
  const objetivo = nombres.indexOf(sinAcentos(dia));
  if (objetivo < 0) {
    return formatearFechaIso(desde);
  }
  const fecha = new Date(desde);
  fecha.setDate(fecha.getDate() + ((objetivo - fecha.getDay() + 7) % 7));
  return formatearFechaIso(fecha);
}

export function formatearDiaHorario(dia: string, hora: string): string {
  return `${dia} ${hora} hs`;
}

export function extraerDiaHorario(texto: string | null | undefined): { dia: string; hora: string } {
  const valor = texto ?? '';
  const normalizado = sinAcentos(valor);
  const dia = DIAS_SEMANA.find((item) => normalizado.includes(item.toLowerCase())) ?? 'Martes';
  const hora = valor.match(/(\d{1,2}:\d{2})/)?.[1] ?? '10:00';
  return { dia, hora };
}
