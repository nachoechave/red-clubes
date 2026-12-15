import type { HistorialCuotaImportada } from '../socios/socio.service';

/**
 * Declaraciones históricas importadas por CSV: no tienen importe, vencimiento ni comprobante
 * contable, así que "no pagó" no equivale a deuda vencida.
 */
export function periodoActualHistorico(fecha = new Date()): string {
  const partes = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit',
  }).formatToParts(fecha);
  const anio = partes.find((p) => p.type === 'year')?.value ?? String(fecha.getFullYear());
  const mes = partes.find((p) => p.type === 'month')?.value ?? String(fecha.getMonth() + 1).padStart(2, '0');
  return `${anio}-${mes}`;
}

export function estadoMensualDeclarado(registro: HistorialCuotaImportada): string {
  if (registro.estado === 'PAGADO') return 'Pago informado (CSV)';
  const actual = periodoActualHistorico();
  if (registro.periodo > actual) return 'Mes futuro · sin pago informado';
  if (registro.periodo === actual) return 'Mes en curso · sin pago informado';
  return 'Sin pago informado (vencimiento desconocido)';
}
