import { CuotaVista } from '../../core/models/gestion.models';
import { cuentaDelSocio, detalleDeuda, dniConPuntos, singular, totalPaginas } from './socios.logic';

const cuota = (datos: Partial<CuotaVista>): CuotaVista => ({
  id: 1, clubId: 1, socioId: 1, socioNombre: 'Ana Ruiz', socioDni: '1', mes: '2026-11', periodo: '2026-11',
  importe: 5000, pagado: 0, saldoPendiente: 5000, estado: 'PENDIENTE', vencimiento: '2026-11-10', ...datos,
});
const hoy = new Date(2026, 11, 16, 12);

describe('Socios: estado de cuenta', () => {
  it('sin cuotas cargadas no inventa un estado', () => {
    expect(cuentaDelSocio(1, [], false, hoy)).toMatchObject({ tono: 'cargando', etiqueta: 'Cargando' });
  });

  it('sin deuda queda al día; las pagadas, anuladas y de otros no cuentan', () => {
    const cuotas = [
      cuota({ estado: 'PAGADA', saldoPendiente: 0 }),
      cuota({ estado: 'ANULADA' }),
      cuota({ socioId: 2 }),
    ];
    expect(cuentaDelSocio(1, cuotas, true, hoy)).toMatchObject({ tono: 'ok', etiqueta: 'Al día', saldo: 0 });
  });

  it('cuenta las vencidas, suma el saldo y nombra los meses', () => {
    const cuenta = cuentaDelSocio(1, [
      cuota({ id: 2, periodo: '2026-12', vencimiento: '2026-12-10' }),
      cuota({ id: 1, periodo: '2026-11', vencimiento: '2026-11-10', estado: 'VENCIDA' }),
    ], true, hoy);
    expect(cuenta).toMatchObject({ tono: 'alerta', etiqueta: 'Debe 2 cuotas', saldo: 10000 });
    expect(detalleDeuda(cuenta)).toBe('Debe noviembre y diciembre');
  });

  it('una cuota que todavía no venció es un aviso con su fecha', () => {
    const cuenta = cuentaDelSocio(1, [cuota({ periodo: '2026-12', vencimiento: '2026-12-20' })], true, hoy);
    expect(cuenta).toMatchObject({ tono: 'aviso', etiqueta: 'Vence el 20/12', saldo: 5000 });
    expect(detalleDeuda(cuenta)).toBe('Cuota por vencer · vence el 20/12');
  });

  it('con muchas cuotas o de años distintos, el detalle no se alarga', () => {
    const viejas = [1, 2, 3, 4].map((mes) => cuota({ id: mes, periodo: `2026-0${mes}`, vencimiento: `2026-0${mes}-10` }));
    expect(detalleDeuda(cuentaDelSocio(1, viejas, true, hoy))).toBe('Debe 4 cuotas');
    const dosAnios = [cuota({ periodo: '2025-12', vencimiento: '2025-12-10' }), cuota({ id: 2, periodo: '2026-01', vencimiento: '2026-01-10' })];
    expect(detalleDeuda(cuentaDelSocio(1, dosAnios, true, hoy))).toBe('Debe diciembre de 2025 y enero de 2026');
  });
});

describe('Socios: textos', () => {
  it('escribe el DNI con puntos y deja igual lo que no es un DNI', () => {
    expect(dniConPuntos('12345678')).toBe('12.345.678');
    expect(dniConPuntos('1234567')).toBe('1.234.567');
    expect(dniConPuntos('AB-12')).toBe('AB-12');
    expect(dniConPuntos(null)).toBe('');
  });

  it('pasa la etiqueta del club a singular y cuenta páginas', () => {
    expect(singular('Socios')).toBe('socio');
    expect(singular('Alumnos')).toBe('alumno');
    expect(totalPaginas(0)).toBe(1);
    expect(totalPaginas(26)).toBe(2);
  });
});
