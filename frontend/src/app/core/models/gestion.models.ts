import { RolClub } from '../auth/auth.models';

export type EstadoSocio = 'ACTIVO' | 'INACTIVO';
export type EstadoCuota = 'PENDIENTE' | 'PAGADA' | 'VENCIDA' | 'ANULADA';
export type EstadoClub = 'ACTIVO' | 'INACTIVO';
export type TipoInstitucion = 'CLUB' | 'CENTRO_JUBILADOS' | 'BOMBEROS';
export type EstadoActividad = 'ACTIVA' | 'INACTIVA';
export type EstadoAsistencia = 'PRESENTE' | 'AUSENTE' | 'JUSTIFICADO';
export type MedioPago = 'EFECTIVO' | 'TRANSFERENCIA' | 'TARJETA' | 'OTRO';
export type TipoGrupo = 'ACTIVIDAD' | 'TALLER' | 'CATEGORIA_DEPORTIVA';
export type ModuloClub = 'PARTICIPANTES' | 'CATEGORIAS' | 'ACTIVIDADES' | 'TALLERES' | 'PROFESORES' | 'ASISTENCIAS' | 'CUOTAS';
export type NombreParticipantes = 'SOCIOS' | 'JUGADORES' | 'ALUMNOS' | 'PARTICIPANTES';

export interface ClubVista {
  modulos?: ModuloClub[];
  nombreParticipantes?: NombreParticipantes;
  id: number;
  nombre: string;
  direccion: string;
  logoUrl?: string | null;
  estado: EstadoClub;
  tipoInstitucion: TipoInstitucion;
}

export interface AsignacionUsuarioForm {
  clubId: number | null;
  rolClub: RolClub;
  actividadIds: number[];
}

export interface ImportacionSociosErrorVista {
  fila: number;
  dni: string;
  mensaje: string;
}

export interface ImportacionSociosVista {
  valida: boolean;
  totalFilas: number;
  importados: number;
  sociosImportados: { fila: number; dni: string; socioId: number; numeroSocio: number }[];
  errores: ImportacionSociosErrorVista[];
}

export interface SocioVista {
  tipoPersona?: 'PERSONA' | 'EMPRESA';
  razonSocial?: string | null;
  id: number;
  clubId: number;
  nombre: string;
  apellido: string;
  dni: string | null;
  email: string;
  fechaNacimiento?: string | null;
  fechaAlta?: string | null;
  numeroSocio?: number | null;
  telefono: string;
  direccion: string;
  emergenciaNombre: string;
  emergenciaTelefono: string;
  emergenciaRelacion: string;
  estado: EstadoSocio;
}

export interface ActividadVista {
  tipo?: TipoGrupo;
  disciplina?: string | null;
  anioCategoria?: string | null;
  asistenciaHabilitada?: boolean;
  id: number;
  clubId: number;
  clubNombre: string;
  nombre: string;
  profesor: string;
  profesorUsuarioId?: number | null;
  dias: string;
  categoria: string;
  icono: string;
  cupo: number | null;
  inscriptos: number;
  estado: EstadoActividad;
}

export interface CuotaVista {
  id: number;
  clubId: number;
  socioId: number;
  socioNombre: string;
  socioDni: string;
  mes: string;
  periodo?: string;
  importe: number;
  pagado: number;
  saldoPendiente: number;
  estado: EstadoCuota;
  vencimiento: string;
}

export interface PagoVista {
  id: number;
  cuotaId: number;
  importe: number;
  fechaPago?: string | null;
  medioPago: MedioPago | 'MIGRACION' | 'NET_PAGOS';
  usuarioResponsableId?: number | null;
  observaciones?: string | null;
  estado: 'ACTIVO' | 'ANULADO';
  fechaAnulacion?: string | null;
}

export interface CuotaResumenSocio {
  socioId: number;
  socioNombre: string;
  socioDni: string;
  estado: 'AL_DIA' | 'NO_AL_DIA';
  pendientes: number;
  ultimoMes: string;
}

export interface ImportacionDeudaHistoricaErrorVista {
  fila: number;
  dni: string;
  mensaje: string;
}

export interface ImportacionDeudaHistoricaVista {
  valida: boolean;
  totalFilas: number;
  importadas: number;
  cuotasImportadas: { fila: number; dni: string; periodo: string; cuotaId: number }[];
  errores: ImportacionDeudaHistoricaErrorVista[];
}

export interface EstadoCuentaSocioVista {
  socioId: number;
  numeroSocio?: number | null;
  socioNombre: string;
  socioDni: string;
  estadoSocio: EstadoSocio;
  cuotasPendientes: number;
  cuotasVencidas: number;
  cuotasAdeudadas: number;
  deudaTotal: number;
  ultimoPeriodo?: string | null;
  alDia: boolean;
}

export interface AsistenciaVista {
  id: number | null;
  actividadId: number;
  socioId: number;
  socioNombre: string;
  socioDni: string;
  socioTelefono: string;
  fecha: string;
  presente: boolean;
  estado: EstadoAsistencia;
  usuarioResponsableId?: number | null;
}

export interface DashboardData {
  sociosActivos: number;
  sociosTotales: number;
  cuotasAlDia: number;
  morosos: number;
  actividadesActivas: number;
  asistenciaMes: number;
  totalCobrado: number;
  movimientos: { descripcion: string; momento: string; tono: string }[];
  proximasActividades: ActividadVista[];
  cuotasPendientes: CuotaVista[];
  sociosRecientes: { id: number; nombre: string; telefono: string; estado: string }[];
  pagosPorMes: { mes: string; valor: number }[];
  asistenciaMensual: { mes: string; valor: number }[];
}

export interface ReportesData {
  sociosPorClub: { club: string; socios: number; actividades: number }[];
  pagosPorMes: { mes: string; valor: number }[];
  asistenciaMensual: { mes: string; valor: number }[];
  deudaPendiente: number;
  deudaVencida: number;
  cuotasConDeuda: number;
  sociosConDeuda: number;
}
