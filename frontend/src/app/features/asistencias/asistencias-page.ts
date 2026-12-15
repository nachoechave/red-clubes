import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription } from 'rxjs';
import { LucideCirclePercent, LucideUserRoundCheck, LucideUserX, LucideUsers } from '@lucide/angular';
import { ClubContextStore } from '../../core/club/club-context.store';
import { AsistenciaVista, EstadoAsistencia } from '../../core/models/gestion.models';
import { GruposStore } from '../actividades/grupos.store';
import { esFechaDeClase, fechaActualIso } from '../actividades/horario';
import { AsistenciaService } from './asistencia.service';

@Component({
  selector: 'app-asistencias-page',
  imports: [FormsModule, LucideCirclePercent, LucideUserRoundCheck, LucideUserX, LucideUsers],
  templateUrl: './asistencias-page.html',
  styles: ':host { display: block; }',
})
export class AsistenciasPage {
  private readonly asistenciaService = inject(AsistenciaService);
  private readonly club = inject(ClubContextStore);
  private readonly grupos = inject(GruposStore);
  private carga?: Subscription;

  protected readonly actividades = this.club.actividades;
  protected readonly participantesLabel = this.club.participantesLabel;
  /** Grupo y fecha elegidos: también los fijan Hoy y Actividades con "Tomar asistencia". */
  protected readonly actividadId = this.grupos.actividadAsistenciaId;
  protected readonly fecha = this.grupos.fechaAsistencia;
  protected readonly hoy = fechaActualIso();
  protected readonly puedeOperarClubActual = computed(() => this.club.puedeOperarClubActual());

  protected readonly asistencia = signal<AsistenciaVista[]>([]);
  protected readonly busqueda = signal('');
  protected readonly estadoFiltro = signal('TODOS');
  protected readonly error = signal('');
  /** El error propio de la pantalla o, si no hay, el de la última carga de datos del club. */
  protected readonly mensajeError = computed(() => this.error() || this.club.errorCarga());
  protected readonly mensaje = signal('');

  protected readonly actividad = computed(() => this.actividades().find((actividad) => actividad.id === this.actividadId()) ?? null);
  protected readonly actividadesDelDia = computed(() => this.actividades()
    .filter((actividad) => this.grupos.asistenciaDisponible(actividad) && esFechaDeClase(actividad.dias, this.fecha())));
  private readonly esDiaDeClase = computed(() => {
    const actividad = this.actividad();
    return actividad !== null && this.grupos.asistenciaDisponible(actividad) && esFechaDeClase(actividad.dias, this.fecha());
  });
  /** Quien opera el club puede cargar cualquier día de clase; un profesor, solo el de hoy. */
  protected readonly puedeEditar = computed(() =>
    this.esDiaDeClase() && (this.club.puedeOperarClubActual() || this.fecha() === this.hoy));
  protected readonly aviso = computed(() => {
    if (!this.actividad()) return 'Seleccioná una actividad para tomar asistencia.';
    if (!this.esDiaDeClase()) return 'La fecha elegida no corresponde a los días de clase de esta actividad.';
    if (!this.club.puedeOperarClubActual() && this.fecha() !== this.hoy) return 'Los profesores solo pueden guardar asistencia el día de la clase.';
    return '';
  });

  protected readonly filtrada = computed(() => {
    const busqueda = this.busqueda().trim().toLowerCase();
    const estado = this.estadoFiltro();
    return this.asistencia().filter((item) => (estado === 'TODOS' || item.estado === estado)
      && (!busqueda || `${item.socioNombre} ${item.socioDni} ${item.socioTelefono}`.toLowerCase().includes(busqueda)));
  });
  protected readonly presentes = computed(() => this.contar('PRESENTE'));
  protected readonly ausentes = computed(() => this.contar('AUSENTE'));
  protected readonly justificadas = computed(() => this.contar('JUSTIFICADO'));
  protected readonly porcentaje = computed(() => {
    const total = this.asistencia().length;
    return total === 0 ? 0 : Math.round((this.presentes() / total) * 100);
  });

  constructor() {
    // Se vuelve a pedir la lista al cambiar de club, de grupo o de fecha. Lo marcado sin guardar se descarta.
    effect(() => {
      const clubId = this.club.clubActivoId();
      const actividadId = this.actividadId();
      const fecha = this.fecha();
      const diaDeClase = this.esDiaDeClase();
      untracked(() => this.cargar(clubId, actividadId, fecha, diaDeClase));
    });
    inject(DestroyRef).onDestroy(() => this.carga?.unsubscribe());
  }

  protected cambiarActividad(actividadId: number | null): void {
    this.actividadId.set(actividadId === null ? null : Number(actividadId));
  }

  protected cambiarEstado(item: AsistenciaVista, estado: EstadoAsistencia): void {
    if (!this.puedeEditar()) return;
    this.asistencia.update((lista) => lista.map((actual) => actual.socioId === item.socioId
      ? { ...actual, estado, presente: estado === 'PRESENTE' }
      : actual));
  }

  protected marcarTodosPresentes(): void {
    if (!this.puedeEditar()) return;
    this.asistencia.update((lista) => lista.map((item) => ({ ...item, estado: 'PRESENTE', presente: true })));
  }

  protected guardar(): void {
    const clubId = this.club.clubActivoId();
    const actividadId = this.actividadId();
    if (!clubId || !actividadId || !this.puedeEditar()) return;
    this.error.set('');
    this.mensaje.set('');
    const payload = this.asistencia().map((item) => ({ socioId: item.socioId, estado: item.estado }));
    this.asistenciaService.guardar(clubId, actividadId, this.fecha(), payload).subscribe({
      next: (asistencia) => {
        this.asistencia.set(asistencia);
        this.mensaje.set('Asistencia guardada.');
        this.club.recargar({ tipo: 'dashboard' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo guardar la asistencia.'),
    });
  }

  private contar(estado: EstadoAsistencia): number {
    return this.asistencia().filter((item) => item.estado === estado).length;
  }

  private cargar(clubId: number | null, actividadId: number | null, fecha: string, diaDeClase: boolean): void {
    this.carga?.unsubscribe();
    this.asistencia.set([]);
    this.error.set('');
    this.mensaje.set('');
    if (!clubId || !actividadId || !diaDeClase) return;
    this.carga = this.asistenciaService.listar(clubId, actividadId, fecha).subscribe({
      next: (asistencia) => this.asistencia.set(asistencia),
      error: () => this.error.set('No se pudo cargar la asistencia.'),
    });
  }
}
