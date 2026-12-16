import { ChangeDetectorRef, Component, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { LucideHeartHandshake } from '@lucide/angular';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { ClubContextStore } from '../../core/club/club-context.store';
import { ClubVista } from '../../core/models/gestion.models';
import { ClubService } from './club.service';

const LOGO_MAXIMO = 1_000_000;

function crearClubVacio(): ClubVista {
  return { id: 0, nombre: '', direccion: '', logoUrl: null, estado: 'ACTIVO', tipoInstitucion: 'CLUB' };
}

/** Instituciones del usuario. Solo el superusuario crea y edita clubes. */
@Component({
  selector: 'app-clubes-page',
  imports: [FormsModule, LucideHeartHandshake],
  templateUrl: './clubes-page.html',
  styles: ':host { display: block; }',
})
export class ClubesPage {
  private readonly router = inject(Router);
  private readonly clubService = inject(ClubService);
  private readonly sesion = inject(AuthSessionStore);
  private readonly club = inject(ClubContextStore);
  private readonly cdr = inject(ChangeDetectorRef);

  protected readonly clubes = this.club.clubes;
  protected readonly clubActivoId = this.club.clubActivoId;
  protected readonly socios = this.club.socios;
  protected readonly actividades = this.club.actividades;
  protected readonly institucionesLabel = this.club.institucionesLabel;
  protected readonly esSuperusuario = computed(() => this.sesion.usuario()?.rol === 'SUPERUSUARIO');

  protected readonly error = signal('');
  protected readonly mensaje = signal('');
  protected readonly panelAbierto = signal(false);
  protected readonly editando = signal<ClubVista | null>(null);
  protected form: ClubVista = crearClubVacio();

  constructor() {
    // Al cambiar de club se cierra el panel, como hacía App.
    effect(() => {
      this.club.clubActivoId();
      untracked(() => this.cerrarPanel());
    });
  }

  @HostListener('document:keydown.escape')
  protected cerrarConEscape(): void {
    if (this.panelAbierto()) this.cerrarPanel();
  }

  protected verDashboard(club: ClubVista): void {
    this.club.recargar({ tipo: 'activarClub', clubId: club.id });
    void this.router.navigateByUrl('/dashboard');
  }

  protected nuevoClub(): void {
    if (!this.esSuperusuario()) return;
    this.abrirPanel(null, crearClubVacio());
  }

  protected editarClub(club: ClubVista): void {
    if (!this.esSuperusuario()) return;
    this.abrirPanel(club, { ...club });
  }

  protected cerrarPanel(): void {
    this.panelAbierto.set(false);
    this.editando.set(null);
    this.form = crearClubVacio();
  }

  protected guardar(): void {
    const editando = this.editando();
    if (!this.esSuperusuario()) return;
    this.error.set('');
    this.mensaje.set('');
    const payload = {
      nombre: this.form.nombre,
      direccion: this.form.direccion,
      logoUrl: this.form.logoUrl ?? null,
      estado: this.form.estado,
      tipoInstitucion: this.form.tipoInstitucion,
    };
    const pedido = editando ? this.clubService.actualizar(editando.id, payload) : this.clubService.crear(payload);
    pedido.subscribe({
      next: (guardado) => {
        this.clubes.update((clubes) => editando
          ? clubes.map((club) => club.id === guardado.id ? guardado : club)
          : [...clubes, guardado]);
        // El club guardado pasa a ser el activo; App actualiza el selector de clubes y carga sus datos.
        this.club.recargar({ tipo: 'activarClub', clubId: guardado.id, clubesCambiados: true });
        this.cerrarPanel();
        this.mensaje.set(editando ? 'Club actualizado correctamente.' : 'Club creado correctamente.');
      },
      error: () => this.error.set('No se pudo guardar el club. Revisá los datos y permisos.'),
    });
  }

  protected cargarLogo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) return;
    if (!archivo.type.startsWith('image/')) {
      this.error.set('Seleccioná una imagen válida para el logo.');
      input.value = '';
      return;
    }
    if (archivo.size > LOGO_MAXIMO) {
      this.error.set('El logo no puede superar 1 MB.');
      input.value = '';
      return;
    }
    const lector = new FileReader();
    lector.onload = () => {
      this.form.logoUrl = String(lector.result);
      this.error.set('');
      this.cdr.markForCheck(); // El formulario no es una signal: hay que avisar que cambió la vista previa.
    };
    lector.readAsDataURL(archivo);
  }

  /** El template además vacía el input, así se puede volver a elegir el mismo archivo. */
  protected quitarLogo(): void {
    this.form.logoUrl = null;
  }

  private abrirPanel(club: ClubVista | null, form: ClubVista): void {
    this.error.set('');
    this.mensaje.set('');
    this.editando.set(club);
    this.form = form;
    this.panelAbierto.set(true);
  }
}
