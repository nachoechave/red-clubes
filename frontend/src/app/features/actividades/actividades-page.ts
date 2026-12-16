import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription, filter, map } from 'rxjs';
import { LucideDumbbell, LucideHeartPulse, LucideMusic, LucidePalette, LucideTheater } from '@lucide/angular';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore } from '../../core/club/club-context.store';
import { ActividadVista, EstadoActividad, ModuloClub, TipoGrupo } from '../../core/models/gestion.models';
import { SociosStore } from '../socios/socios.store';
import { UsuarioService } from '../usuarios/usuario.service';
import { ActividadService } from './actividad.service';
import { GruposStore } from './grupos.store';
import { DIAS_SEMANA, extraerDiaHorario, formatearDiaHorario } from './horario';

type GrupoForm = {
  tipo: TipoGrupo;
  disciplina: string;
  anioCategoria: string;
  asistenciaHabilitada: boolean;
  nombre: string;
  profesor: string;
  profesorUsuarioId: number | null;
  dias: string;
  categoria: string;
  icono: string;
  cupo: number | null;
  estado?: EstadoActividad;
};

/** Grupos del club (actividades, talleres, categorías): alta, edición, detalle y accesos a asistencia. */
@Component({
  selector: 'app-actividades-page',
  imports: [FormsModule, LucideDumbbell, LucideHeartPulse, LucideMusic, LucidePalette, LucideTheater],
  templateUrl: './actividades-page.html',
  styles: ':host { display: block; }',
})
export class ActividadesPage {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly actividadService = inject(ActividadService);
  private readonly usuarioService = inject(UsuarioService);
  private readonly sesion = inject(AuthSessionStore);
  private readonly club = inject(ClubContextStore);
  private readonly grupos = inject(GruposStore);
  private readonly sociosStore = inject(SociosStore);
  private cargaUsuarios?: Subscription;

  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly tiposGrupo = this.grupos.tiposGrupo;
  protected readonly titulo = this.grupos.titulo;
  protected readonly diasSemana = DIAS_SEMANA;
  protected readonly esAdministradorClubActual = computed(() => this.club.esAdministradorClubActual());
  protected readonly puedeOperarClubActual = computed(() => this.club.puedeOperarClubActual());

  protected readonly error = signal('');
  /** El error propio de la pantalla o, si no hay, el de la última carga de datos del club. */
  protected readonly mensajeError = computed(() => this.error() || this.club.errorCarga());
  protected readonly grupoTipoFiltro = signal<TipoGrupo | 'TODOS'>('TODOS');
  protected readonly gruposVisibles = computed(() => this.club.actividades().filter((grupo) =>
    this.tiposGrupo().some((tipo) => tipo.tipo === (grupo.tipo ?? 'ACTIVIDAD'))
    && (this.grupoTipoFiltro() === 'TODOS' || grupo.tipo === this.grupoTipoFiltro())));

  private readonly detalleId = toSignal(this.route.paramMap.pipe(map((params) => Number(params.get('id')) || null)), { initialValue: null });
  /** Grupo abierto desde /actividades/:id. */
  protected readonly detalle = computed(() => {
    const id = this.detalleId();
    return id ? this.club.actividades().find((actividad) => actividad.id === id) ?? null : null;
  });

  // Responsables: usuarios activos del club. Solo superusuarios y administradores pueden listar usuarios.
  private readonly usuarios = signal<UsuarioApp[]>([]);
  protected readonly responsablesDelClubActual = computed(() => this.usuarios()
    .filter((usuario) => usuario.estado === 'ACTIVO' && usuario.clubes.some((club) => club.clubId === this.club.clubActivoId())));

  protected nuevaActividad: GrupoForm = this.grupoVacio();
  protected nuevaActividadDia = 'Martes';
  protected nuevaActividadHora = '10:00';
  protected readonly actividadEditando = signal<ActividadVista | null>(null);
  protected actividadForm: GrupoForm = this.grupoVacio();
  protected actividadFormDia = 'Martes';
  protected actividadFormHora = '10:00';

  constructor() {
    // Al cambiar de club (o de módulos) se descarta lo que se estaba cargando o editando.
    effect(() => {
      this.club.clubActual();
      untracked(() => {
        this.nuevaActividad = this.grupoVacio();
        this.nuevaActividadDia = 'Martes';
        this.nuevaActividadHora = '10:00';
        this.actividadEditando.set(null);
        this.grupoTipoFiltro.set('TODOS');
        this.error.set('');
      });
    });
    effect(() => {
      const rol = this.sesion.usuario()?.rol;
      untracked(() => this.cargarUsuarios(rol === 'SUPERUSUARIO' || rol === 'ADMINISTRADOR'));
    });
    inject(DestroyRef).onDestroy(() => this.cargaUsuarios?.unsubscribe());
  }

  protected moduloActivo(modulo: ModuloClub): boolean {
    return this.club.moduloActivo(modulo);
  }

  protected asistenciaDisponible(grupo: ActividadVista): boolean {
    return this.grupos.asistenciaDisponible(grupo);
  }

  protected crearActividad(): void {
    const clubId = this.club.clubActivoId();
    this.error.set('');
    if (!clubId || !this.nuevaActividad.nombre.trim()) return;
    const payload = this.payload(this.nuevaActividad, this.nuevaActividadDia, this.nuevaActividadHora);
    this.actividadService.crearGrupo(clubId, payload).pipe(filter(() => this.club.clubActivoId() === clubId)).subscribe({
      next: (actividad) => {
        this.nuevaActividad = this.grupoVacio();
        this.nuevaActividadDia = 'Martes';
        this.nuevaActividadHora = '10:00';
        this.grupos.actividadAsistenciaId.set(actividad.id);
        this.club.recargar({ tipo: 'todo' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo crear la actividad.'),
    });
  }

  protected editarActividad(actividad: ActividadVista): void {
    if (!this.esAdministradorClubActual()) return;
    const horario = extraerDiaHorario(actividad.dias);
    this.actividadEditando.set(actividad);
    this.actividadForm = {
      tipo: actividad.tipo ?? 'ACTIVIDAD',
      disciplina: actividad.disciplina ?? '',
      anioCategoria: actividad.anioCategoria ?? '',
      asistenciaHabilitada: actividad.asistenciaHabilitada !== false,
      nombre: actividad.nombre,
      profesor: actividad.profesor,
      profesorUsuarioId: actividad.profesorUsuarioId ?? this.profesorPorNombre(actividad.profesor),
      dias: actividad.dias,
      categoria: actividad.categoria,
      icono: actividad.icono,
      cupo: actividad.cupo,
      estado: actividad.estado,
    };
    this.actividadFormDia = horario.dia;
    this.actividadFormHora = horario.hora;
  }

  protected guardarActividadEditada(): void {
    const clubId = this.club.clubActivoId();
    const actividad = this.actividadEditando();
    this.error.set('');
    if (!clubId || !actividad || !this.esAdministradorClubActual()) return;
    const payload = this.payload(this.actividadForm, this.actividadFormDia, this.actividadFormHora);
    this.actividadService.actualizarGrupo(clubId, actividad.id, payload).pipe(filter(() => this.club.clubActivoId() === clubId)).subscribe({
      next: () => {
        this.actividadEditando.set(null);
        this.club.recargar({ tipo: 'todo' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo guardar la actividad.'),
    });
  }

  protected cancelarEdicionActividad(): void {
    this.actividadEditando.set(null);
  }

  protected verParticipantes(actividad: ActividadVista): void {
    this.sociosStore.actividadFiltro.set(actividad.nombre);
    void this.router.navigateByUrl('/socios');
  }

  protected verDetalle(actividad: ActividadVista): void {
    void this.router.navigateByUrl(`/actividades/${actividad.id}`);
  }

  protected tomarAsistencia(actividad: ActividadVista): void {
    if (this.grupos.tomarAsistencia(actividad)) {
      void this.router.navigateByUrl('/asistencias');
    }
  }

  private payload(form: GrupoForm, dia: string, hora: string): object {
    const categoria = form.tipo === 'CATEGORIA_DEPORTIVA';
    return {
      ...form,
      dias: categoria ? '' : formatearDiaHorario(dia, hora),
      cupo: categoria ? null : form.cupo,
      asistenciaHabilitada: this.moduloActivo('ASISTENCIAS') && form.asistenciaHabilitada,
    };
  }

  private grupoVacio(): GrupoForm {
    const tipo = this.grupos.tiposGrupo()[0]?.tipo ?? 'ACTIVIDAD';
    return {
      tipo,
      disciplina: '',
      anioCategoria: '',
      asistenciaHabilitada: this.moduloActivo('ASISTENCIAS') && tipo !== 'CATEGORIA_DEPORTIVA',
      nombre: '',
      profesor: '',
      profesorUsuarioId: null,
      dias: '',
      categoria: 'Bienestar',
      icono: 'check',
      cupo: 20,
    };
  }

  /** Grupos viejos guardaban solo el nombre del profesor: se busca entre los profesores del club. */
  private profesorPorNombre(nombre: string): number | null {
    const clubId = this.club.clubActivoId();
    return this.usuarios().find((usuario) => usuario.estado === 'ACTIVO' && usuario.rol === 'PROFESOR'
      && usuario.clubes.some((club) => club.clubId === clubId && club.rol === 'PROFESOR')
      && `${usuario.nombre} ${usuario.apellido}` === nombre)?.id ?? null;
  }

  private cargarUsuarios(puedeListar: boolean): void {
    this.cargaUsuarios?.unsubscribe();
    this.usuarios.set([]);
    if (!puedeListar) return;
    this.cargaUsuarios = this.usuarioService.listar().subscribe({
      next: (usuarios) => this.usuarios.set(usuarios),
    });
  }
}
