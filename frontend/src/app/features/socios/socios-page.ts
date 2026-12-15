import { Component, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { LucideTriangleAlert, LucideUserPlus, LucideUsers } from '@lucide/angular';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { EstadoSocio, ImportacionSociosVista, ModuloClub, SocioVista } from '../../core/models/gestion.models';
import { estadoMensualDeclarado } from '../cuotas/historial-declarado';
import { InscripcionService } from '../inscripciones/inscripcion.service';
import { ImportacionIntegralResultado, SocioService } from './socio.service';
import { SociosStore } from './socios.store';
import {
  crearSocioVacio, payloadSocio, socioAltaTexto, socioEdadTexto, socioIniciales, socioNacimientoTexto, socioNumero,
} from './socio-texto';

const CSV_MAXIMO = 1_000_000;

@Component({
  selector: 'app-socios-page',
  imports: [FormsModule, LucideTriangleAlert, LucideUserPlus, LucideUsers],
  templateUrl: './socios-page.html',
  styles: ':host { display: block; }',
})
export class SociosPage {
  private readonly router = inject(Router);
  private readonly socioService = inject(SocioService);
  private readonly inscripcionService = inject(InscripcionService);
  private readonly club = inject(ClubContextStore);
  protected readonly sociosStore = inject(SociosStore);

  protected readonly socios = this.club.socios;
  protected readonly actividades = this.club.actividades;
  protected readonly dashboard = this.club.dashboard;
  protected readonly sociosMorosos = this.club.sociosMorosos;
  protected readonly historialIntegral = this.club.historialIntegral;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly sociosRecientes = computed(() => this.club.dashboard()?.sociosRecientes ?? []);

  // Filtros compartidos con otras pantallas (ver SociosStore).
  protected readonly busqueda = this.sociosStore.busqueda;
  protected readonly apellidoFiltro = this.sociosStore.apellidoFiltro;
  protected readonly estadoFiltro = this.sociosStore.estadoFiltro;
  protected readonly actividadFiltro = this.sociosStore.actividadFiltro;
  protected readonly edadFiltro = this.sociosStore.edadFiltro;
  protected readonly filtrados = this.sociosStore.filtrados;
  protected readonly nombresDeGrupo = this.sociosStore.nombresDeGrupo;
  protected readonly preview = this.sociosStore.preview;

  protected readonly formatearImporte = formatearImporte;
  protected readonly iniciales = socioIniciales;
  protected readonly edadTexto = socioEdadTexto;
  protected readonly nacimientoTexto = socioNacimientoTexto;
  protected readonly numero = socioNumero;
  protected readonly altaTexto = socioAltaTexto;
  protected readonly estadoMensualDeclarado = estadoMensualDeclarado;

  protected readonly error = signal('');
  /** El error propio de la pantalla o, si no hay, el de la última carga de datos del club. */
  protected readonly mensajeError = computed(() => this.error() || this.club.errorCarga());
  protected readonly socioEditando = signal<SocioVista | null>(null);
  protected socioForm: SocioVista = crearSocioVacio(null);

  protected readonly mostrarHistorialIntegral = signal(false);
  protected readonly archivoIntegral = signal<File | null>(null);
  protected readonly anioIntegral = signal(2026);
  protected readonly resultadoIntegral = signal<ImportacionIntegralResultado | null>(null);
  protected readonly importacionIntegralCargando = signal(false);
  protected readonly archivoSociosImportacion = signal<File | null>(null);
  protected readonly importacionSocios = signal<ImportacionSociosVista | null>(null);
  protected readonly importacionSociosCargando = signal(false);

  constructor() {
    // Al cambiar de club se cierra la edición y se descartan las importaciones a medio hacer:
    // un CSV validado para un club no debe poder confirmarse en otro.
    effect(() => {
      this.club.clubActivoId();
      untracked(() => {
        this.cerrarEdicion();
        this.error.set('');
        this.mostrarHistorialIntegral.set(false);
        this.archivoIntegral.set(null);
        this.resultadoIntegral.set(null);
        this.archivoSociosImportacion.set(null);
        this.importacionSocios.set(null);
      });
    });
  }

  @HostListener('document:keydown.escape')
  protected cerrarConEscape(): void {
    if (this.socioEditando()) {
      this.cerrarEdicion();
    }
  }

  protected moduloActivo(modulo: ModuloClub): boolean {
    return this.club.moduloActivo(modulo);
  }

  protected puedeOperarClubActual(): boolean {
    return this.club.puedeOperarClubActual();
  }

  protected nuevoParticipante(): void {
    void this.router.navigateByUrl('/socios/nuevo');
  }

  protected seleccionar(socio: SocioVista): void {
    this.sociosStore.seleccionar(socio);
  }

  protected grupos(socio: SocioVista) {
    return this.sociosStore.gruposDe(socio);
  }

  protected cuotaResumen(socio: SocioVista): { estado: string; importe: number } {
    if (!this.club.cuotasCargadas()) {
      return { estado: 'Cargando', importe: 0 };
    }
    const pendiente = this.club.cuotas().find((cuota) => cuota.socioId === socio.id && cuota.estado !== 'PAGADA');
    return { estado: pendiente ? 'Moroso' : 'Al día', importe: pendiente?.saldoPendiente ?? 0 };
  }

  protected grupoMarcado(actividadId: number): boolean {
    return this.sociosStore.gruposMarcados().includes(actividadId);
  }

  protected marcarGrupo(actividadId: number, marcado: boolean): void {
    this.sociosStore.marcarGrupo(actividadId, marcado);
  }

  protected guardarGrupos(socio: SocioVista): void {
    const clubId = this.club.clubActivoId();
    if (!clubId) {
      return;
    }
    this.error.set('');
    this.inscripcionService.actualizarGrupos(clubId, socio.id, this.sociosStore.gruposMarcados()).subscribe({
      next: (actividades) => {
        this.sociosStore.guardarGruposDe(socio.id, actividades);
        // Cambian los inscriptos de cada grupo.
        this.club.recargar({ tipo: 'grupos' });
      },
      error: () => this.error.set('No se pudieron guardar los grupos del participante.'),
    });
  }

  protected editar(socio: SocioVista): void {
    this.error.set('');
    this.socioEditando.set(socio);
    this.socioForm = { ...socio };
  }

  protected cerrarEdicion(): void {
    this.socioEditando.set(null);
    this.socioForm = crearSocioVacio(null);
  }

  protected guardarEdicion(): void {
    const clubId = this.club.clubActivoId();
    const editando = this.socioEditando();
    if (!clubId || !editando) {
      return;
    }
    this.error.set('');
    if (!this.socioForm.nombre.trim() || !this.socioForm.apellido.trim() || !this.socioForm.dni.trim()) {
      this.error.set('Completá nombre, apellido y DNI para guardar los cambios.');
      return;
    }
    this.socioService.actualizar(clubId, editando.id, payloadSocio(this.socioForm)).subscribe({
      next: (socioActualizado) => {
        this.cerrarEdicion();
        this.recargarTodo(socioActualizado.id);
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo guardar el participante.'),
    });
  }

  protected alternarEstado(socio: SocioVista): void {
    const clubId = this.club.clubActivoId();
    if (!clubId) {
      return;
    }
    this.error.set('');
    const actualizado = { ...socio, estado: (socio.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO') as EstadoSocio };
    this.socioService.desactivar(clubId, socio.id, actualizado).subscribe({
      next: () => this.recargarTodo(),
      error: () => this.error.set('No se pudo cambiar el estado del participante.'),
    });
  }

  protected consultarHistorialIntegral(): void {
    const clubId = this.club.clubActivoId();
    if (!clubId) return;
    this.socioService.listarHistorialIntegral(clubId).subscribe({
      next: (valores) => {
        if (this.club.clubActivoId() !== clubId) return;
        this.club.historialIntegral.set(valores);
        this.mostrarHistorialIntegral.set(true);
      },
      error: () => this.error.set('No se pudo consultar el historial de cuotas.'),
    });
  }

  protected cambiarAnioIntegral(anio: number): void {
    this.anioIntegral.set(+anio);
    this.resultadoIntegral.set(null);
  }

  protected seleccionarArchivoIntegral(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.resultadoIntegral.set(null);
    this.archivoIntegral.set(file && file.name.toLowerCase().endsWith('.csv') && file.size <= CSV_MAXIMO ? file : null);
    this.error.set(file && !this.archivoIntegral() ? 'Seleccioná un CSV de hasta 1 MB.' : '');
  }

  protected ejecutarIntegral(confirmar = false): void {
    const clubId = this.club.clubActivoId();
    const archivo = this.archivoIntegral();
    if (!clubId || !archivo || this.importacionIntegralCargando()) return;
    if (confirmar && !this.resultadoIntegral()?.valida) return;
    this.error.set('');
    this.importacionIntegralCargando.set(true);
    this.socioService.importarIntegral(clubId, archivo, this.anioIntegral(), confirmar)
      .pipe(finalize(() => this.importacionIntegralCargando.set(false)))
      .subscribe({
        next: (resultado) => {
          this.resultadoIntegral.set(resultado);
          if (resultado.ejecutada) {
            this.archivoIntegral.set(null);
            this.recargarTodo();
          }
        },
        error: (error) => this.error.set(error.error?.message ?? 'No se pudo procesar la importación integral.'),
      });
  }

  protected seleccionarArchivoSocios(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.importacionSocios.set(null);
    this.archivoSociosImportacion.set(null);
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
    this.archivoSociosImportacion.set(archivo);
  }

  protected importarSocios(): void {
    const clubId = this.club.clubActivoId();
    const archivo = this.archivoSociosImportacion();
    if (!clubId || !archivo || this.importacionSociosCargando()) {
      return;
    }
    this.error.set('');
    this.importacionSociosCargando.set(true);
    this.socioService.importar(clubId, archivo)
      .pipe(finalize(() => this.importacionSociosCargando.set(false)))
      .subscribe({
        next: (resultado) => {
          this.importacionSocios.set(resultado);
          if (resultado.valida) {
            this.archivoSociosImportacion.set(null);
            this.recargarTodo();
          }
        },
        error: (error) => this.error.set(error.error?.message ?? 'No se pudieron importar los participantes.'),
      });
  }

  protected descargarPlantillaIntegral(): void {
    const meses = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
    const columnas = ['nombre', 'apellido', 'dni', 'numero_socio', 'telefono', 'email', 'fecha_nacimiento', 'fecha_alta', 'direccion', 'estado', ...meses];
    const ejemplo = ['Ana', 'Perez', '12345678', '25', '', '', '', '', '', 'ACTIVO', 'Pagó', 'No pagó', ...Array(10).fill('')];
    descargarCsv('plantilla-socios-cuotas-historicas.csv', [columnas, ejemplo]);
  }

  protected descargarPlantillaSocios(): void {
    descargarCsv('plantilla-importacion-socios.csv', [
      ['nombre', 'apellido', 'dni', 'numero_socio', 'telefono', 'email', 'fecha_nacimiento', 'fecha_alta', 'direccion', 'estado'],
      ['Ana', 'Perez', '12345678', '25', '2215551234', 'ana@example.com', '1980-05-10', '2020-01-15', 'Calle 1 123', 'ACTIVO'],
    ]);
  }

  /** Pide al shell que vuelva a cargar los datos del club (participantes, grupos, cuotas). */
  private recargarTodo(socioSeleccionadoId?: number): void {
    this.mostrarHistorialIntegral.set(false);
    this.club.recargar({ tipo: 'todo', socioSeleccionadoId });
  }
}

/** CSV separado por ";" con BOM, para que Excel lo abra con acentos. */
function descargarCsv(nombre: string, filas: string[][]): void {
  const contenido = '﻿' + filas.map((fila) => fila.join(';')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
