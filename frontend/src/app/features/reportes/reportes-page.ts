import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CampoFecha } from '../../ui/campo-fecha';
import { Subscription } from 'rxjs';
import { LucideCalendarDays, LucideChartNoAxesColumnIncreasing, LucideUsers, LucideWalletCards } from '@lucide/angular';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { ModuloClub, ReportesData } from '../../core/models/gestion.models';
import { ReporteService } from './reporte.service';

type EstadoSocioFiltro = 'TODOS' | 'ACTIVO' | 'INACTIVO';

@Component({
  selector: 'app-reportes-page',
  imports: [FormsModule, CampoFecha, LucideCalendarDays, LucideChartNoAxesColumnIncreasing, LucideUsers, LucideWalletCards],
  templateUrl: './reportes-page.html',
  styles: ':host { display: block; }',
})
export class ReportesPage {
  private readonly reporteService = inject(ReporteService);
  private readonly club = inject(ClubContextStore);
  private carga?: Subscription;

  protected readonly actividades = this.club.actividades;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly formatearImporte = formatearImporte;

  protected anio = new Date().getFullYear();
  protected desde = '';
  protected hasta = '';
  protected actividadId = 'TODAS';
  protected estadoSocio: EstadoSocioFiltro = 'TODOS';
  /** Filtro de estado con el que se pidió el reporte que se está mostrando. */
  private readonly estadoAplicado = signal<EstadoSocioFiltro>('TODOS');

  protected readonly reportes = signal<ReportesData | null>(null);
  protected readonly error = signal('');

  private readonly sociosActivosClub = computed(() => this.club.socios().filter((socio) => socio.estado === 'ACTIVO').length);
  private readonly sociosInactivosClub = computed(() => this.club.socios().filter((socio) => socio.estado === 'INACTIVO').length);
  protected readonly actividadesActivas = computed(() => this.actividades().filter((actividad) => actividad.estado === 'ACTIVA').length);
  protected readonly cupoTotal = computed(() => this.actividades().reduce((total, actividad) => total + (actividad.cupo ?? 0), 0));
  protected readonly inscriptosTotal = computed(() => this.actividades().reduce((total, actividad) => total + actividad.inscriptos, 0));

  protected readonly totalCobrado = computed(() =>
    this.reportes()?.pagosPorMes.reduce((total, mes) => total + mes.valor, 0) ?? 0
  );
  protected readonly sociosTotal = computed(() => this.reportes()?.sociosPorClub[0]?.socios ?? this.club.socios().length);
  protected readonly sociosActivos = computed(() => {
    const estado = this.estadoAplicado();
    return estado === 'INACTIVO' ? 0 : estado === 'ACTIVO' ? this.sociosTotal() : this.sociosActivosClub();
  });
  protected readonly sociosInactivos = computed(() => {
    const estado = this.estadoAplicado();
    return estado === 'ACTIVO' ? 0 : estado === 'INACTIVO' ? this.sociosTotal() : this.sociosInactivosClub();
  });
  protected readonly deuda = computed(() => {
    const reportes = this.reportes();
    const pendiente = reportes?.deudaPendiente ?? 0;
    const vencida = reportes?.deudaVencida ?? 0;
    return { pendiente, vencida, total: pendiente + vencida, cantidad: reportes?.cuotasConDeuda ?? 0 };
  });

  constructor() {
    // Cada vez que cambia el club activo se descarta lo mostrado y se vuelve a pedir.
    effect(() => {
      const clubId = this.club.clubActivoId();
      untracked(() => {
        this.reportes.set(null);
        this.cargar(clubId);
      });
    });
    inject(DestroyRef).onDestroy(() => this.carga?.unsubscribe());
  }

  protected moduloActivo(modulo: ModuloClub): boolean {
    return this.club.moduloActivo(modulo);
  }

  protected alturaPagos(valor: number): number {
    const pagos = this.reportes()?.pagosPorMes.map((item) => item.valor) ?? [];
    const max = Math.max(1, ...pagos);
    return valor <= 0 ? 0 : Math.max(8, Math.round((valor / max) * 100));
  }

  protected cambiarAnio(): void {
    const anio = Math.trunc(Number(this.anio));
    if (anio >= 2000 && anio <= 2100) {
      this.anio = anio;
      this.cargar(this.club.clubActivoId());
    }
  }

  protected aplicarFiltros(): void {
    if ((this.desde && !this.hasta) || (!this.desde && this.hasta)) {
      this.error.set('Completá ambas fechas del rango.');
      return;
    }
    this.cargar(this.club.clubActivoId());
  }

  private cargar(clubId: number | null): void {
    // Un pedido nuevo reemplaza al anterior: nunca se pisa con una respuesta vieja.
    this.carga?.unsubscribe();
    if (!clubId) {
      return;
    }
    this.error.set('');
    const estadoSocio = this.estadoSocio;
    this.carga = this.reporteService.cargar(clubId, this.anio, {
      desde: this.desde || undefined,
      hasta: this.hasta || undefined,
      actividadId: this.actividadId === 'TODAS' ? undefined : Number(this.actividadId),
      estadoSocio: estadoSocio === 'TODOS' ? undefined : estadoSocio,
    }).subscribe({
      next: (reportes) => {
        this.estadoAplicado.set(estadoSocio);
        this.reportes.set(reportes);
      },
      error: () => this.error.set('No se pudieron cargar los reportes.'),
    });
  }
}
