import { ActividadVista } from '../../core/models/gestion.models';

/** Duración supuesta de una clase: el sistema solo guarda el horario de inicio. */
export const DURACION_CLASE_MIN = 90;

export type EstadoGrupoHoy = 'pasado' | 'ahora' | 'despues';
export type AccionGrupoHoy = 'asistencia' | 'ver';

export interface GrupoHoy {
  id: number;
  hora: string;
  nombre: string;
  detalle: string;
  estado: EstadoGrupoHoy;
  accion: string;
  tipoAccion: AccionGrupoHoy;
}

export interface PendienteHoy {
  id: string;
  numero: number;
  titulo: string;
  detalle: string;
  accion: string;
  seccion: string;
}

export interface IndicadorHoy {
  label: string;
  value: string;
  change: string;
}

export interface MovimientoHoy {
  descripcion: string;
  momento: string;
}

export interface AtajoHoy {
  texto: string;
  seccion: string;
}

export type ResultadoBusquedaHoy = { tipo: 'seccion'; seccion: string } | { tipo: 'socio'; texto: string };

const NOMBRES_DIAS = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];

function sinTildes(texto: string): string {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
}

export function plural(cantidad: number, singular: string, pluralTexto: string): string {
  return cantidad === 1 ? singular : pluralTexto;
}

/** Hora de inicio (HH:MM) escrita en el campo de días, por ejemplo "Martes 10:00 hs". */
export function horaDeInicio(dias: string | null | undefined): string | null {
  const coincidencia = (dias ?? '').match(/(\d{1,2}):(\d{2})/);
  if (!coincidencia) return null;
  const horas = Number(coincidencia[1]);
  const minutos = Number(coincidencia[2]);
  if (horas > 23 || minutos > 59) return null;
  return `${String(horas).padStart(2, '0')}:${coincidencia[2]}`;
}

export function esDiaDeClase(dias: string | null | undefined, fecha: Date): boolean {
  const texto = sinTildes(dias ?? '');
  return texto.includes(NOMBRES_DIAS[fecha.getDay()]);
}

function minutosDesdeMedianoche(hora: string): number {
  const [horas, minutos] = hora.split(':').map(Number);
  return horas * 60 + minutos;
}

/** "Miércoles 16 de diciembre". */
export function fechaDeHoy(fecha: Date): string {
  const texto = new Intl.DateTimeFormat('es-AR', { weekday: 'long', day: 'numeric', month: 'long' }).format(fecha).replace(',', '');
  return texto.charAt(0).toUpperCase() + texto.slice(1);
}

/** Aviso de la clase destacada: "En curso", "Empieza en 25 min" o "Más tarde, a las 18:30". */
export function avisoDelGrupo(grupo: Pick<GrupoHoy, 'estado' | 'hora'>, ahora: Date): string {
  if (grupo.estado === 'ahora') return 'En curso';
  const faltan = minutosDesdeMedianoche(grupo.hora) - (ahora.getHours() * 60 + ahora.getMinutes());
  if (grupo.estado === 'despues' && faltan > 0 && faltan <= 60) return `Empieza en ${faltan} min`;
  return `Más tarde, a las ${grupo.hora}`;
}

export function estadoDelGrupo(hora: string, ahora: Date): EstadoGrupoHoy {
  const inicio = minutosDesdeMedianoche(hora);
  const actual = ahora.getHours() * 60 + ahora.getMinutes();
  if (actual < inicio) return 'despues';
  return actual < inicio + DURACION_CLASE_MIN ? 'ahora' : 'pasado';
}

/**
 * Grupos activos que tienen clase hoy, ordenados por horario. Los grupos sin día y hora
 * (por ejemplo las categorías deportivas) no figuran en el programa del día.
 */
export function programaDeHoy(
  actividades: ActividadVista[],
  ahora: Date,
  asistenciaDisponible: (actividad: ActividadVista) => boolean,
): GrupoHoy[] {
  return actividades
    .filter((actividad) => actividad.estado === 'ACTIVA' && esDiaDeClase(actividad.dias, ahora))
    .map((actividad) => ({ actividad, hora: horaDeInicio(actividad.dias) }))
    .filter((item): item is { actividad: ActividadVista; hora: string } => item.hora !== null)
    .sort((a, b) => a.hora.localeCompare(b.hora) || a.actividad.nombre.localeCompare(b.actividad.nombre))
    .map(({ actividad, hora }) => {
      const estado = estadoDelGrupo(hora, ahora);
      const conAsistencia = asistenciaDisponible(actividad);
      const partes = [
        actividad.profesor ? `Con ${actividad.profesor}` : '',
        `${actividad.inscriptos} ${plural(actividad.inscriptos, 'inscripto', 'inscriptos')}`,
      ].filter(Boolean);
      return {
        id: actividad.id,
        hora,
        nombre: actividad.nombre,
        detalle: partes.join(' · '),
        estado,
        accion: conAsistencia ? (estado === 'ahora' ? 'Tomar asistencia' : estado === 'pasado' ? 'Ver asistencia' : 'Ver grupo') : 'Ver grupo',
        tipoAccion: conAsistencia && estado !== 'despues' ? 'asistencia' : 'ver',
      } satisfies GrupoHoy;
    });
}

const PALABRAS_CLAVE: { seccion: string; claves: string[] }[] = [
  { seccion: 'deudores', claves: ['debe', 'deuda', 'moroso', 'deudor'] },
  { seccion: 'cuotas', claves: ['pago', 'cuota', 'cobr', 'cobranza', 'recaudacion'] },
  { seccion: 'asistencias', claves: ['asistencia', 'presente', 'lista'] },
  { seccion: 'nuevo-socio', claves: ['anotar', 'alta', 'nuevo', 'inscribir', 'asociar'] },
  { seccion: 'actividades', claves: ['grupo', 'actividad', 'taller', 'clase', 'categoria'] },
  { seccion: 'reportes', claves: ['reporte', 'informe', 'estadistica'] },
];

/**
 * Interpreta lo escrito en "¿Qué necesitás hacer?". Si reconoce una intención lleva a esa sección;
 * si no, lo trata como el nombre de una persona y abre la búsqueda de socios.
 */
export function resolverBusqueda(
  texto: string,
  seccionDisponible: (seccion: string) => boolean,
): ResultadoBusquedaHoy | null {
  const limpio = texto.trim();
  if (!limpio) return null;
  const normalizado = sinTildes(limpio);
  for (const { seccion, claves } of PALABRAS_CLAVE) {
    if (claves.some((clave) => normalizado.includes(clave)) && seccionDisponible(seccion)) {
      return { tipo: 'seccion', seccion };
    }
  }
  return { tipo: 'socio', texto: limpio };
}

const PALABRAS_QUE_NO_CUENTAN = new Set(['de', 'del', 'la', 'el', 'los', 'las', 'y', 'e']);

/** Iniciales del club para el escudo cuando no hay logo cargado: "Club Atlético Ensenada" → "CAE". */
export function inicialesDelClub(nombre: string | null | undefined): string {
  const iniciales = (nombre ?? '')
    .split(/\s+/)
    .filter((palabra) => palabra && !PALABRAS_QUE_NO_CUENTAN.has(palabra.toLowerCase()))
    .map((palabra) => palabra[0].toUpperCase());
  return iniciales.slice(0, 3).join('') || 'RC';
}
