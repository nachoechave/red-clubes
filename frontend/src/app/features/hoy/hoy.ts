import { Component, computed, input, output, signal } from '@angular/core';
import { AtajoHoy, GrupoHoy, IndicadorHoy, MovimientoHoy, PendienteHoy, avisoDelGrupo, fechaDeHoy, inicialesDelClub } from './hoy.logic';

/**
 * Pantalla de inicio de quien opera un club: la próxima clase, lo que hay que resolver,
 * los indicadores del período y la agenda del día (ver DESIGN.md).
 */
@Component({
  selector: 'app-hoy',
  templateUrl: './hoy.html',
  styleUrl: './hoy.css',
})
export class HoyComponent {
  readonly clubNombre = input.required<string>();
  readonly logoUrl = input<string | null>(null);
  readonly ahora = input<Date>(new Date());
  readonly atajos = input<AtajoHoy[]>([]);
  readonly pendientes = input<PendienteHoy[]>([]);
  readonly grupos = input<GrupoHoy[]>([]);
  readonly indicadores = input<IndicadorHoy[]>([]);
  readonly movimientos = input<MovimientoHoy[]>([]);
  readonly mostrarPrograma = input(true);
  readonly cargando = input(false);
  readonly error = input('');

  readonly navegar = output<string>();
  readonly buscar = output<string>();
  readonly abrirGrupo = output<GrupoHoy>();
  readonly reintentar = output<void>();

  protected readonly consulta = signal('');
  protected readonly iniciales = computed(() => inicialesDelClub(this.clubNombre()));
  protected readonly fecha = computed(() => fechaDeHoy(this.ahora()));
  protected readonly etiquetas = { pasado: 'Terminó', ahora: 'En curso', despues: 'Más tarde' } as const;

  /** La clase en curso o, si no hay, la próxima del día. */
  protected readonly destacado = computed(() =>
    this.grupos().find((grupo) => grupo.estado === 'ahora') ?? this.grupos().find((grupo) => grupo.estado === 'despues') ?? null);
  protected readonly avisoDestacado = computed(() => {
    const grupo = this.destacado();
    return grupo ? avisoDelGrupo(grupo, this.ahora()) : '';
  });

  /** Las solicitudes esperan una revisión; lo demás es plata que falta cobrar. */
  protected tonoPendiente(pendiente: PendienteHoy): 'aviso' | 'alerta' {
    return pendiente.id === 'solicitudes' ? 'aviso' : 'alerta';
  }

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const texto = this.consulta().trim();
    if (texto) this.buscar.emit(texto);
  }
}
