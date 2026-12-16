import { CuotaVista } from '../../core/models/gestion.models';
import {
  coincideVista, estadoDeCuota, mensajeGeneracion, periodoPorDefecto, periodoSiguiente, resumenCobranza, textoPeriodo, vencimientoSugerido,
} from './cuotas.logic';

const cuota = (datos: Partial<CuotaVista>): CuotaVista => ({
  id: 1, clubId: 1, socioId: 1, socioNombre: 'Ana Ruiz', socioDni: '1', mes: '2026-12', periodo: '2026-12',
  importe: 5000, pagado: 0, saldoPendiente: 5000, estado: 'PENDIENTE', vencimiento: '2026-12-20', ...datos,
});
const hoy = new Date(2026, 11, 16, 12);

describe('Cuotas: estado de cada cuota', () => {
  it('dice cuánto hace que venció, si hay pago parcial o cuándo vence', () => {
    expect(estadoDeCuota(cuota({ vencimiento: '2026-11-11' }), hoy)).toEqual({ tono: 'alerta', texto: 'Vencida hace 35 días' });
    expect(estadoDeCuota(cuota({ vencimiento: '2026-12-15' }), hoy)).toEqual({ tono: 'alerta', texto: 'Vencida ayer' });
    expect(estadoDeCuota(cuota({ pagado: 3000, saldoPendiente: 2000 }), hoy)).toEqual({ tono: 'aviso', texto: 'Pago parcial' });
    expect(estadoDeCuota(cuota({}), hoy)).toEqual({ tono: 'neutro', texto: 'Vence el 20/12' });
    expect(estadoDeCuota(cuota({ estado: 'PAGADA', saldoPendiente: 0 }), hoy)).toEqual({ tono: 'ok', texto: 'Pagada' });
    expect(estadoDeCuota(cuota({ estado: 'ANULADA' }), hoy)).toEqual({ tono: 'inactivo', texto: 'Anulada' });
  });

  it('cada chip incluye las cuotas que le corresponden', () => {
    const vencida = cuota({ vencimiento: '2026-11-10' });
    const pagada = cuota({ estado: 'PAGADA', saldoPendiente: 0 });
    expect(coincideVista(vencida, 'SIN_PAGAR', hoy) && coincideVista(vencida, 'VENCIDAS', hoy)).toBe(true);
    expect(coincideVista(cuota({}), 'VENCIDAS', hoy)).toBe(false);
    expect(coincideVista(pagada, 'PAGADAS', hoy) && !coincideVista(pagada, 'SIN_PAGAR', hoy)).toBe(true);
    expect(coincideVista(cuota({ estado: 'ANULADA' }), 'PAGADAS', hoy)).toBe(false);
  });
});

describe('Cuotas: resumen del período', () => {
  it('separa cobrado, pendiente y vencido, sin contar las anuladas', () => {
    const resumen = resumenCobranza([
      cuota({ id: 1, socioId: 1, estado: 'PAGADA', saldoPendiente: 0 }),
      cuota({ id: 2, socioId: 2, pagado: 1000, saldoPendiente: 4000 }),
      cuota({ id: 3, socioId: 3, vencimiento: '2026-12-10' }),
      cuota({ id: 4, socioId: 3, vencimiento: '2026-11-10' }),
      cuota({ id: 5, socioId: 4, estado: 'ANULADA' }),
    ], hoy);
    expect(resumen).toMatchObject({
      emitidas: 4, total: 20000, cobrado: 6000, pendiente: 4000, vencido: 10000,
      pagadas: 1, pendientes: 1, vencidas: 2, sociosConVencidas: 1,
    });
    expect(resumen.barra).toEqual({ cobrado: 30, pendiente: 20, vencido: 50 });
  });

  it('sin cuotas, la barra queda vacía', () => {
    expect(resumenCobranza([], hoy).barra).toEqual({ cobrado: 0, pendiente: 0, vencido: 0 });
  });
});

describe('Cuotas: períodos y textos', () => {
  it('elige el mes en curso, o el último anterior con cuotas', () => {
    expect(periodoPorDefecto(['2026-11', '2026-12'], hoy)).toBe('2026-12');
    expect(periodoPorDefecto(['2026-07', '2026-09'], hoy)).toBe('2026-09');
    expect(periodoPorDefecto(['2027-02'], hoy)).toBe('2027-02');
    expect(periodoPorDefecto([], hoy)).toBe('TODOS');
  });

  it('nombra los meses, pasa al siguiente y no propone vencimientos pasados', () => {
    expect(textoPeriodo('2026-12')).toBe('Diciembre 2026');
    expect(periodoSiguiente('2026-12')).toBe('2027-01');
    expect(vencimientoSugerido('2027-01', hoy)).toBe('2027-01-10');
    expect(vencimientoSugerido('2026-12', hoy)).toBe('2026-12-23');
  });

  it('el aviso de generación cuenta bien en singular y plural', () => {
    expect(mensajeGeneracion(1, 0, 'Enero 2027')).toBe('Se generó 1 cuota de Enero 2027.');
    expect(mensajeGeneracion(3, 2, 'Enero 2027')).toBe('Se generaron 3 cuotas de Enero 2027. A 2 personas no se les generó porque están inactivas o ya la tenían.');
  });
});
