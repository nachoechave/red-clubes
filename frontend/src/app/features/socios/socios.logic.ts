import { CuotaVista } from '../../core/models/gestion.models';

/** Cómo está la cuenta de un participante, para la tabla y la ficha de Socios. Funciones puras. */
export type TonoCuenta = 'alerta' | 'aviso' | 'ok' | 'cargando';

export interface CuentaSocio {
  tono: TonoCuenta;
  /** Texto corto para la etiqueta de la tabla: "Debe 2 cuotas", "Vence el 20/12", "Al día". */
  etiqueta: string;
  saldo: number;
  /** Cuotas con saldo, de la más vieja a la más nueva. */
  adeudadas: CuotaVista[];
}

/** Una cuota cuenta como deuda si tiene saldo y no está pagada ni anulada. */
export function cuotaAdeudada(cuota: CuotaVista): boolean {
  return cuota.estado !== 'PAGADA' && cuota.estado !== 'ANULADA' && cuota.saldoPendiente > 0;
}

/** Vencida: marcada así por el backend, o pendiente con la fecha de vencimiento ya pasada. */
export function cuotaVencida(cuota: CuotaVista, hoy: string): boolean {
  return cuota.estado === 'VENCIDA' || (!!cuota.vencimiento && cuota.vencimiento < hoy);
}

/** Fecha local en formato AAAA-MM-DD, para comparar con los vencimientos. */
export function fechaIso(fecha: Date): string {
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${fecha.getFullYear()}-${mes}-${dia}`;
}

export function cuentaDelSocio(socioId: number, cuotas: CuotaVista[], cargadas: boolean, ahora = new Date()): CuentaSocio {
  if (!cargadas) {
    return { tono: 'cargando', etiqueta: 'Cargando', saldo: 0, adeudadas: [] };
  }
  const adeudadas = cuotas
    .filter((cuota) => cuota.socioId === socioId && cuotaAdeudada(cuota))
    .sort((a, b) => (a.vencimiento ?? '').localeCompare(b.vencimiento ?? ''));
  const saldo = adeudadas.reduce((total, cuota) => total + cuota.saldoPendiente, 0);
  if (adeudadas.length === 0) {
    return { tono: 'ok', etiqueta: 'Al día', saldo: 0, adeudadas };
  }
  const hoy = fechaIso(ahora);
  const vencidas = adeudadas.filter((cuota) => cuotaVencida(cuota, hoy)).length;
  if (vencidas > 0) {
    return { tono: 'alerta', etiqueta: vencidas === 1 ? 'Debe 1 cuota' : `Debe ${vencidas} cuotas`, saldo, adeudadas };
  }
  const proxima = adeudadas[0].vencimiento;
  return { tono: 'aviso', etiqueta: proxima ? `Vence el ${diaMes(proxima)}` : 'Por vencer', saldo, adeudadas };
}

/** "2026-12-20" → "20/12". */
export function diaMes(fecha: string): string {
  const [, mes, dia] = fecha.split('-');
  return dia && mes ? `${dia}/${mes}` : fecha;
}

/** "2026-11" → "noviembre"; si no tiene ese formato, el texto tal cual. */
export function nombrePeriodo(periodo: string, conAnio = false): string {
  const partes = periodo.match(/^(\d{4})-(\d{2})$/);
  if (!partes) {
    return periodo;
  }
  const fecha = new Date(Number(partes[1]), Number(partes[2]) - 1, 1);
  const mes = new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(fecha);
  return conAnio ? `${mes} de ${partes[1]}` : mes;
}

/** "Debe noviembre y diciembre", "Debe 5 cuotas", "Vence el 20/12". */
export function detalleDeuda(cuenta: CuentaSocio): string {
  if (cuenta.tono === 'aviso') {
    return `Cuota por vencer · ${cuenta.etiqueta.toLowerCase()}`;
  }
  const periodos = cuenta.adeudadas.map((cuota) => cuota.periodo || cuota.mes).filter(Boolean);
  if (periodos.length === 0 || periodos.length > 3) {
    return cuenta.adeudadas.length === 1 ? 'Debe 1 cuota' : `Debe ${cuenta.adeudadas.length} cuotas`;
  }
  const anios = new Set(periodos.map((periodo) => periodo.slice(0, 4)));
  const nombres = periodos.map((periodo) => nombrePeriodo(periodo, anios.size > 1));
  const lista = nombres.length === 1 ? nombres[0] : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
  return `Debe ${lista}`;
}

/** "Socios" → "socio", "Alumnos" → "alumno". */
export function singular(etiqueta: string): string {
  return etiqueta.toLowerCase().replace(/s$/, '');
}

/** "12345678" → "12.345.678"; otros formatos quedan como están. */
export function dniConPuntos(dni: string | null | undefined): string {
  if (!dni) {
    return '';
  }
  return /^\d{7,8}$/.test(dni) ? dni.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : dni;
}

/** Páginas de la tabla. */
export const POR_PAGINA = 25;

export function totalPaginas(cantidad: number, porPagina = POR_PAGINA): number {
  return Math.max(1, Math.ceil(cantidad / porPagina));
}
