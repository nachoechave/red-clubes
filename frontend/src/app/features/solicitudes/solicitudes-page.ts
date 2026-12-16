import { Component, inject } from '@angular/core';
import { ClubContextStore } from '../../core/club/club-context.store';
import { SolicitudesComponent } from './solicitudes';

/** Solicitudes de alta que llegan por la web. Solo las revisa un administrador del club activo. */
@Component({
  selector: 'app-solicitudes-page',
  imports: [SolicitudesComponent],
  template: `
    @if (club.esAdministradorClubActual() && club.moduloActivo('PARTICIPANTES')) {
      <app-solicitudes [clubId]="club.clubActivoId()" (aprobada)="club.recargar({ tipo: 'socios' })" />
    } @else {
      <p>No tenés permiso para revisar solicitudes de esta institución.</p>
    }
  `,
  styles: ':host { display: block; }',
})
export class SolicitudesPage {
  protected readonly club = inject(ClubContextStore);
}
