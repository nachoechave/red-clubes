import { ActividadVista } from '../../core/models/gestion.models';
import {
  avisoDelGrupo,
  estadoDelGrupo,
  fechaDeHoy,
  horaDeInicio,
  inicialesDelClub,
  plural,
  programaDeHoy,
  resolverBusqueda,
} from './hoy.logic';

function grupo(parcial: Partial<ActividadVista>): ActividadVista {
  return {
    id: 1, clubId: 7, clubNombre: 'Club', nombre: 'Natación', profesor: 'Diego Medina', dias: 'Jueves 19:00 hs',
    categoria: '', icono: '', cupo: 20, inscriptos: 18, estado: 'ACTIVA', ...parcial,
  };
}

// 2026-12-10 es jueves
const jueves = (hora: number, minuto = 0) => new Date(2026, 11, 10, hora, minuto);

describe('pantalla Hoy · lógica', () => {
  it('lee la hora de inicio del campo de días', () => {
    expect(horaDeInicio('Martes 10:00 hs')).toBe('10:00');
    expect(horaDeInicio('Jueves 9:30 hs')).toBe('09:30');
    expect(horaDeInicio('Lunes y miércoles')).toBeNull();
    expect(horaDeInicio('Lunes 25:99')).toBeNull();
    expect(horaDeInicio(null)).toBeNull();
  });

  it('marca cada grupo como después, ahora o terminó según la hora', () => {
    expect(estadoDelGrupo('19:00', jueves(18, 59))).toBe('despues');
    expect(estadoDelGrupo('19:00', jueves(19, 0))).toBe('ahora');
    expect(estadoDelGrupo('19:00', jueves(20, 29))).toBe('ahora');
    expect(estadoDelGrupo('19:00', jueves(20, 30))).toBe('pasado');
  });

  it('arma el programa solo con grupos activos de hoy, ordenados por hora', () => {
    const programa = programaDeHoy(
      [
        grupo({ id: 1, nombre: 'Básquet', dias: 'Jueves 20:30 hs' }),
        grupo({ id: 2, nombre: 'Fútbol', dias: 'Jueves 17:00 hs' }),
        grupo({ id: 3, nombre: 'Vóley', dias: 'Martes 18:00 hs' }),
        grupo({ id: 4, nombre: 'Categoría 2012', dias: '' }),
        grupo({ id: 5, nombre: 'Taller inactivo', dias: 'Jueves 18:00 hs', estado: 'INACTIVA' as ActividadVista['estado'] }),
      ],
      jueves(19, 15),
      () => true,
    );
    expect(programa.map((item) => [item.id, item.hora, item.estado])).toEqual([
      [2, '17:00', 'pasado'],
      [1, '20:30', 'despues'],
    ]);
  });

  it('ofrece tomar asistencia solo al grupo que está en curso y con asistencia habilitada', () => {
    const [ahora] = programaDeHoy([grupo({})], jueves(19, 10), () => true);
    expect(ahora.accion).toBe('Tomar asistencia');
    expect(ahora.tipoAccion).toBe('asistencia');
    const [sinAsistencia] = programaDeHoy([grupo({})], jueves(19, 10), () => false);
    expect(sinAsistencia.accion).toBe('Ver grupo');
    expect(sinAsistencia.tipoAccion).toBe('ver');
    const [despues] = programaDeHoy([grupo({})], jueves(10, 0), () => true);
    expect(despues.tipoAccion).toBe('ver');
  });

  it('escribe el detalle en singular o plural', () => {
    const [uno] = programaDeHoy([grupo({ inscriptos: 1, profesor: '' })], jueves(10), () => true);
    expect(uno.detalle).toBe('1 inscripto');
    expect(plural(2, 'socio', 'socios')).toBe('socios');
  });

  it('interpreta lo escrito en la búsqueda', () => {
    const todas = () => true;
    expect(resolverBusqueda('  ', todas)).toBeNull();
    expect(resolverBusqueda('cobrar la cuota', todas)).toEqual({ tipo: 'seccion', seccion: 'cuotas' });
    expect(resolverBusqueda('quién debe', todas)).toEqual({ tipo: 'seccion', seccion: 'deudores' });
    expect(resolverBusqueda('Tomar asistencia', todas)).toEqual({ tipo: 'seccion', seccion: 'asistencias' });
    expect(resolverBusqueda('Martina Gómez', todas)).toEqual({ tipo: 'socio', texto: 'Martina Gómez' });
    expect(resolverBusqueda('cobrar cuota', (seccion) => seccion !== 'cuotas')).toEqual({ tipo: 'socio', texto: 'cobrar cuota' });
  });

  it('arma las iniciales del escudo', () => {
    expect(inicialesDelClub('Club Atlético Ensenada')).toBe('CAE');
    expect(inicialesDelClub('Club de Pesca del Sur')).toBe('CPS');
    expect(inicialesDelClub('')).toBe('RC');
  });

  it('escribe la fecha del encabezado en castellano, con mayúscula inicial', () => {
    expect(fechaDeHoy(jueves(9))).toBe('Jueves 10 de diciembre');
  });

  it('avisa si la clase destacada está en curso, empieza pronto o es más tarde', () => {
    expect(avisoDelGrupo({ estado: 'ahora', hora: '18:00' }, jueves(18, 20))).toBe('En curso');
    expect(avisoDelGrupo({ estado: 'despues', hora: '18:30' }, jueves(18, 5))).toBe('Empieza en 25 min');
    expect(avisoDelGrupo({ estado: 'despues', hora: '18:30' }, jueves(16))).toBe('Más tarde, a las 18:30');
  });
});
