import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { filter } from 'rxjs';
import { LucideCalendarDays, LucideCirclePercent, LucideTriangleAlert, LucideWalletCards } from '@lucide/angular';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { CuotaResumenSocio, CuotaVista, MedioPago, PagoVista } from '../../core/models/gestion.models';
import { SociosStore } from '../socios/socios.store';
import { CuotaService } from './cuota.service';
import { CuotasStore } from './cuotas.store';
import { estadoMensualDeclarado, periodoActualHistorico } from './historial-declarado';
import { PagoService } from './pago.service';

function periodoActualIso(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
}

@Component({
  selector: 'app-cuotas-page',
  imports: [FormsModule, LucideCalendarDays, LucideCirclePercent, LucideTriangleAlert, LucideWalletCards],
  templateUrl: './cuotas-page.html',
  styles: ':host { display: block; }',
})
export class CuotasPage {
  private readonly cuotaService = inject(CuotaService);
  private readonly pagoService = inject(PagoService);
  private readonly club = inject(ClubContextStore);
  private readonly cuotasStore = inject(CuotasStore);

  protected readonly socios = this.club.socios;
  protected readonly dashboard = this.club.dashboard;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly deudaPorEstado = this.cuotasStore.deudaPorEstado;
  protected readonly porcentajeCobranza = this.cuotasStore.porcentajeCobranza;
  /** Búsqueda compartida con Socios, Inscripciones y Deudores. */
  protected readonly busqueda = inject(SociosStore).busqueda;
  protected readonly participante = this.cuotasStore.participante;
  protected readonly formatearImporte = formatearImporte;
  protected readonly estadoMensualDeclarado = estadoMensualDeclarado;
  protected readonly periodoActualHistorico = periodoActualHistorico();

  // Datos para generar o crear cuotas.
  protected periodo = periodoActualIso();
  protected importe = 6500;
  protected vencimiento = `${this.periodo}-10`;
  protected medioPago: MedioPago = 'EFECTIVO';

  protected readonly periodoFiltro = signal('TODOS');
  protected readonly estadoFiltro = signal('TODOS');
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly pagosPorCuota = signal<Partial<Record<number, PagoVista[]>>>({});
  protected readonly pagosAbiertosDe = signal<number | null>(null);
  /** Importe a registrar por cuota; si no se tocó, se propone el saldo pendiente. */
  protected pagoImportes: Record<number, number> = {};
  protected motivoAnulacion = '';

  protected readonly cuotasFiltradas = computed(() => {
    const socioId = this.participante();
    const busqueda = this.busqueda().trim().toLowerCase();
    const periodo = this.periodoFiltro();
    const estado = this.estadoFiltro();
    return this.club.cuotas().filter((cuota) => {
      const coincideSocio = socioId === 'TODOS' || String(cuota.socioId) === socioId;
      const coincidePeriodo = periodo === 'TODOS' || cuota.periodo === periodo || cuota.mes === periodo;
      const coincideEstado = estado === 'TODOS' || cuota.estado === estado;
      const texto = `${cuota.socioNombre} ${cuota.socioDni} ${cuota.mes} ${cuota.estado}`.toLowerCase();
      return coincideSocio && coincidePeriodo && coincideEstado && (!busqueda || texto.includes(busqueda));
    });
  });

  protected readonly periodosCuotas = computed(() =>
    Array.from(new Set(this.club.cuotas().map((cuota) => cuota.periodo ?? cuota.mes))).sort().reverse());

  protected readonly resumenSocios = computed(() => {
    const busqueda = this.busqueda().trim().toLowerCase();
    const cuotas = this.club.cuotas();
    return this.club.socios()
      .filter((socio) => !busqueda || `${socio.nombre} ${socio.apellido} ${socio.dni ?? ''} ${socio.telefono}`.toLowerCase().includes(busqueda))
      .map((socio): CuotaResumenSocio => {
        const cuotasSocio = cuotas.filter((cuota) => cuota.socioId === socio.id);
        const pendientes = cuotasSocio.filter((cuota) => cuota.estado !== 'PAGADA').length;
        const ultimaCuota = [...cuotasSocio].sort((a, b) => b.vencimiento.localeCompare(a.vencimiento))[0];
        return {
          socioId: socio.id,
          socioNombre: `${socio.nombre} ${socio.apellido}`,
          socioDni: socio.dni ?? '',
          estado: pendientes === 0 ? 'AL_DIA' : 'NO_AL_DIA',
          pendientes,
          ultimoMes: ultimaCuota?.mes ?? 'Sin cuotas',
        };
      });
  });

  // Declaraciones históricas (CSV): no tienen importe ni vencimiento y nunca suman a la deuda.
  protected readonly resumenHistoricoPorSocio = computed(() => {
    const mapa = new Map<number, { pagadas: number; pendientes: number; ultimoPeriodo: string | null }>();
    for (const registro of this.club.historialIntegral()) {
      const actual = mapa.get(registro.socioId) ?? { pagadas: 0, pendientes: 0, ultimoPeriodo: null };
      if (registro.estado === 'PAGADO') actual.pagadas++;
      if (registro.estado === 'PENDIENTE') actual.pendientes++;
      if (actual.ultimoPeriodo === null || registro.periodo > actual.ultimoPeriodo) actual.ultimoPeriodo = registro.periodo;
      mapa.set(registro.socioId, actual);
    }
    return mapa;
  });

  protected readonly historialFiltrado = computed(() => {
    const socioId = this.participante();
    const busqueda = this.busqueda().trim().toLowerCase();
    return this.club.historialIntegral()
      .filter((registro) => socioId === 'TODOS' || String(registro.socioId) === socioId)
      .filter((registro) => !busqueda || `${registro.socio} ${registro.dni} ${registro.periodo} ${registro.estado}`.toLowerCase().includes(busqueda))
      .sort((a, b) => b.periodo.localeCompare(a.periodo) || a.socio.localeCompare(b.socio));
  });

  constructor() {
    // Lo que queda abierto o a medio cargar es del club anterior.
    effect(() => {
      this.club.clubActivoId();
      untracked(() => {
        this.mensaje.set('');
        this.error.set('');
        this.pagosPorCuota.set({});
        this.pagosAbiertosDe.set(null);
        this.pagoImportes = {};
        this.motivoAnulacion = '';
      });
    });
  }

  protected puedeOperarClubActual(): boolean {
    return this.club.puedeOperarClubActual();
  }

  protected actualizarVencimiento(periodo: string): void {
    if (/^\d{4}-\d{2}$/.test(periodo)) {
      this.vencimiento = `${periodo}-10`;
    }
  }

  protected periodosHistoricosSinPago(socioId: number): { anteriores: number; actual: number; futuros: number } {
    const actual = this.periodoActualHistorico;
    const registros = this.club.historialIntegral().filter((item) => item.socioId === socioId && item.estado === 'PENDIENTE');
    return {
      anteriores: registros.filter((item) => item.periodo < actual).length,
      actual: registros.filter((item) => item.periodo === actual).length,
      futuros: registros.filter((item) => item.periodo > actual).length,
    };
  }

  protected estadoCuotaVisible(cuota: CuotaVista): string {
    return cuota.estado === 'PAGADA' ? 'Al día' : 'No al día';
  }

  protected importePago(cuota: CuotaVista): number {
    return this.pagoImportes[cuota.id] ?? cuota.saldoPendiente;
  }

  protected verMeses(socioId: number): void {
    this.cuotasStore.verCuotasDe(socioId);
  }

  protected registrarPago(cuota: CuotaVista): void {
    const clubId = this.club.clubActivoId();
    const importe = Number(this.importePago(cuota));
    if (!clubId) {
      return;
    }
    this.limpiarAvisos();
    if (!Number.isFinite(importe) || importe <= 0) {
      this.error.set('Ingresá un importe de pago mayor a cero.');
      return;
    }
    if (importe > cuota.saldoPendiente) {
      this.error.set('El pago no puede superar el saldo pendiente.');
      return;
    }
    this.pagoService.registrar(clubId, cuota.id, importe, this.medioPago).subscribe({
      next: () => {
        this.mensaje.set(importe < cuota.saldoPendiente ? 'Pago parcial registrado correctamente.' : 'Pago completo registrado correctamente.');
        delete this.pagoImportes[cuota.id];
        this.club.recargar({ tipo: 'cuotas' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo registrar el pago.'),
    });
  }

  protected generarMes(): void {
    const clubId = this.club.clubActivoId();
    this.limpiarAvisos();
    if (!clubId || !this.periodo || this.importe <= 0 || !this.vencimiento) {
      this.error.set('Completá período, importe y vencimiento.');
      return;
    }
    this.cuotaService.generar(clubId, { periodo: this.periodo, importe: this.importe, vencimiento: this.vencimiento }).subscribe({
      next: (resultado) => {
        this.mensaje.set(`Generación completa: ${resultado.creadas} creadas y ${resultado.omitidas} omitidas.`);
        this.club.recargar({ tipo: 'cuotas' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudieron generar las cuotas.'),
    });
  }

  protected crearIndividual(): void {
    const clubId = this.club.clubActivoId();
    const socioId = Number(this.participante());
    this.limpiarAvisos();
    if (!clubId || this.participante() === 'TODOS' || !Number.isFinite(socioId)) {
      this.error.set('Seleccioná un participante para crear una cuota individual.');
      return;
    }
    this.cuotaService.crear(clubId, { socioId, periodo: this.periodo, importe: this.importe, vencimiento: this.vencimiento }).subscribe({
      next: () => {
        this.mensaje.set('Cuota individual creada correctamente.');
        this.club.recargar({ tipo: 'cuotas' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo crear la cuota.'),
    });
  }

  protected verHistorialPagos(cuota: CuotaVista): void {
    if (this.pagosAbiertosDe() === cuota.id) {
      this.pagosAbiertosDe.set(null);
      return;
    }
    const clubId = this.club.clubActivoId();
    if (!clubId) {
      return;
    }
    this.pagoService.listar(clubId, cuota.id).pipe(filter(() => this.club.clubActivoId() === clubId)).subscribe({
      next: (pagos) => {
        this.pagosPorCuota.update((actual) => ({ ...actual, [cuota.id]: pagos }));
        this.pagosAbiertosDe.set(cuota.id);
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo cargar el historial de pagos.'),
    });
  }

  protected anularPago(cuota: CuotaVista, pago: PagoVista): void {
    const clubId = this.club.clubActivoId();
    const motivo = this.motivoAnulacion.trim();
    this.limpiarAvisos();
    if (!clubId || !motivo) {
      this.error.set('Indicá el motivo de anulación.');
      return;
    }
    this.pagoService.anular(clubId, cuota.id, pago.id, motivo).subscribe({
      next: () => {
        this.motivoAnulacion = '';
        this.mensaje.set('Pago anulado; la cuota volvió a estado pendiente o vencido.');
        this.pagosAbiertosDe.set(null);
        this.club.recargar({ tipo: 'cuotas' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo anular el pago.'),
    });
  }

  private limpiarAvisos(): void {
    this.mensaje.set('');
    this.error.set('');
  }
}
