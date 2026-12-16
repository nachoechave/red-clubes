import { Injectable, computed, inject, signal } from '@angular/core';
import { ClubContextStore } from '../../core/club/club-context.store';

/**
 * Estado de cobranza que comparten Cuotas, Deudores y el dashboard.
 * Los totales no dependen de lo que se escriba en las búsquedas.
 */
@Injectable({ providedIn: 'root' })
export class CuotasStore {
  private readonly club = inject(ClubContextStore);

  /** Participante cuyas cuotas se ven en detalle ('TODOS' = resumen de todos). Deudores lo fija con "Ver cuotas". */
  readonly participante = signal('TODOS');

  readonly deudaPorEstado = computed(() => {
    const cuotas = this.club.cuotas();
    const saldo = (estado: string) => cuotas.filter((cuota) => cuota.estado === estado).reduce((total, cuota) => total + cuota.saldoPendiente, 0);
    return { pendiente: saldo('PENDIENTE'), vencida: saldo('VENCIDA') };
  });

  /** Cobrado sobre lo cobrado más lo adeudado, en porcentaje. */
  readonly porcentajeCobranza = computed(() => {
    const cobrado = this.club.dashboard()?.totalCobrado ?? 0;
    const total = cobrado + this.deudaPorEstado().pendiente + this.deudaPorEstado().vencida;
    return total > 0 ? Math.round((cobrado / total) * 100) : 0;
  });

  /** Participantes que no están al día, de mayor a menor deuda. */
  readonly deudores = computed(() => this.club.estadoCuentaSocios()
    .filter((estado) => !estado.alDia)
    .sort((a, b) => b.deudaTotal - a.deudaTotal));

  readonly cuotasVencidas = computed(() => this.club.estadoCuentaSocios().reduce((total, estado) => total + estado.cuotasVencidas, 0));

  readonly deudaTotalDeudores = computed(() => this.deudores().reduce((total, estado) => total + estado.deudaTotal, 0));

  verCuotasDe(socioId: number): void {
    this.participante.set(String(socioId));
  }
}
