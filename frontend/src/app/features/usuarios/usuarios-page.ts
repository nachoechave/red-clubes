import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RolClub, RolUsuario, UsuarioApp } from '../../core/auth/auth.models';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { rolClubEsperado, rolVisible } from '../../core/auth/roles';
import { ClubContextStore } from '../../core/club/club-context.store';
import { ActividadVista, AsignacionUsuarioForm } from '../../core/models/gestion.models';
import { ActividadService } from '../actividades/actividad.service';
import { UsuarioService } from './usuario.service';

type NuevoUsuario = {
  username: string;
  email: string;
  dni: string;
  nombre: string;
  apellido: string;
  rol: RolUsuario;
  clubId: number | null;
  rolClub: RolClub;
  passwordInicial: string;
};

/** Usuarios de la plataforma y sus clubes asignados. La usan superusuarios y administradores. */
@Component({
  selector: 'app-usuarios-page',
  imports: [FormsModule],
  templateUrl: './usuarios-page.html',
  styles: ':host { display: block; }',
})
export class UsuariosPage {
  private readonly usuarioService = inject(UsuarioService);
  private readonly actividadService = inject(ActividadService);
  private readonly sesion = inject(AuthSessionStore);
  private readonly club = inject(ClubContextStore);

  protected readonly clubesDisponibles = this.club.clubesDisponibles;
  protected readonly esSuperusuario = computed(() => this.sesion.usuario()?.rol === 'SUPERUSUARIO');
  protected readonly rolVisible = rolVisible;

  protected readonly usuarios = signal<UsuarioApp[]>([]);
  protected readonly mostrarInactivos = signal(false);
  protected readonly usuariosVisibles = computed(() => this.usuarios()
    .filter(usuario => this.mostrarInactivos() || usuario.estado === 'ACTIVO'));
  protected readonly error = signal('');
  protected nuevoUsuario: NuevoUsuario = this.usuarioVacio();

  protected readonly editandoAsignaciones = signal<UsuarioApp | null>(null);
  protected asignacionesForm: AsignacionUsuarioForm[] = [];
  /** Grupos de cada club, para elegir los talleres de un profesor. Se piden una vez por club. */
  private readonly actividadesPorClub = signal<Record<number, ActividadVista[]>>({});

  constructor() {
    this.cargar();
    // El alta propone el club activo, también cuando se cambia de club.
    effect(() => {
      const clubId = this.club.clubActivoId();
      untracked(() => (this.nuevoUsuario.clubId = clubId));
    });
  }

  protected cargar(): void {
    this.error.set('');
    this.usuarioService.listar().subscribe({
      next: (usuarios) => this.usuarios.set(usuarios),
      error: () => this.error.set('No se pudieron cargar los usuarios. Volvé a intentar en unos momentos.'),
    });
  }

  protected cambiarRolNuevo(rol: RolUsuario): void {
    this.nuevoUsuario.rol = rol;
    this.nuevoUsuario.rolClub = rolClubEsperado(rol);
  }

  protected crear(): void {
    this.error.set('');
    const sinClub = this.nuevoUsuario.rol === 'SUPERUSUARIO' || this.nuevoUsuario.rol === 'CONSULTOR_GLOBAL';
    const payload = {
      ...this.nuevoUsuario,
      asignaciones: sinClub ? [] : [{ clubId: this.nuevoUsuario.clubId, rolClub: this.nuevoUsuario.rolClub, actividadIds: [] }],
    };
    this.usuarioService.crear(payload).subscribe({
      next: () => {
        this.nuevoUsuario = this.usuarioVacio();
        this.cargar();
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo crear el usuario. Revisá los datos y permisos.'),
    });
  }

  protected desactivar(id: number): void {
    this.error.set('');
    this.usuarioService.desactivar(id).subscribe({
      next: (usuario) => this.reemplazar(usuario),
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo desactivar el usuario.'),
    });
  }

  protected puedeDesactivar(usuario: UsuarioApp): boolean {
    return usuario.estado === 'ACTIVO' && usuario.id !== this.sesion.usuario()?.id
      && (usuario.rol !== 'SUPERUSUARIO' || this.esSuperusuario());
  }

  protected activar(id: number): void {
    this.error.set('');
    this.usuarioService.activar(id).subscribe({
      next: (usuario) => this.reemplazar(usuario),
      error: () => this.error.set('No se pudo activar el usuario.'),
    });
  }

  protected editarAsignaciones(usuario: UsuarioApp): void {
    this.error.set('');
    this.editandoAsignaciones.set(usuario);
    this.asignacionesForm = usuario.clubes.length > 0
      ? usuario.clubes.map((club) => ({ clubId: club.clubId, rolClub: club.rol, actividadIds: [...(club.actividadIds ?? [])] }))
      : [{ clubId: this.club.clubActivoId(), rolClub: rolClubEsperado(usuario.rol), actividadIds: [] }];
    this.asignacionesForm.forEach((asignacion) => this.cargarActividades(asignacion.clubId));
  }

  protected cancelarAsignaciones(): void {
    this.editandoAsignaciones.set(null);
    this.asignacionesForm = [];
  }

  protected agregarAsignacion(): void {
    const clubId = this.clubesDisponibles()
      .find((club) => !this.asignacionesForm.some((asignacion) => asignacion.clubId === club.clubId))?.clubId ?? null;
    const rol = this.editandoAsignaciones()?.rol ?? 'PROFESOR';
    this.asignacionesForm.push({ clubId, rolClub: rolClubEsperado(rol), actividadIds: [] });
    this.cargarActividades(clubId);
  }

  protected quitarAsignacion(index: number): void {
    this.asignacionesForm.splice(index, 1);
  }

  protected cambiarClubAsignacion(index: number, clubId: number | null): void {
    const asignacion = this.asignacionesForm[index];
    if (!asignacion) return;
    asignacion.clubId = clubId === null ? null : Number(clubId);
    asignacion.actividadIds = [];
    this.cargarActividades(asignacion.clubId);
  }

  protected toggleActividadAsignacion(index: number, actividadId: number, checked: boolean): void {
    const asignacion = this.asignacionesForm[index];
    if (!asignacion) return;
    asignacion.actividadIds = checked
      ? Array.from(new Set([...asignacion.actividadIds, actividadId]))
      : asignacion.actividadIds.filter((id) => id !== actividadId);
  }

  protected actividadesDeAsignacion(clubId: number | null): ActividadVista[] {
    return clubId ? this.actividadesPorClub()[clubId] ?? [] : [];
  }

  protected actividadAsignada(asignacion: AsignacionUsuarioForm, actividadId: number): boolean {
    return asignacion.actividadIds.includes(actividadId);
  }

  protected guardarAsignaciones(): void {
    const usuario = this.editandoAsignaciones();
    if (!usuario) return;
    const asignaciones = this.asignacionesForm
      .filter((asignacion) => asignacion.clubId)
      .map((asignacion) => ({
        clubId: asignacion.clubId,
        rolClub: asignacion.rolClub,
        actividadIds: asignacion.rolClub === 'PROFESOR' ? asignacion.actividadIds : [],
      }));
    this.error.set('');
    this.usuarioService.actualizarAsignaciones(usuario.id, asignaciones).subscribe({
      next: (actualizado) => {
        this.reemplazar(actualizado);
        this.cancelarAsignaciones();
      },
      error: () => this.error.set('No se pudieron guardar las asignaciones.'),
    });
  }

  /**
   * Las asignaciones pueden ser de cualquier club, no solo del activo: la respuesta se guarda
   * aunque el usuario cambie de club mientras tanto.
   */
  private cargarActividades(clubId: number | null): void {
    if (!clubId || this.actividadesPorClub()[clubId]) return;
    this.actividadService.listarGrupos(clubId).subscribe({
      next: (actividades) => this.actividadesPorClub.update((actual) => ({ ...actual, [clubId]: actividades })),
      error: () => this.error.set('No se pudieron cargar los talleres del club.'),
    });
  }

  private reemplazar(actualizado: UsuarioApp): void {
    this.usuarios.update((usuarios) => usuarios.map((usuario) => usuario.id === actualizado.id ? actualizado : usuario));
  }

  private usuarioVacio(): NuevoUsuario {
    return {
      username: '', email: '', dni: '', nombre: '', apellido: '', rol: 'PROFESOR', clubId: this.club.clubActivoId(), rolClub: 'PROFESOR', passwordInicial: '',
    };
  }
}
