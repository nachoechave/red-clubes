import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { ImportacionDeudaHistoricaVista } from '../../core/models/gestion.models';
import { SociosStore } from '../socios/socios.store';
import { CuotaService } from './cuota.service';
import { CuotasStore } from './cuotas.store';

const CSV_MAXIMO = 1_000_000;

@Component({
  selector: 'app-deudores-page',
  imports: [FormsModule],
  templateUrl: './deudores-page.html',
  styles: ':host { display: block; }',
})
export class DeudoresPage {
  private readonly router = inject(Router);
  private readonly cuotaService = inject(CuotaService);
  private readonly club = inject(ClubContextStore);
  private readonly cuotasStore = inject(CuotasStore);

  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly formatearImporte = formatearImporte;
  /** Búsqueda compartida con Socios y Cuotas. Solo filtra la tabla; los indicadores son del club entero. */
  protected readonly busqueda = inject(SociosStore).busqueda;
  protected readonly deudores = this.cuotasStore.deudores;
  protected readonly deudaTotal = this.cuotasStore.deudaTotalDeudores;
  protected readonly cuotasVencidas = this.cuotasStore.cuotasVencidas;
  protected readonly sociosAlDia = computed(() => this.club.estadoCuentaSocios().filter((estado) => estado.alDia).length);
  protected readonly deudoresFiltrados = computed(() => {
    const busqueda = this.busqueda().trim().toLowerCase();
    return this.deudores().filter((estado) =>
      !busqueda || `${estado.socioNombre} ${estado.socioDni} ${estado.numeroSocio ?? ''}`.toLowerCase().includes(busqueda));
  });

  protected readonly error = signal('');
  protected readonly archivo = signal<File | null>(null);
  protected readonly resultado = signal<ImportacionDeudaHistoricaVista | null>(null);
  protected readonly importando = signal(false);

  constructor() {
    // Un archivo elegido para un club no se importa en otro.
    effect(() => {
      this.club.clubActivoId();
      untracked(() => {
        this.error.set('');
        this.archivo.set(null);
        this.resultado.set(null);
      });
    });
  }

  protected verCuotas(socioId: number): void {
    this.cuotasStore.verCuotasDe(socioId);
    void this.router.navigateByUrl('/cuotas');
  }

  protected seleccionarArchivo(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.resultado.set(null);
    this.archivo.set(null);
    if (!archivo) {
      return;
    }
    const problema = !archivo.name.toLowerCase().endsWith('.csv') ? 'Seleccioná un archivo CSV.'
      : archivo.size > CSV_MAXIMO ? 'El archivo no puede superar 1 MB.' : '';
    this.error.set(problema);
    if (problema) {
      input.value = '';
      return;
    }
    this.archivo.set(archivo);
  }

  protected importar(): void {
    const clubId = this.club.clubActivoId();
    const archivo = this.archivo();
    if (!clubId || !archivo || this.importando()) {
      return;
    }
    this.error.set('');
    this.resultado.set(null);
    this.importando.set(true);
    this.cuotaService.importarHistorica(clubId, archivo)
      .pipe(finalize(() => this.importando.set(false)))
      .subscribe({
        next: (resultado) => {
          this.resultado.set(resultado);
          if (resultado.valida) {
            this.archivo.set(null);
            this.club.recargar({ tipo: 'cuotas' });
          }
        },
        error: (error) => this.error.set(error.error?.message ?? 'No se pudo importar la deuda histórica.'),
      });
  }

  protected descargarPlantilla(): void {
    const contenido = '﻿dni;periodo;importe;vencimiento\r\n12345678;2026-01;6500,00;2026-01-10\r\n';
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'plantilla-deuda-historica.csv';
    enlace.click();
    URL.revokeObjectURL(url);
  }
}
