import { Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { ClubContextStore } from '../../core/club/club-context.store';
import { SocioVista } from '../../core/models/gestion.models';
import { socioIniciales } from '../socios/socio-texto';
import { SociosStore } from '../socios/socios.store';

/** Quién está en qué grupo. Las inscripciones se cambian desde la ficha del participante en Socios. */
@Component({
  selector: 'app-inscripciones-page',
  imports: [FormsModule],
  templateUrl: './inscripciones-page.html',
  styles: ':host { display: block; }',
})
export class InscripcionesPage {
  private readonly router = inject(Router);
  private readonly club = inject(ClubContextStore);
  private readonly socios = inject(SociosStore);

  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  // Los mismos filtros que Socios: al pasar de una pantalla a la otra se conservan.
  protected readonly busqueda = this.socios.busqueda;
  protected readonly actividadFiltro = this.socios.actividadFiltro;
  protected readonly estadoFiltro = this.socios.estadoFiltro;
  protected readonly filtrados = this.socios.filtrados;
  protected readonly nombresDeGrupo = this.socios.nombresDeGrupo;
  protected readonly iniciales = socioIniciales;

  protected grupos(socio: SocioVista) {
    return this.socios.gruposDe(socio);
  }

  protected irASocios(): void {
    void this.router.navigateByUrl('/socios');
  }

  /** Abre la ficha del participante en Socios, donde se marcan sus grupos. */
  protected gestionar(socio: SocioVista): void {
    this.socios.seleccionar(socio);
    this.irASocios();
  }
}
