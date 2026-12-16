import { CuotaVista } from '../../core/models/gestion.models';
import { cuotaAdeudada, cuotaVencida, diaMes, fechaIso } from '../socios/socios.logic';

/** Cálculos de la pantalla Cuotas. Funciones puras. */

export type VistaCuotas = 'TODAS' | 'SIN_PAGAR' | 'VENCIDAS' | 'PAGADAS' | 'ANULADAS';
export type TonoCuota = 'alerta' | 'aviso' | 'ok' | 'neutro' | 'inactivo';

export interface EstadoVisible {
  tono: TonoCuota;
  texto: string;
}

const UN_DIA = 24 * 60 * 60 * 1000;

function diasDesde(fecha: string, ahora: Date): number {
  const [anio, mes, dia] = fecha.split('-').map(Number);
  if (!anio || !mes || !dia) {
    return 0;
  }
  const hoy = new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate());
  return Math.round((hoy.getTime() - new Date(anio, mes - 1, dia).getTime()) / UN_DIA);
}

export function estadoDeCuota(cuota: CuotaVista, ahora = new Date()): EstadoVisible {
  if (cuota.estado === 'ANULADA') {
    return { tono: 'inactivo', texto: 'Anulada' };
  }
  if (!cuotaAdeudada(cuota)) {
    return { tono: 'ok', texto: 'Pagada' };
  }
  if (cuotaVencida(cuota, fechaIso(ahora))) {
    const dias = cuota.vencimiento ? diasDesde(cuota.vencimiento, ahora) : 0;
    return { tono: 'alerta', texto: dias > 1 ? `Vencida hace ${dias} días` : dias === 1 ? 'Vencida ayer' : 'Vencida' };
  }
  if (cuota.pagado > 0 || cuota.saldoPendiente < cuota.importe) {
    return { tono: 'aviso', texto: 'Pago parcial' };
  }
  return { tono: 'neutro', texto: cuota.vencimiento ? `Vence el ${diaMes(cuota.vencimiento)}` : 'Pendiente' };
}

export function coincideVista(cuota: CuotaVista, vista: VistaCuotas, ahora = new Date()): boolean {
  switch (vista) {
    case 'SIN_PAGAR': return cuotaAdeudada(cuota);
    case 'VENCIDAS': return cuotaAdeudada(cuota) && cuotaVencida(cuota, fechaIso(ahora));
    case 'PAGADAS': return cuota.estado !== 'ANULADA' && !cuotaAdeudada(cuota);
    case 'ANULADAS': return cuota.estado === 'ANULADA';
    default: return true;
  }
}

export interface ResumenCobranza {
  emitidas: number;
  total: number;
  cobrado: number;
  pendiente: number;
  vencido: number;
  pagadas: number;
  pendientes: number;
  vencidas: number;
  sociosConVencidas: number;
  /** Porcentajes enteros de la barra; suman 100 si hay algo emitido. */
  barra: { cobrado: number; pendiente: number; vencido: number };
}

/** Cuánto se emitió, cobró y adeuda en un conjunto de cuotas. Las anuladas no cuentan. */
export function resumenCobranza(cuotas: CuotaVista[], ahora = new Date()): ResumenCobranza {
  const hoy = fechaIso(ahora);
  const vigentes = cuotas.filter((cuota) => cuota.estado !== 'ANULADA');
  const resumen = { emitidas: vigentes.length, total: 0, cobrado: 0, pendiente: 0, vencido: 0, pagadas: 0, pendientes: 0, vencidas: 0 };
  const sociosConVencidas = new Set<number>();
  for (const cuota of vigentes) {
    resumen.total += cuota.importe;
    resumen.cobrado += Math.max(0, cuota.importe - cuota.saldoPendiente);
    if (!cuotaAdeudada(cuota)) {
      resumen.pagadas++;
    } else if (cuotaVencida(cuota, hoy)) {
      resumen.vencido += cuota.saldoPendiente;
      resumen.vencidas++;
      sociosConVencidas.add(cuota.socioId);
    } else {
      resumen.pendiente += cuota.saldoPendiente;
      resumen.pendientes++;
    }
  }
  const base = resumen.cobrado + resumen.pendiente + resumen.vencido;
  const pct = (valor: number) => (base > 0 ? Math.round((valor / base) * 100) : 0);
  const vencido = pct(resumen.vencido);
  const pendiente = pct(resumen.pendiente);
  const barra = base > 0 ? { cobrado: 100 - vencido - pendiente, pendiente, vencido } : { cobrado: 0, pendiente: 0, vencido: 0 };
  return { ...resumen, sociosConVencidas: sociosConVencidas.size, barra };
}

/** El mes en curso si tiene cuotas; si no, el último anterior con cuotas; si no hay, todos. */
export function periodoPorDefecto(periodos: string[], ahora = new Date()): string {
  const actual = fechaIso(ahora).slice(0, 7);
  if (periodos.includes(actual)) {
    return actual;
  }
  const anteriores = periodos.filter((periodo) => periodo < actual).sort();
  return anteriores[anteriores.length - 1] ?? [...periodos].sort()[0] ?? 'TODOS';
}

/** "2026-12" → "Diciembre 2026"; otro texto queda igual. */
export function textoPeriodo(periodo: string): string {
  const partes = periodo.match(/^(\d{4})-(\d{2})$/);
  if (!partes) {
    return periodo;
  }
  const mes = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(new Date(Number(partes[1]), Number(partes[2]) - 1, 1));
  return `${mes.charAt(0).toUpperCase()}${mes.slice(1)} ${partes[1]}`;
}

/** El mes siguiente a un período "AAAA-MM". */
export function periodoSiguiente(periodo: string): string {
  const [anio, mes] = periodo.split('-').map(Number);
  const fecha = new Date(anio, mes, 1);
  return `${fecha.getFullYear()}-${String(fecha.getMonth() + 1).padStart(2, '0')}`;
}

/** El día 10 del mes; si ya pasó, una semana desde hoy, para no crear cuotas que nacen vencidas. */
export function vencimientoSugerido(periodo: string, ahora = new Date()): string {
  const diez = `${periodo}-10`;
  const hoy = fechaIso(ahora);
  if (diez >= hoy) {
    return diez;
  }
  return fechaIso(new Date(ahora.getFullYear(), ahora.getMonth(), ahora.getDate() + 7));
}

export function mensajeGeneracion(creadas: number, omitidas: number, periodo: string): string {
  const hechas = creadas === 1 ? `Se generó 1 cuota de ${periodo}.` : `Se generaron ${creadas} cuotas de ${periodo}.`;
  if (omitidas === 0) {
    return hechas;
  }
  return omitidas === 1
    ? `${hechas} A 1 persona no se le generó porque está inactiva o ya la tenía.`
    : `${hechas} A ${omitidas} personas no se les generó porque están inactivas o ya la tenían.`;
}
