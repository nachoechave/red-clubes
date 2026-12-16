import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { AuthSessionStore } from '../auth/auth-session.store';

/** Dirección inexistente. "Volver al inicio" lleva al dashboard (al consultor, a su consulta). */
@Component({
  selector: 'app-no-encontrado-page',
  template: `
    <div class="page-head">
      <div>
        <h2>Página no encontrada</h2>
        <p>La dirección no existe o fue movida.</p>
        <button class="primary-action compact" type="button" (click)="volver()">Volver al inicio</button>
      </div>
    </div>
  `,
  styles: ':host { display: block; }',
})
export class NoEncontradoPage {
  private readonly router = inject(Router);
  private readonly sesion = inject(AuthSessionStore);

  protected volver(): void {
    void this.router.navigateByUrl(this.sesion.usuario()?.rol === 'CONSULTOR_GLOBAL' ? '/consulta-global' : '/dashboard');
  }
}
