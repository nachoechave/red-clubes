import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  LucideBuilding2, LucideClipboardCheck, LucideDumbbell, LucideUserPlus, LucideUsers, LucideWalletCards,
} from '@lucide/angular';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { ModuloClub } from '../../core/models/gestion.models';
import { GruposStore } from '../actividades/grupos.store';
import { CuotasStore } from '../cuotas/cuotas.store';
import { HoyComponent } from '../hoy/hoy';
import { AtajoHoy, GrupoHoy, PendienteHoy, plural, programaDeHoy, resolverBusqueda } from '../hoy/hoy.logic';
import { SociosStore } from '../socios/socios.store';

type Metrica = { section?: string; label: string; value: string; change: string; tone: string };
type Alerta = { titulo: string; detalle: string; tono: 'danger' | 'warning' | 'info' };

/** Barras del gráfico de asistencia, en % de la más alta (mínimo 8% para que se vean). */
export function normalizarBarras(datos: { valor: number }[]): number[] {
  const max = Math.max(1, ...datos.map((item) => item.valor));
  return datos.map((item) => Math.max(8, Math.round((item.valor / max) * 100)));
}

/**
 * Inicio. El superusuario ve el estado de la red; el resto ve "Hoy": la próxima clase, lo que hay
 * que resolver, los indicadores del club y la agenda del día. App carga los datos; esta pantalla los lee.
 */
@Component({
  selector: 'app-dashboard-page',
  imports: [HoyComponent, LucideBuilding2, LucideClipboardCheck, LucideDumbbell, LucideUserPlus, LucideUsers, LucideWalletCards],
  templateUrl: './dashboard-page.html',
  styles: ':host { display: block; }',
})
export class DashboardPage {
  private readonly router = inject(Router);
  private readonly sesion = inject(AuthSessionStore);
  private readonly club = inject(ClubContextStore);
  private readonly cuotasStore = inject(CuotasStore);
  private readonly grupos = inject(GruposStore);
  private readonly sociosStore = inject(SociosStore);

  protected readonly dashboard = this.club.dashboard;
  protected readonly dashboardError = this.club.dashboardError;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly logoClubActivo = this.club.logoClubActivo;
  protected readonly tiposGrupo = this.grupos.tiposGrupo;
  protected readonly deudaPorEstado = this.cuotasStore.deudaPorEstado;
  protected readonly porcentajeCobranza = this.cuotasStore.porcentajeCobranza;
  protected readonly formatearImporte = formatearImporte;
  protected readonly esSuperusuario = computed(() => this.sesion.usuario()?.rol === 'SUPERUSUARIO');

  /** Hora actual, para el programa del día. Se actualiza cada minuto. */
  protected readonly ahora = signal(new Date());

  private readonly socios = this.club.socios;
  private readonly actividades = this.club.actividades;
  protected readonly sociosActivosClub = computed(() => this.socios().filter((socio) => socio.estado === 'ACTIVO').length);
  protected readonly sociosInactivosClub = computed(() => this.socios().filter((socio) => socio.estado === 'INACTIVO').length);
  protected readonly sociosAlDia = computed(() => Math.max(0, this.socios().length - this.club.sociosMorosos()));
  protected readonly distribucionSociosActivos = computed(() => {
    const total = this.socios().length;
    return total > 0 ? Math.round((this.sociosActivosClub() / total) * 100) : 0;
  });
  private readonly inscriptosTotal = computed(() => this.actividades().reduce((total, actividad) => total + actividad.inscriptos, 0));
  protected readonly actividadesProximasDelClub = computed(() => this.dashboard()?.proximasActividades ?? []);
  protected readonly asistenciaBars = computed(() => normalizarBarras(this.dashboard()?.asistenciaMensual ?? []));
  protected readonly dashboardCargando = computed(() => this.dashboard() === null && !this.dashboardError());

  protected readonly metrics = computed<Metrica[]>(() => {
    const dashboard = this.dashboard();
    const activos = String(this.sociosActivosClub() || dashboard?.sociosActivos || 0);
    if (this.club.esBomberos()) {
      return [
        { label: 'Socios activos', value: activos, change: `${this.socios().length || dashboard?.sociosTotales || 0} socios totales`, tone: 'success' },
        { label: 'Deudores', value: String(this.cuotasStore.deudores().length), change: formatearImporte(this.cuotasStore.deudaTotalDeudores()), tone: 'warning' },
        { label: 'Cuotas vencidas', value: String(this.cuotasStore.cuotasVencidas()), change: 'Cuotas que requieren seguimiento', tone: 'warning' },
        { label: 'Recaudación', value: formatearImporte(dashboard?.totalCobrado ?? 0), change: 'Total cobrado en el período', tone: 'success' },
      ];
    }
    const clubes = this.club.clubes();
    const metricas: Metrica[] = [
      ...(this.esSuperusuario()
        ? [{ label: 'Clubes activos', value: String(clubes.filter((club) => club.estado === 'ACTIVO').length), change: `${clubes.length} instituciones en total`, tone: 'info' }]
        : []),
      { section: 'socios', label: `${this.participantesLabel()} activos`, value: activos, change: `${this.socios().length || dashboard?.sociosTotales || 0} en total`, tone: 'success' },
      { section: 'actividades', label: 'Grupos', value: String(this.actividades().filter((actividad) => actividad.estado === 'ACTIVA').length || dashboard?.actividadesActivas || 0), change: `${this.actividades().length} grupos registrados`, tone: 'violet' },
      { section: 'inscripciones', label: 'Inscripciones', value: String(this.inscriptosTotal()), change: 'Asignaciones a grupos', tone: 'info' },
      { section: 'asistencias', label: 'Asistencias', value: String(dashboard?.asistenciaMes ?? 0), change: 'Del período actual', tone: 'warning' },
      { section: 'cuotas', label: 'Recaudación', value: formatearImporte(dashboard?.totalCobrado ?? 0), change: 'Cobrado en el período', tone: 'success' },
    ];
    return metricas.filter((metrica) => !metrica.section || this.seccionDisponible(metrica.section));
  });

  protected readonly alertasGestion = computed<Alerta[]>(() => {
    const alertas: Alerta[] = [];
    const vencidas = this.club.cuotas().filter((cuota) => cuota.estado === 'VENCIDA');
    const completas = this.actividades().filter((actividad) => (actividad.cupo ?? 0) > 0 && actividad.inscriptos >= (actividad.cupo ?? 0));
    if (vencidas.length > 0) {
      alertas.push({ titulo: `${vencidas.length} cuotas vencidas`, detalle: `${formatearImporte(this.deudaPorEstado().vencida)} requieren seguimiento`, tono: 'danger' });
    }
    if (completas.length > 0) {
      alertas.push({ titulo: `${completas.length} actividades sin cupo`, detalle: 'Revisá la capacidad antes de nuevas inscripciones', tono: 'warning' });
    }
    if (this.socios().some((socio) => !socio.telefono || !socio.direccion)) {
      alertas.push({ titulo: 'Información incompleta', detalle: 'Hay socios con datos de contacto pendientes', tono: 'info' });
    }
    return alertas;
  });

  // "Hoy": lo que ven quienes no son superusuario.
  protected readonly atajosHoy = computed<AtajoHoy[]>(() => [
    { texto: 'Registrar un pago', seccion: 'cuotas' },
    { texto: 'Anotar un socio', seccion: 'nuevo-socio' },
    { texto: 'Tomar asistencia', seccion: 'asistencias' },
    { texto: 'Ver quién debe', seccion: this.club.esBomberos() ? 'deudores' : 'cuotas' },
  ].filter((atajo) => this.seccionDisponible(atajo.seccion)));

  protected readonly pendientesHoy = computed<PendienteHoy[]>(() => {
    const pendientes: PendienteHoy[] = [];
    const solicitudes = this.club.solicitudesPendientes();
    if (solicitudes > 0 && this.club.esAdministradorClubActual() && this.moduloActivo('PARTICIPANTES')) {
      pendientes.push({
        id: 'solicitudes', numero: solicitudes,
        titulo: `${solicitudes} ${plural(solicitudes, 'persona quiere hacerse socia', 'personas quieren hacerse socias')}`,
        detalle: 'Llegaron por el formulario de la web y esperan tu revisión', accion: 'Revisar', seccion: 'solicitudes',
      });
    }
    if (this.moduloActivo('CUOTAS') && this.club.cuotasCargadas()) {
      const morosos = this.club.sociosMorosos();
      if (morosos > 0) {
        pendientes.push({
          id: 'morosos', numero: morosos, titulo: `${morosos} ${plural(morosos, 'socio debe', 'socios deben')} cuotas`,
          detalle: 'Revisá quién debe y cuánto', accion: 'Ver quién debe', seccion: this.club.esBomberos() ? 'deudores' : 'cuotas',
        });
      }
      const vencidas = this.club.cuotas().filter((cuota) => cuota.estado === 'VENCIDA').length;
      if (vencidas > 0) {
        pendientes.push({
          id: 'vencidas', numero: vencidas, titulo: `${vencidas} ${plural(vencidas, 'cuota vencida', 'cuotas vencidas')}`,
          detalle: `${formatearImporte(this.deudaPorEstado().vencida)} para cobrar`, accion: 'Ver cuotas', seccion: 'cuotas',
        });
      }
    }
    return pendientes;
  });

  protected readonly programaHoy = computed<GrupoHoy[]>(() =>
    programaDeHoy(this.actividades(), this.ahora(), (actividad) => this.grupos.asistenciaDisponible(actividad)));

  constructor() {
    const reloj = setInterval(() => this.ahora.set(new Date()), 60_000);
    inject(DestroyRef).onDestroy(() => clearInterval(reloj));
  }

  protected moduloActivo(modulo: ModuloClub): boolean {
    return this.club.moduloActivo(modulo);
  }

  protected seccionDisponible(seccion: string): boolean {
    return this.club.seccionDisponible(seccion);
  }

  /** App redirige si la sección no está disponible. */
  protected ir(seccion: string): void {
    void this.router.navigateByUrl(seccion === 'nuevo-socio' ? '/socios/nuevo' : `/${seccion}`);
  }

  protected reintentar(): void {
    this.club.recargar({ tipo: 'dashboard' });
  }

  /** La búsqueda de Hoy abre una sección o busca en Socios. */
  protected buscar(texto: string): void {
    const resultado = resolverBusqueda(texto, (seccion) => this.seccionDisponible(seccion));
    if (!resultado) return;
    if (resultado.tipo === 'seccion') {
      this.ir(resultado.seccion);
      return;
    }
    if (this.seccionDisponible('socios')) {
      this.sociosStore.busqueda.set(resultado.texto);
      this.ir('socios');
    }
  }

  protected abrirGrupo(grupo: GrupoHoy): void {
    const actividad = this.actividades().find((item) => item.id === grupo.id);
    if (!actividad) return;
    if (grupo.tipoAccion === 'asistencia') {
      if (this.grupos.tomarAsistencia(actividad)) this.ir('asistencias');
      return;
    }
    void this.router.navigateByUrl(`/actividades/${actividad.id}`);
  }
}
