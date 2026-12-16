import { Injectable, computed, inject, signal } from '@angular/core';
import { ClubContextStore } from '../../core/club/club-context.store';
import { TIPOS_GRUPO } from '../../core/models/club-config';
import { ActividadVista } from '../../core/models/gestion.models';
import { esFechaDeClase, extraerDiaHorario, fechaActualIso, proximaFechaParaDia } from './horario';

/**
 * Grupos del club (actividades, talleres, categorías) y el grupo y la fecha elegidos para tomar
 * asistencia. Hoy y Actividades eligen un grupo con "Tomar asistencia" y abren Asistencias.
 */
@Injectable({ providedIn: 'root' })
export class GruposStore {
  private readonly club = inject(ClubContextStore);

  /** Tipos de grupo habilitados por los módulos del club. */
  readonly tiposGrupo = computed(() => TIPOS_GRUPO.filter((tipo) => this.club.moduloActivo(tipo.modulo)));
  /** "Actividades", "Talleres" o "Categorías" si el club usa un solo tipo; si no, "Grupos". */
  readonly titulo = computed(() => {
    const tipos = this.tiposGrupo();
    return tipos.length === 1
      ? { ACTIVIDAD: 'Actividades', TALLER: 'Talleres', CATEGORIA_DEPORTIVA: 'Categorías' }[tipos[0].tipo]
      : 'Grupos';
  });

  readonly actividadAsistenciaId = signal<number | null>(null);
  readonly fechaAsistencia = signal(fechaActualIso());

  asistenciaDisponible(grupo: ActividadVista): boolean {
    return this.club.moduloActivo('ASISTENCIAS') && grupo.asistenciaHabilitada !== false;
  }

  /**
   * Elige el grupo para tomar asistencia. Quien opera el club puede cargar otro día: si la fecha
   * elegida no es día de clase, pasa a la próxima clase de ese grupo.
   */
  tomarAsistencia(grupo: ActividadVista): boolean {
    if (!this.asistenciaDisponible(grupo)) return false;
    if (this.club.puedeOperarClubActual() && !esFechaDeClase(grupo.dias, this.fechaAsistencia())) {
      this.fechaAsistencia.set(proximaFechaParaDia(extraerDiaHorario(grupo.dias).dia));
    }
    this.actividadAsistenciaId.set(grupo.id);
    return true;
  }
}
