import { Component, DestroyRef, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Subscription, finalize, switchMap, tap } from 'rxjs';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { ClubConsulta, ConsultaGlobalService, SocioConsulta } from './consulta-global.service';

/**
 * Consulta institucional, de solo lectura, para el consultor global: todas las instituciones y
 * sus participantes. Pide los datos al abrir la pantalla y con "Actualizar información".
 */
@Component({
  selector: 'app-consulta-global-page',
  imports: [FormsModule],
  templateUrl: './consulta-global-page.html',
  styles: ':host { display: block; }',
})
export class ConsultaGlobalPage {
  private readonly servicio = inject(ConsultaGlobalService);
  private readonly sesion = inject(AuthSessionStore);
  private pedido?: Subscription;

  protected readonly clubes = signal<ClubConsulta[]>([]);
  protected readonly socios = signal<SocioConsulta[]>([]);
  protected readonly busqueda = signal('');
  protected readonly clubId = signal<number | null>(null);
  protected readonly error = signal('');
  protected readonly cargando = signal(false);

  protected readonly filtrados = computed(() => {
    const texto = this.busqueda().trim().toLowerCase();
    const club = this.clubId();
    return this.socios().filter((socio) => (club === null || socio.clubId === club)
      && (!texto || `${socio.nombre} ${socio.apellido} ${socio.dni ?? ''} ${socio.numeroSocio ?? ''}`.toLowerCase().includes(texto)));
  });
  protected readonly totalSocios = computed(() => this.clubes().reduce((total, club) => total + club.sociosTotales, 0));
  protected readonly totalActivos = computed(() => this.clubes().reduce((total, club) => total + club.sociosActivos, 0));

  constructor() {
    this.cargar();
    inject(DestroyRef).onDestroy(() => this.pedido?.unsubscribe());
  }

  protected nombreClub(id: number): string {
    return this.clubes().find((club) => club.id === id)?.nombre ?? 'Institución';
  }

  protected cargar(): void {
    if (this.sesion.usuario()?.rol !== 'CONSULTOR_GLOBAL') return;
    this.pedido?.unsubscribe();
    this.error.set('');
    this.cargando.set(true);
    let mensaje = 'No se pudieron obtener las instituciones.';
    this.pedido = this.servicio.listarClubes().pipe(
      tap((clubes) => { this.clubes.set(clubes); mensaje = 'No se pudieron obtener los socios.'; }),
      switchMap(() => this.servicio.listarSocios()),
      finalize(() => this.cargando.set(false)),
    ).subscribe({
      next: (socios) => this.socios.set(socios),
      error: () => this.error.set(mensaje),
    });
  }
}
