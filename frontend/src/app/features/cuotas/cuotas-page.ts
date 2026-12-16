import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CampoFecha } from '../../ui/campo-fecha';
import { CampoMes } from '../../ui/campo-mes';
import { filter } from 'rxjs';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { CuotaVista, MedioPago, PagoVista } from '../../core/models/gestion.models';
import { POR_PAGINA, cuotaAdeudada, dniConPuntos, singular, totalPaginas } from '../socios/socios.logic';
import { SociosStore } from '../socios/socios.store';
import { CuotaService } from './cuota.service';
import { CuotasStore } from './cuotas.store';
import {
  EstadoVisible, VistaCuotas, coincideVista, estadoDeCuota, mensajeGeneracion, periodoPorDefecto, periodoSiguiente, resumenCobranza,
  textoPeriodo, vencimientoSugerido,
} from './cuotas.logic';
import { estadoMensualDeclarado, periodoActualHistorico } from './historial-declarado';
import { PagoService } from './pago.service';

function periodoActualIso(): string {
  const hoy = new Date();
  return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
}

const periodoDe = (cuota: CuotaVista) => cuota.periodo ?? cuota.mes;

@Component({
  selector: 'app-cuotas-page',
  imports: [FormsModule, CampoFecha, CampoMes],
  templateUrl: './cuotas-page.html',
  styleUrls: ['../../ui/pantalla.css', './cuotas-page.css'],
})
export class CuotasPage {
  private readonly cuotaService = inject(CuotaService);
  private readonly pagoService = inject(PagoService);
  private readonly club = inject(ClubContextStore);
  private readonly cuotasStore = inject(CuotasStore);

  protected readonly socios = this.club.socios;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly participanteLabel = computed(() => singular(this.participantesLabel()));
  protected readonly participanteTitulo = computed(() => this.participanteLabel().replace(/^./, (letra) => letra.toUpperCase()));
  /** Búsqueda compartida con Socios, Inscripciones y Deudores. */
  protected readonly busqueda = inject(SociosStore).busqueda;
  protected readonly participante = this.cuotasStore.participante;
  protected readonly formatearImporte = formatearImporte;
  protected readonly estadoMensualDeclarado = estadoMensualDeclarado;
  protected readonly periodoActualHistorico = periodoActualHistorico();
  protected readonly textoPeriodo = textoPeriodo;
  protected readonly dniConPuntos = dniConPuntos;

  // Datos para generar o crear cuotas.
  protected periodo = periodoActualIso();
  protected importe = 6500;
  protected vencimiento = vencimientoSugerido(this.periodo);
  protected medioPago: MedioPago = 'EFECTIVO';

  /** '' = el período por defecto (el mes en curso, si tiene cuotas). */
  protected readonly periodoFiltro = signal('');
  protected readonly vista = signal<VistaCuotas>('TODAS');
  protected readonly mensaje = signal('');
  protected readonly error = signal('');
  protected readonly pagosPorCuota = signal<Partial<Record<number, PagoVista[]>>>({});
  /** La cuota con el panel abierto debajo: para cobrarla o para ver sus pagos. */
  protected readonly abierta = signal<{ id: number; modo: 'cobrar' | 'pagos' } | null>(null);
  protected readonly mostrarGenerar = signal(false);
  protected readonly pagina = signal(1);
  /** Importe a registrar por cuota; si no se tocó, se propone el saldo pendiente. */
  protected pagoImportes: Record<number, number> = {};
  protected motivoAnulacion = '';

  protected readonly periodosCuotas = computed(() =>
    Array.from(new Set(this.club.cuotas().map(periodoDe))).sort().reverse());

  protected readonly periodoElegido = computed(() => this.periodoFiltro() || periodoPorDefecto(this.periodosCuotas()));

  protected readonly nombreParticipante = computed(() => {
    const id = this.participante();
    const socio = id === 'TODOS' ? undefined : this.club.socios().find((item) => String(item.id) === id);
    return socio ? `${socio.nombre} ${socio.apellido}` : null;
  });

  /** Las cuotas del período y del participante elegidos: de acá salen el resumen y los conteos. */
  protected readonly delPeriodo = computed(() => {
    const periodo = this.periodoElegido();
    const socioId = this.participante();
    return this.club.cuotas().filter((cuota) =>
      (periodo === 'TODOS' || periodoDe(cuota) === periodo)
      && (socioId === 'TODOS' || String(cuota.socioId) === socioId));
  });

  protected readonly resumen = computed(() => resumenCobranza(this.delPeriodo()));

  protected readonly conteoVistas = computed(() => {
    const cuotas = this.delPeriodo();
    const contar = (vista: VistaCuotas) => cuotas.filter((cuota) => coincideVista(cuota, vista)).length;
    return { TODAS: cuotas.length, SIN_PAGAR: contar('SIN_PAGAR'), VENCIDAS: contar('VENCIDAS'), PAGADAS: contar('PAGADAS'), ANULADAS: contar('ANULADAS') };
  });

  protected readonly cuotasFiltradas = computed(() => {
    const busqueda = this.busqueda().trim().toLowerCase();
    const sinPuntos = busqueda.replace(/\./g, '');
    const vista = this.vista();
    return this.delPeriodo()
      .filter((cuota) => coincideVista(cuota, vista))
      .filter((cuota) => {
        const texto = `${cuota.socioNombre} ${cuota.socioDni} ${cuota.mes}`.toLowerCase();
        return !busqueda || texto.includes(busqueda) || texto.includes(sinPuntos);
      })
      .sort((a, b) => a.socioNombre.localeCompare(b.socioNombre) || periodoDe(a).localeCompare(periodoDe(b)));
  });

  protected readonly paginas = computed(() => totalPaginas(this.cuotasFiltradas().length));
  protected readonly paginaActual = computed(() => Math.min(this.pagina(), this.paginas()));
  protected readonly visibles = computed(() => {
    const desde = (this.paginaActual() - 1) * POR_PAGINA;
    return this.cuotasFiltradas().slice(desde, desde + POR_PAGINA);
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
        this.abierta.set(null);
        this.mostrarGenerar.set(false);
        this.periodoFiltro.set('');
        this.pagoImportes = {};
        this.motivoAnulacion = '';
      });
    });
    // Con otro filtro, la tabla vuelve a la primera página.
    effect(() => {
      this.cuotasFiltradas();
      untracked(() => this.pagina.set(1));
    });
  }

  protected estado(cuota: CuotaVista): EstadoVisible {
    return estadoDeCuota(cuota);
  }

  protected adeudada(cuota: CuotaVista): boolean {
    return cuotaAdeudada(cuota);
  }

  protected iniciales(nombre: string): string {
    const partes = nombre.trim().split(/\s+/);
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase();
  }

  protected periodoDeCuota(cuota: CuotaVista): string {
    const periodo = periodoDe(cuota);
    const texto = textoPeriodo(periodo);
    // Con un período elegido, el año sobra.
    return this.periodoElegido() === 'TODOS' ? texto : texto.replace(/ \d{4}$/, '');
  }

  protected medioTexto(medio: string): string {
    const textos: Record<string, string> = {
      EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', TARJETA: 'Tarjeta', OTRO: 'Otro', MIGRACION: 'Migración', NET_PAGOS: 'Net Pagos',
    };
    return textos[medio] ?? medio;
  }

  protected elegirVista(vista: VistaCuotas): void {
    this.vista.set(vista);
  }

  protected quitarParticipante(): void {
    this.participante.set('TODOS');
  }

  protected irAPagina(pagina: number): void {
    this.pagina.set(Math.max(1, Math.min(pagina, this.paginas())));
  }

  protected cobrar(cuota: CuotaVista): void {
    this.limpiarAvisos();
    const yaAbierta = this.abierta();
    this.abierta.set(yaAbierta?.id === cuota.id && yaAbierta.modo === 'cobrar' ? null : { id: cuota.id, modo: 'cobrar' });
  }

  protected cerrarPanel(): void {
    this.abierta.set(null);
  }

  protected abrirGenerar(): void {
    this.limpiarAvisos();
    if (!this.mostrarGenerar()) {
      // Si el mes en curso ya tiene cuotas, se propone el siguiente.
      const actual = periodoActualIso();
      this.periodo = this.periodosCuotas().includes(actual) ? periodoSiguiente(actual) : actual;
      this.actualizarVencimiento(this.periodo);
    }
    this.mostrarGenerar.update((abierto) => !abierto);
  }

  protected puedeOperarClubActual(): boolean {
    return this.club.puedeOperarClubActual();
  }

  protected actualizarVencimiento(periodo: string): void {
    if (/^\d{4}-\d{2}$/.test(periodo)) {
      this.vencimiento = vencimientoSugerido(periodo);
    }
  }

  protected importePago(cuota: CuotaVista): number {
    return this.pagoImportes[cuota.id] ?? cuota.saldoPendiente;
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
        this.abierta.set(null);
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
        this.mensaje.set(mensajeGeneracion(resultado.creadas, resultado.omitidas, textoPeriodo(this.periodo)));
        this.mostrarGenerar.set(false);
        this.periodoFiltro.set(this.periodo);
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
        this.mensaje.set(`Cuota de ${textoPeriodo(this.periodo)} creada para ${this.nombreParticipante() ?? 'el participante'}.`);
        this.mostrarGenerar.set(false);
        this.periodoFiltro.set(this.periodo);
        this.club.recargar({ tipo: 'cuotas' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo crear la cuota.'),
    });
  }

  protected verHistorialPagos(cuota: CuotaVista): void {
    const yaAbierta = this.abierta();
    if (yaAbierta?.id === cuota.id && yaAbierta.modo === 'pagos') {
      this.abierta.set(null);
      return;
    }
    const clubId = this.club.clubActivoId();
    if (!clubId) {
      return;
    }
    this.pagoService.listar(clubId, cuota.id).pipe(filter(() => this.club.clubActivoId() === clubId)).subscribe({
      next: (pagos) => {
        this.pagosPorCuota.update((actual) => ({ ...actual, [cuota.id]: pagos }));
        this.abierta.set({ id: cuota.id, modo: 'pagos' });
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
        this.abierta.set(null);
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
