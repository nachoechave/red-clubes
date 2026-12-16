import { Injectable, computed, inject, signal } from '@angular/core';
import { Subject } from 'rxjs';
import { AuthSessionStore } from '../auth/auth-session.store';
import { ClubAsignado } from '../auth/auth.models';
import { ActividadVista, ClubVista, CuotaVista, DashboardData, EstadoCuentaSocioVista, ModuloClub, SocioVista } from '../models/gestion.models';
import { etiquetaParticipantes, moduloHabilitado, seccionHabilitada } from '../models/club-config';
import type { HistorialCuotaImportada } from '../../features/socios/socio.service';

/** Pedidos de las pantallas al shell para que vuelva a cargar datos del club. */
export type RecargaClub =
  | { tipo: 'todo'; socioSeleccionadoId?: number }
  | { tipo: 'grupos' }
  /** Participantes, cuotas y dashboard (por ejemplo, después de aprobar una solicitud de alta). */
  | { tipo: 'socios' }
  /** Cuotas, estado de cuenta, historial importado y totales del dashboard. */
  | { tipo: 'cuotas' }
  /** Solo los indicadores del dashboard (por ejemplo, después de guardar asistencia). */
  | { tipo: 'dashboard' }
  /**
   * Pasa a trabajar con otro club y carga sus datos. `clubesCambiados` avisa que la lista de
   * clubes cambió (alta o edición) y hay que rehacer el selector de clubes.
   */
  | { tipo: 'activarClub'; clubId: number; clubesCambiados?: boolean };

/**
 * Estado del club activo que comparten el shell (App) y las pantallas que se cargan por ruta.
 * App es quien carga estos datos; las pantallas los leen desde acá y, cuando cambian algo,
 * piden una recarga con `recargar()`.
 */
@Injectable({ providedIn: 'root' })
export class ClubContextStore {
  private readonly sesion = inject(AuthSessionStore);
  private readonly recargas = new Subject<RecargaClub>();
  /** App escucha esto y vuelve a pedir los datos al backend. */
  readonly recargas$ = this.recargas.asObservable();

  readonly clubesDisponibles = signal<ClubAsignado[]>([]);
  readonly clubActivoId = signal<number | null>(null);
  readonly clubes = signal<ClubVista[]>([]);
  readonly socios = signal<SocioVista[]>([]);
  readonly actividades = signal<ActividadVista[]>([]);
  /** Grupos en los que está inscripto cada participante, por id de participante. */
  readonly socioActividades = signal<Record<number, ActividadVista[]>>({});
  readonly cuotas = signal<CuotaVista[]>([]);
  readonly cuotasCargadas = signal(false);
  /** Deuda de cada participante según sus cuotas, calculada por el backend. */
  readonly estadoCuentaSocios = signal<EstadoCuentaSocioVista[]>([]);
  /** Meses declarados en las importaciones CSV históricas (no son cobros contables). */
  readonly historialIntegral = signal<HistorialCuotaImportada[]>([]);
  readonly dashboard = signal<DashboardData | null>(null);
  readonly dashboardError = signal('');
  /** Pedidos de alta que llegaron por la web y esperan revisión (solo para administradores). */
  readonly solicitudesPendientes = signal(0);
  /**
   * Error al cargar los datos del club (socios, grupos, historial...). Lo fija App; lo muestran
   * Socios, el alta de socio, Actividades y Asistencias, como antes de separarlas.
   */
  readonly errorCarga = signal('');

  readonly clubActual = computed(() => this.clubes().find((club) => club.id === this.clubActivoId()));
  readonly participantesLabel = computed(() => etiquetaParticipantes(this.clubActual()));
  /** Título de la sección Clubes: el superusuario ve "Clubes"; el resto, sus instituciones. */
  readonly institucionesLabel = computed(() => this.sesion.usuario()?.rol === 'SUPERUSUARIO'
    ? 'Clubes'
    : this.clubes().length > 1 ? 'Mis instituciones' : 'Mi institución');
  readonly nombreClubActivo = computed(() => {
    const clubActivoId = this.clubActivoId();
    return this.clubesDisponibles().find((club) => club.clubId === clubActivoId)?.clubNombre ?? 'Sin club';
  });
  readonly logoClubActivo = computed(() => {
    const clubActivoId = this.clubActivoId();
    return this.clubesDisponibles().find((club) => club.clubId === clubActivoId)?.logoUrl ?? null;
  });
  readonly esBomberos = computed(() => this.clubActual()?.tipoInstitucion === 'BOMBEROS');
  /** Participantes con alguna cuota sin pagar. Mientras no llegan las cuotas usa el dato del dashboard. */
  readonly sociosMorosos = computed(() => {
    if (!this.cuotasCargadas()) {
      return this.dashboard()?.morosos ?? 0;
    }
    const conDeuda = new Set(this.cuotas().filter((cuota) => cuota.estado !== 'PAGADA').map((cuota) => cuota.socioId));
    return this.socios().filter((socio) => conDeuda.has(socio.id)).length;
  });

  moduloActivo(modulo: ModuloClub): boolean {
    return moduloHabilitado(this.clubActual(), modulo);
  }

  /** Si la sección existe para el usuario y los módulos del club activo. */
  seccionDisponible(seccion: string): boolean {
    if (this.sesion.usuario()?.rol === 'CONSULTOR_GLOBAL') return seccion === 'consulta-global' || seccion === 'configuracion';
    if (seccion === 'consulta-global') return false;
    return seccionHabilitada(this.clubActual(), seccion);
  }

  /** Superusuario o administrador del club activo. */
  esAdministradorClubActual(): boolean {
    const usuario = this.sesion.usuario();
    const clubId = this.clubActivoId();
    return usuario?.rol === 'SUPERUSUARIO' || usuario?.clubes.some((club) => club.clubId === clubId && club.rol === 'ADMINISTRADOR') === true;
  }

  /** Superusuario, o administrador u operador del club activo. */
  puedeOperarClubActual(): boolean {
    const usuario = this.sesion.usuario();
    const clubId = this.clubActivoId();
    return usuario?.rol === 'SUPERUSUARIO' || usuario?.clubes.some((club) =>
      club.clubId === clubId && (club.rol === 'ADMINISTRADOR' || club.rol === 'OPERADOR')) === true;
  }

  recargar(recarga: RecargaClub): void {
    this.recargas.next(recarga);
  }

  limpiar(): void {
    this.clubesDisponibles.set([]);
    this.clubActivoId.set(null);
    this.clubes.set([]);
    this.socios.set([]);
    this.actividades.set([]);
    this.socioActividades.set({});
    this.cuotas.set([]);
    this.cuotasCargadas.set(false);
    this.estadoCuentaSocios.set([]);
    this.historialIntegral.set([]);
    this.dashboard.set(null);
    this.dashboardError.set('');
    this.solicitudesPendientes.set(0);
    this.errorCarga.set('');
  }
}
