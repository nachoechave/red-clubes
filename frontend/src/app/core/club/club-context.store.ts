import { Injectable, computed, signal } from '@angular/core';
import { ClubAsignado } from '../auth/auth.models';
import { ActividadVista, ClubVista, ModuloClub, SocioVista } from '../models/gestion.models';
import { etiquetaParticipantes, moduloHabilitado } from '../models/club-config';

/**
 * Estado del club activo que comparten el shell (App) y las pantallas que se cargan por ruta.
 * App sigue siendo quien carga estos datos; las pantallas los leen desde acá.
 */
@Injectable({ providedIn: 'root' })
export class ClubContextStore {
  readonly clubesDisponibles = signal<ClubAsignado[]>([]);
  readonly clubActivoId = signal<number | null>(null);
  readonly clubes = signal<ClubVista[]>([]);
  readonly socios = signal<SocioVista[]>([]);
  readonly actividades = signal<ActividadVista[]>([]);

  readonly clubActual = computed(() => this.clubes().find((club) => club.id === this.clubActivoId()));
  readonly participantesLabel = computed(() => etiquetaParticipantes(this.clubActual()));
  readonly nombreClubActivo = computed(() => {
    const clubActivoId = this.clubActivoId();
    return this.clubesDisponibles().find((club) => club.clubId === clubActivoId)?.clubNombre ?? 'Sin club';
  });

  moduloActivo(modulo: ModuloClub): boolean {
    return moduloHabilitado(this.clubActual(), modulo);
  }

  limpiar(): void {
    this.clubesDisponibles.set([]);
    this.clubActivoId.set(null);
    this.clubes.set([]);
    this.socios.set([]);
    this.actividades.set([]);
  }
}
