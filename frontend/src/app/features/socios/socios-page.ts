import { Component, HostListener, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { fechaActualIso } from '../actividades/horario';
import { CampoFecha } from '../../ui/campo-fecha';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { ClubContextStore } from '../../core/club/club-context.store';
import { formatearImporte } from '../../core/format/importe';
import { EstadoSocio, ImportacionSociosVista, ModuloClub, SocioVista } from '../../core/models/gestion.models';
import { CuotasStore } from '../cuotas/cuotas.store';
import { estadoMensualDeclarado } from '../cuotas/historial-declarado';
import { InscripcionService } from '../inscripciones/inscripcion.service';
import { ImportacionIntegralResultado, SocioService } from './socio.service';
import { SociosStore } from './socios.store';
import {
  crearSocioVacio, payloadSocio, errorIdentidad, socioNombre, socioAltaTexto, socioEdad, socioIniciales, socioNacimientoTexto, socioNumero,
} from './socio-texto';
import { CuentaSocio, POR_PAGINA, cuentaDelSocio, detalleDeuda, dniConPuntos, singular, totalPaginas } from './socios.logic';

const CSV_MAXIMO = 1_000_000;

@Component({
  selector: 'app-socios-page',
  imports: [FormsModule, CampoFecha],
  templateUrl: './socios-page.html',
  styleUrls: ['../../ui/pantalla.css', './socios-page.css'],
})
export class SociosPage {
  /** Hoy en formato ISO, tope de la fecha de nacimiento. */
  protected readonly hoy = fechaActualIso();
  private readonly router = inject(Router);
  private readonly socioService = inject(SocioService);
  private readonly inscripcionService = inject(InscripcionService);
  private readonly club = inject(ClubContextStore);
  private readonly cuotasStore = inject(CuotasStore);
  protected readonly sociosStore = inject(SociosStore);

  protected readonly socios = this.club.socios;
  protected readonly actividades = this.club.actividades;
  protected readonly historialIntegral = this.club.historialIntegral;
  protected readonly participantesLabel = this.club.participantesLabel;
  protected readonly nombreClubActivo = this.club.nombreClubActivo;
  protected readonly participanteLabel = computed(() => singular(this.participantesLabel()));
  protected readonly participanteTitulo = computed(() => singular(this.participantesLabel()).replace(/^./, (letra) => letra.toUpperCase()));

  // Filtros compartidos con otras pantallas (ver SociosStore).
  protected readonly busqueda = this.sociosStore.busqueda;
  protected readonly estadoFiltro = this.sociosStore.estadoFiltro;
  protected readonly actividadFiltro = this.sociosStore.actividadFiltro;
  protected readonly edadFiltro = this.sociosStore.edadFiltro;
  protected readonly nombresDeGrupo = this.sociosStore.nombresDeGrupo;
  protected readonly preview = this.sociosStore.preview;

  /** Filtros rápidos que solo usa esta pantalla, además del estado del store. */
  protected readonly soloConDeuda = signal(false);
  protected readonly soloSinGrupo = signal(false);
  protected readonly pagina = signal(1);

  /** Estado de cuenta de cada participante, calculado una vez por carga de cuotas. */
  protected readonly cuentas = computed(() => {
    const cuotas = this.club.cuotas();
    const cargadas = this.club.cuotasCargadas();
    return new Map(this.socios().map((socio) => [socio.id, cuentaDelSocio(socio.id, cuotas, cargadas)]));
  });

  protected readonly conteo = computed(() => {
    const socios = this.socios();
    const cuentas = this.cuentas();
    const grupos = this.club.socioActividades();
    const gruposCargados = Object.keys(grupos).length > 0;
    return {
      activos: socios.filter((socio) => socio.estado === 'ACTIVO').length,
      inactivos: socios.filter((socio) => socio.estado === 'INACTIVO').length,
      conDeuda: socios.filter((socio) => (cuentas.get(socio.id)?.adeudadas.length ?? 0) > 0).length,
      sinGrupo: gruposCargados
        ? socios.filter((socio) => socio.estado === 'ACTIVO' && (grupos[socio.id] ?? []).length === 0).length
        : null,
    };
  });

  /** La lista del store, más los filtros rápidos de esta pantalla. */
  protected readonly lista = computed(() => {
    const cuentas = this.cuentas();
    const grupos = this.club.socioActividades();
    return this.sociosStore.filtrados().filter((socio) =>
      (!this.soloConDeuda() || (cuentas.get(socio.id)?.adeudadas.length ?? 0) > 0)
      && (!this.soloSinGrupo() || (grupos[socio.id] ?? []).length === 0));
  });

  protected readonly paginas = computed(() => totalPaginas(this.lista().length));
  protected readonly paginaActual = computed(() => Math.min(this.pagina(), this.paginas()));
  protected readonly visibles = computed(() => {
    const desde = (this.paginaActual() - 1) * POR_PAGINA;
    return this.lista().slice(desde, desde + POR_PAGINA);
  });
  protected readonly rango = computed(() => {
    const total = this.lista().length;
    const desde = total === 0 ? 0 : (this.paginaActual() - 1) * POR_PAGINA + 1;
    return { desde, hasta: Math.min(total, desde + POR_PAGINA - 1), total };
  });

  /** Qué chip está marcado. */
  protected readonly vista = computed(() => this.soloConDeuda() ? 'DEUDA'
    : this.soloSinGrupo() ? 'SIN_GRUPO'
      : this.estadoFiltro() === 'ACTIVO' ? 'ACTIVOS'
        : this.estadoFiltro() === 'INACTIVO' ? 'INACTIVOS' : 'TODOS');

  protected readonly editandoGrupos = signal(false);
  protected readonly mostrarImportacion = signal(false);
  protected readonly detalleDeuda = detalleDeuda;
  protected readonly dniConPuntos = dniConPuntos;

  protected readonly formatearImporte = formatearImporte;
  protected readonly iniciales = socioIniciales;
  protected readonly nombreVisible = socioNombre;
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
        this.editandoGrupos.set(false);
        this.pagina.set(1);
      });
    });
    // Con otro filtro, la tabla vuelve a la primera página.
    effect(() => {
      this.sociosStore.filtrados();
      this.soloConDeuda();
      this.soloSinGrupo();
      untracked(() => this.pagina.set(1));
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
    this.editandoGrupos.set(false);
    // En pantallas angostas la ficha queda debajo de la tabla: si no se ve, se la lleva a la vista.
    const ficha = document.getElementById('socios-ficha');
    if (ficha && ficha.getBoundingClientRect().top > window.innerHeight * 0.6) {
      ficha.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }

  protected grupos(socio: SocioVista) {
    return this.sociosStore.gruposDe(socio);
  }

  protected cuenta(socio: SocioVista): CuentaSocio {
    return this.cuentas().get(socio.id) ?? cuentaDelSocio(socio.id, [], false);
  }

  /** "DNI 12.345.678 · 74 años", con lo que haya cargado. */
  protected datosCortos(socio: SocioVista): string {
    if (socio.tipoPersona === 'EMPRESA') return 'Empresa / entidad';
    const edad = socioEdad(socio);
    const dni = socio.dni ? `DNI ${dniConPuntos(socio.dni)}` : 'Sin DNI';
    return edad === null ? dni : `${dni} · ${edad} ${edad === 1 ? 'año' : 'años'}`;
  }

  protected nombresDeGrupos(socio: SocioVista): string {
    return this.grupos(socio).map((grupo) => grupo.nombre).join(', ');
  }

  protected elegirVista(vista: string): void {
    this.soloConDeuda.set(vista === 'DEUDA');
    this.soloSinGrupo.set(vista === 'SIN_GRUPO');
    this.estadoFiltro.set(vista === 'ACTIVOS' ? 'ACTIVO' : vista === 'INACTIVOS' ? 'INACTIVO' : 'TODOS');
  }

  protected irAPagina(pagina: number): void {
    this.pagina.set(Math.max(1, Math.min(pagina, this.paginas())));
  }

  /** Abre Cuotas con las cuotas de este participante. */
  protected registrarPago(socio: SocioVista): void {
    this.cuotasStore.participante.set(String(socio.id));
    void this.router.navigateByUrl('/cuotas');
  }

  protected abrirImportacion(): void {
    this.mostrarImportacion.set(true);
    setTimeout(() => document.getElementById('socios-importacion')?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }

  protected grupoMarcado(actividadId: number): boolean {
    return this.sociosStore.gruposMarcados().includes(actividadId);
  }

  protected marcarGrupo(actividadId: number, marcado: boolean): void {
    this.sociosStore.marcarGrupo(actividadId, marcado);
  }

  /** Parte de los grupos actuales: la ficha puede mostrar al primero de la lista sin que se lo haya elegido. */
  protected cambiarGrupos(socio: SocioVista): void {
    this.sociosStore.gruposMarcados.set(this.grupos(socio).map((actividad) => actividad.id));
    this.editandoGrupos.set(true);
  }

  protected cancelarGrupos(socio: SocioVista): void {
    this.sociosStore.gruposMarcados.set(this.grupos(socio).map((actividad) => actividad.id));
    this.editandoGrupos.set(false);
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
        this.editandoGrupos.set(false);
        // Cambian los inscriptos de cada grupo.
        this.club.recargar({ tipo: 'grupos' });
      },
      error: () => this.error.set('No se pudieron guardar los grupos del participante.'),
    });
  }

  protected editar(socio: SocioVista): void {
    this.error.set('');
    this.socioEditando.set(socio);
    this.socioForm = { ...socio, tipoPersona: socio.tipoPersona ?? 'PERSONA', razonSocial: socio.razonSocial ?? '', dni: socio.dni ?? '' };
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
    const problema = errorIdentidad(this.socioForm);
    if (problema) {
      this.error.set(problema);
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
    const columnas = ['nombre', 'apellido', 'dni', 'numero_socio', 'telefono', 'email', 'fecha_nacimiento', 'fecha_alta', 'direccion', 'estado', 'tipo_persona', 'razon_social', ...meses];
    const ejemplo = ['Ana', 'Perez', '12345678', '25', '', '', '', '', '', 'ACTIVO', 'PERSONA', '', 'Pagó', 'No pagó', ...Array(10).fill('')];
    descargarCsv('plantilla-socios-cuotas-historicas.csv', [columnas, ejemplo]);
  }

  protected descargarPlantillaSocios(): void {
    descargarCsv('plantilla-importacion-socios.csv', [
      ['nombre', 'apellido', 'dni', 'numero_socio', 'telefono', 'email', 'fecha_nacimiento', 'fecha_alta', 'direccion', 'estado', 'tipo_persona', 'razon_social'],
      ['Ana', 'Perez', '12345678', '25', '2215551234', 'ana@example.com', '1980-05-10', '2020-01-15', 'Calle 1 123', 'ACTIVO', 'PERSONA', ''],
      ['', '', '', '26', '', '', '', '', 'Calle 2 456', 'ACTIVO', 'EMPRESA', 'Empresa de ejemplo S.A.'],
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
  const contenido = '﻿' + filas.map((fila) => fila.map(v => /[";\r\n]/.test(v) ? '"' + v.replaceAll('"', '""') + '"' : v).join(';')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
  const enlace = document.createElement('a');
  enlace.href = url;
  enlace.download = nombre;
  enlace.click();
  URL.revokeObjectURL(url);
}
