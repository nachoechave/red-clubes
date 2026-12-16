import { Injectable, computed, inject, signal } from '@angular/core';
import { filter } from 'rxjs';
import { ClubContextStore } from '../../core/club/club-context.store';
import { ActividadVista, SocioVista } from '../../core/models/gestion.models';
import { ActividadService } from '../actividades/actividad.service';
import { coincideRangoEdad, socioEdad } from './socio-texto';

/**
 * Filtros y participante seleccionado. Se comparten entre pantallas: Inscripciones, Cuotas y Hoy
 * usan la misma búsqueda, y desde Actividades o Inscripciones se puede abrir Socios ya filtrado
 * o con un participante elegido.
 */
@Injectable({ providedIn: 'root' })
export class SociosStore {
  private readonly club = inject(ClubContextStore);
  private readonly actividadService = inject(ActividadService);

  readonly busqueda = signal('');
  readonly apellidoFiltro = signal('');
  readonly estadoFiltro = signal('TODOS');
  readonly actividadFiltro = signal('TODAS');
  readonly edadFiltro = signal('TODOS');
  readonly seleccionado = signal<SocioVista | null>(null);
  /** Grupos marcados en la ficha del participante seleccionado, antes de guardarlos. */
  readonly gruposMarcados = signal<number[]>([]);

  readonly filtrados = computed(() => {
    const busqueda = this.busqueda().trim().toLowerCase();
    const apellido = this.apellidoFiltro().trim().toLowerCase();
    const estado = this.estadoFiltro();
    const actividad = this.actividadFiltro();
    const edad = this.edadFiltro();
    const grupos = this.club.socioActividades();

    return this.club.socios().filter((socio) => {
      const coincideEstado = estado === 'TODOS' || socio.estado === estado;
      const coincideApellido = !apellido || socio.apellido.toLowerCase().includes(apellido);
      const coincideActividad = actividad === 'TODAS' || (grupos[socio.id] ?? []).some((item) => item.nombre === actividad);
      const coincideEdad = edad === 'TODOS' || coincideRangoEdad(socioEdad(socio), edad);
      const texto = `${socio.nombre} ${socio.apellido} ${socio.dni ?? ''} ${socio.telefono}`.toLowerCase();
      return coincideEstado && coincideApellido && coincideActividad && coincideEdad && (!busqueda || texto.includes(busqueda));
    });
  });

  /** Nombres de grupo para el filtro: los que tienen inscriptos o, si todavía no hay datos, todos. */
  readonly nombresDeGrupo = computed(() => {
    const nombres = new Set<string>();
    Object.values(this.club.socioActividades()).forEach((actividades) => actividades.forEach((actividad) => nombres.add(actividad.nombre)));
    return nombres.size > 0 ? Array.from(nombres) : this.club.actividades().map((actividad) => actividad.nombre);
  });

  /** El seleccionado o, si no hay, el primero de la lista filtrada. */
  readonly preview = computed(() => this.seleccionado() ?? this.filtrados()[0] ?? null);

  gruposDe(socio: SocioVista): ActividadVista[] {
    return this.club.socioActividades()[socio.id] ?? [];
  }

  /** Abre la ficha del participante y trae sus grupos actualizados. */
  seleccionar(socio: SocioVista): void {
    this.seleccionado.set(socio);
    this.gruposMarcados.set(this.gruposDe(socio).map((actividad) => actividad.id));
    const clubId = this.club.clubActivoId();
    if (!clubId) {
      return;
    }
    this.actividadService.gruposDeSocio(clubId, socio.id)
      .pipe(filter(() => this.club.clubActivoId() === clubId))
      .subscribe((actividades) => this.guardarGruposDe(socio.id, actividades));
  }

  /** Actualiza los grupos de un participante en el estado compartido. */
  guardarGruposDe(socioId: number, actividades: ActividadVista[]): void {
    this.club.socioActividades.update((actual) => ({ ...actual, [socioId]: actividades }));
    if (this.seleccionado()?.id === socioId) {
      this.gruposMarcados.set(actividades.map((actividad) => actividad.id));
    }
  }

  /** Reemplaza los grupos de todos los participantes (carga inicial del club). */
  guardarGruposDeTodos(actividades: Record<number, ActividadVista[]>): void {
    this.club.socioActividades.set(actividades);
    const seleccionado = this.seleccionado();
    if (seleccionado) {
      this.gruposMarcados.set((actividades[seleccionado.id] ?? []).map((actividad) => actividad.id));
    }
  }

  marcarGrupo(actividadId: number, marcado: boolean): void {
    this.gruposMarcados.update((actuales) => marcado
      ? (actuales.includes(actividadId) ? actuales : [...actuales, actividadId])
      : actuales.filter((id) => id !== actividadId));
  }
}
