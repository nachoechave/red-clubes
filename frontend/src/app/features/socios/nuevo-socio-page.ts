import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { fechaActualIso } from '../actividades/horario';
import { CampoFecha } from '../../ui/campo-fecha';
import { Router } from '@angular/router';
import { ClubContextStore } from '../../core/club/club-context.store';
import { SocioVista } from '../../core/models/gestion.models';
import { SocioService } from './socio.service';
import { crearSocioVacio, payloadSocio, errorIdentidad } from './socio-texto';

@Component({
  selector: 'app-nuevo-socio-page',
  imports: [FormsModule, CampoFecha],
  templateUrl: './nuevo-socio-page.html',
  styles: ':host { display: block; }',
})
export class NuevoSocioPage {
  /** Hoy en formato ISO, tope de la fecha de nacimiento. */
  protected readonly hoy = fechaActualIso();
  private readonly router = inject(Router);
  private readonly socioService = inject(SocioService);
  private readonly club = inject(ClubContextStore);

  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly error = signal('');
  /** El error propio de la pantalla o, si no hay, el de la última carga de datos del club. */
  protected readonly mensajeError = computed(() => this.error() || this.club.errorCarga());
  protected form: SocioVista = crearSocioVacio(null);
  private guardando = false;

  constructor() {
    // Si cambia el club con el formulario abierto, se empieza de cero para el club nuevo.
    effect(() => {
      const clubId = this.club.clubActivoId();
      untracked(() => {
        this.form = crearSocioVacio(clubId);
        this.error.set('');
      });
    });
  }

  protected cancelar(): void {
    void this.router.navigateByUrl('/socios');
  }

  protected guardar(): void {
    const clubId = this.club.clubActivoId();
    this.error.set('');
    const problema = errorIdentidad(this.form);
    if (!clubId || problema) {
      this.error.set(problema || 'Seleccioná una institución.');
      return;
    }
    if (this.guardando) {
      return;
    }
    this.guardando = true;
    this.socioService.crear(clubId, payloadSocio(this.form)).subscribe({
      next: (socioCreado) => {
        this.guardando = false;
        this.club.recargar({ tipo: 'todo', socioSeleccionadoId: socioCreado.id });
        void this.router.navigateByUrl('/socios');
      },
      error: (error) => {
        this.guardando = false;
        this.error.set(error.error?.message ?? 'No se pudo crear el participante. Revisá los datos y permisos.');
      },
    });
  }
}
