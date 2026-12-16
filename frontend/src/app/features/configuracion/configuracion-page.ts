import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AuthService } from '../../core/auth/auth.service';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { rolVisible } from '../../core/auth/roles';
import { ClubContextStore } from '../../core/club/club-context.store';
import { MODULOS_LEGACY } from '../../core/models/club-config';
import { ModuloClub, NombreParticipantes } from '../../core/models/gestion.models';
import { ClubService } from '../clubes/club.service';

const SIN_CONEXION = 'No se pudo conectar. Volvé a intentar en unos momentos.';

/** Módulos del club (solo administradores), datos personales y contraseña del usuario. */
@Component({
  selector: 'app-configuracion-page',
  imports: [FormsModule],
  templateUrl: './configuracion-page.html',
  styles: ':host { display: block; }',
})
export class ConfiguracionPage {
  private readonly authService = inject(AuthService);
  private readonly clubService = inject(ClubService);
  private readonly sesion = inject(AuthSessionStore);
  private readonly club = inject(ClubContextStore);

  protected readonly usuario = this.sesion.usuario;
  protected readonly rolVisible = rolVisible;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly esAdministradorClubActual = computed(() => this.club.esAdministradorClubActual());

  // Módulos del club activo.
  protected readonly opcionesModulos: { id: ModuloClub; nombre: string }[] = [
    { id: 'PARTICIPANTES', nombre: 'Participantes' }, { id: 'CATEGORIAS', nombre: 'Categorías' },
    { id: 'ACTIVIDADES', nombre: 'Actividades' }, { id: 'TALLERES', nombre: 'Talleres' },
    { id: 'PROFESORES', nombre: 'Profesores / responsables' }, { id: 'ASISTENCIAS', nombre: 'Asistencias' },
    { id: 'CUOTAS', nombre: 'Cuotas y pagos' },
  ];
  protected modulos: ModuloClub[] = [...MODULOS_LEGACY];
  protected participantes: NombreParticipantes = 'SOCIOS';
  protected readonly clubMensaje = signal('');

  // Datos personales.
  protected perfilNombre = '';
  protected perfilApellido = '';
  protected perfilUsername = '';
  protected perfilEmail = '';
  protected readonly perfilMensaje = signal('');
  protected readonly perfilError = signal('');

  // Contraseña.
  protected passwordActual = '';
  protected nuevaPassword = '';
  protected confirmarPassword = '';
  protected readonly passwordMensaje = signal('');
  protected readonly passwordError = signal('');

  private readonly usuarioId = computed(() => this.sesion.usuario()?.id ?? null);

  constructor() {
    // Lo guardado del club activo: al cambiar de club y después de guardar.
    effect(() => {
      const club = this.club.clubActual();
      untracked(() => {
        this.modulos = [...(club?.modulos ?? MODULOS_LEGACY)];
        this.participantes = club?.nombreParticipantes ?? 'SOCIOS';
      });
    });
    // Nombre y apellido del usuario de la sesión (no se pisan si solo cambia, por ejemplo, la contraseña).
    effect(() => {
      this.usuarioId();
      untracked(() => this.cargarPerfil());
    });
  }

  protected alternarModulo(modulo: ModuloClub, habilitado: boolean): void {
    this.modulos = habilitado ? [...new Set([...this.modulos, modulo])] : this.modulos.filter((item) => item !== modulo);
  }

  protected guardarClub(): void {
    const clubId = this.club.clubActivoId();
    if (!clubId || !this.esAdministradorClubActual()) return;
    this.clubMensaje.set('');
    this.clubService.configurar(clubId, { modulos: this.modulos, nombreParticipantes: this.participantes }).subscribe({
      next: (club) => {
        this.club.clubes.update((clubes) => clubes.map((item) => item.id === club.id ? club : item));
        // Los módulos cambian qué se carga y qué secciones hay: App vuelve a cargar el club.
        this.club.recargar({ tipo: 'todo' });
        this.clubMensaje.set('Configuración del club guardada.');
      },
      error: (error) => this.clubMensaje.set(error.error?.message ?? 'No se pudo guardar la configuración.'),
    });
  }

  protected guardarPerfil(): void {
    this.perfilMensaje.set('');
    this.perfilError.set('');
    this.authService.updateProfile(this.perfilNombre, this.perfilApellido, this.perfilUsername, this.perfilEmail).subscribe({
      next: (usuario) => {
        this.sesion.setUser(usuario);
        this.cargarPerfil();
        this.perfilMensaje.set('Datos actualizados correctamente.');
      },
      error: (error) => this.perfilError.set(error.status === 0 ? SIN_CONEXION : error.error?.message ?? 'No se pudieron actualizar los datos.'),
    });
  }

  protected cambiarPassword(): void {
    this.passwordMensaje.set('');
    this.passwordError.set('');
    if (this.nuevaPassword !== this.confirmarPassword) {
      this.passwordError.set('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.authService.changePassword(this.passwordActual, this.nuevaPassword).subscribe({
      next: (usuario) => {
        this.sesion.setUser(usuario);
        this.passwordActual = '';
        this.nuevaPassword = '';
        this.confirmarPassword = '';
        this.passwordMensaje.set('Contraseña actualizada correctamente.');
      },
      error: (error) => this.passwordError.set(error.status === 0
        ? SIN_CONEXION
        : 'No se pudo cambiar la contraseña. Revisá la actual y usá al menos 8 caracteres.'),
    });
  }

  private cargarPerfil(): void {
    const usuario = this.sesion.usuario();
    this.perfilNombre = usuario?.nombre ?? '';
    this.perfilApellido = usuario?.apellido ?? '';
    this.perfilUsername = usuario?.username ?? '';
    this.perfilEmail = usuario?.email ?? '';
  }
}
