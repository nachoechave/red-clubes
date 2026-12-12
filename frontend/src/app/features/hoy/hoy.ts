import { Component, computed, input, output, signal } from '@angular/core';
import { AtajoHoy, GrupoHoy, PendienteHoy, inicialesDelClub } from './hoy.logic';

@Component({
  selector: 'app-hoy',
  templateUrl: './hoy.html',
  styleUrl: './hoy.css',
})
export class HoyComponent {
  readonly clubNombre = input.required<string>();
  readonly logoUrl = input<string | null>(null);
  readonly atajos = input<AtajoHoy[]>([]);
  readonly pendientes = input<PendienteHoy[]>([]);
  readonly grupos = input<GrupoHoy[]>([]);
  readonly mostrarPrograma = input(true);
  readonly cargando = input(false);
  readonly error = input('');

  readonly navegar = output<string>();
  readonly buscar = output<string>();
  readonly abrirGrupo = output<GrupoHoy>();
  readonly reintentar = output<void>();

  protected readonly consulta = signal('');
  protected readonly iniciales = computed(() => inicialesDelClub(this.clubNombre()));
  protected readonly etiquetas = { pasado: 'Terminó', ahora: 'Ahora', despues: 'Después' } as const;

  protected enviar(evento: Event): void {
    evento.preventDefault();
    const texto = this.consulta().trim();
    if (texto) this.buscar.emit(texto);
  }
}
