import { Component, DestroyRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CampoFecha } from '../../ui/campo-fecha';
import { Subscription } from 'rxjs';
import { RouterLink } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { ClubContextStore } from '../../core/club/club-context.store';
import { AsistenciaVista, EstadoAsistencia } from '../../core/models/gestion.models';
import { GruposStore } from '../actividades/grupos.store';
import { esFechaDeClase, fechaActualIso } from '../actividades/horario';
import { dniConPuntos, cuentaDelSocio } from '../socios/socios.logic';
import { AsistenciaService } from './asistencia.service';
import { fechaDeClase, textoGuardar } from './asistencias.logic';

@Component({
  selector: 'app-asistencias-page',
  imports: [FormsModule, CampoFecha, RouterLink],
  templateUrl: './asistencias-page.html',
  styleUrls: ['../../ui/pantalla.css', './asistencias-page.css'],
})
export class AsistenciasPage {
  private readonly asistenciaService = inject(AsistenciaService);
  private readonly club = inject(ClubContextStore);
  private readonly grupos = inject(GruposStore);
  private readonly sesion = inject(AuthSessionStore);
  private carga?: Subscription;

  protected readonly actividades = this.club.actividades;
  protected readonly participantesLabel = this.club.participantesLabel;
  /** Grupo y fecha elegidos: también los fijan Hoy y Actividades con "Tomar asistencia". */
  protected readonly actividadId = this.grupos.actividadAsistenciaId;
  protected readonly fecha = this.grupos.fechaAsistencia;
  protected readonly hoy = fechaActualIso();
  protected readonly puedeOperarClubActual = computed(() => this.club.puedeOperarClubActual());

  protected readonly asistencia = signal<AsistenciaVista[]>([]);
  protected readonly busqueda = signal('');
  /** Socios que se marcaron en esta pantalla y todavía no se guardaron. */
  protected readonly tocados = signal<ReadonlySet<number>>(new Set());
  protected readonly error = signal('');
  /** El error propio de la pantalla o, si no hay, el de la última carga de datos del club. */
  protected readonly mensajeError = computed(() => this.error() || this.club.errorCarga());
  protected readonly mensaje = signal('');

  protected readonly actividad = computed(() => this.actividades().find((actividad) => actividad.id === this.actividadId()) ?? null);
  protected readonly actividadesDelDia = computed(() => this.actividades()
    .filter((actividad) => this.grupos.asistenciaDisponible(actividad) && esFechaDeClase(actividad.dias, this.fecha())));
  private readonly esDiaDeClase = computed(() => {
    const actividad = this.actividad();
    return actividad !== null && this.grupos.asistenciaDisponible(actividad) && esFechaDeClase(actividad.dias, this.fecha());
  });
  /** Quien opera el club puede cargar cualquier día de clase; un profesor, solo el de hoy. */
  protected readonly puedeEditar = computed(() =>
    this.esDiaDeClase() && (this.club.puedeOperarClubActual() || this.fecha() === this.hoy));
  protected readonly aviso = computed(() => {
    if (!this.actividad()) return 'Seleccioná una actividad para tomar asistencia.';
    if (!this.esDiaDeClase()) return 'La fecha elegida no corresponde a los días de clase de esta actividad.';
    if (!this.club.puedeOperarClubActual() && this.fecha() !== this.hoy) return 'Los profesores solo pueden guardar asistencia el día de la clase.';
    return '';
  });

  protected readonly filtrada = computed(() => {
    const busqueda = this.busqueda().trim().toLowerCase();
    const sinPuntos = busqueda.replace(/\./g, '');
    return this.asistencia().filter((item) => {
      const texto = `${item.socioNombre} ${item.socioDni} ${item.socioTelefono}`.toLowerCase();
      return !busqueda || texto.includes(busqueda) || texto.includes(sinPuntos);
    });
  });
  /** Sin registro guardado y sin tocar: el backend los trae como ausentes, pero nadie los marcó. */
  protected readonly sinMarcar = computed(() => this.asistencia().filter((item) => !this.marcado(item)).length);
  protected readonly textoGuardar = computed(() => textoGuardar(this.sinMarcar()));
  protected readonly fechaTexto = computed(() => fechaDeClase(this.fecha()));
  protected readonly hayCambios = computed(() => this.tocados().size > 0);
  protected readonly dniConPuntos = dniConPuntos;
  /** El inicio se llama "Hoy" salvo para el superusuario, que ve la red ("Inicio"). */
  protected readonly volverTexto = computed(() => this.sesion.usuario()?.rol === 'SUPERUSUARIO' ? 'Inicio' : 'Hoy');
  protected readonly presentes = computed(() => this.contar('PRESENTE'));
  protected readonly ausentes = computed(() => this.contar('AUSENTE'));
  protected readonly justificadas = computed(() => this.contar('JUSTIFICADO'));
  protected readonly porcentaje = computed(() => {
    const total = this.asistencia().length;
    return total === 0 ? 0 : Math.round((this.presentes() / total) * 100);
  });

  constructor() {
    // Se vuelve a pedir la lista al cambiar de club, de grupo o de fecha. Lo marcado sin guardar se descarta.
    effect(() => {
      const clubId = this.club.clubActivoId();
      const actividadId = this.actividadId();
      const fecha = this.fecha();
      const diaDeClase = this.esDiaDeClase();
      untracked(() => this.cargar(clubId, actividadId, fecha, diaDeClase));
    });
    // Sin grupo elegido (se entró directo, no desde Hoy), se propone el primero con clase ese día.
    effect(() => {
      const delDia = this.actividadesDelDia();
      if (this.actividadId() === null && delDia.length > 0) {
        untracked(() => this.actividadId.set(delDia[0].id));
      }
    });
    inject(DestroyRef).onDestroy(() => this.carga?.unsubscribe());
  }

  protected cambiarActividad(actividadId: number | null): void {
    this.actividadId.set(actividadId === null ? null : Number(actividadId));
  }

  /** Tiene asistencia guardada o se la marcó en esta pantalla. */
  protected marcado(item: AsistenciaVista): boolean {
    return item.id !== null || this.tocados().has(item.socioId);
  }

  /** El botón de un estado se ve elegido solo si el socio ya está marcado. */
  protected elegido(item: AsistenciaVista, estado: EstadoAsistencia): boolean {
    return this.marcado(item) && item.estado === estado;
  }

  /** Lo que conviene saber de cada socio al pasar lista: si debe cuotas; si no, su DNI. */
  protected nota(item: AsistenciaVista): { texto: string; tono: 'alerta' | 'normal' } {
    if (this.club.moduloActivo('CUOTAS')) {
      const cuenta = cuentaDelSocio(item.socioId, this.club.cuotas(), this.club.cuotasCargadas());
      if (cuenta.tono === 'alerta') {
        return { texto: cuenta.etiqueta, tono: 'alerta' };
      }
    }
    return { texto: item.socioDni ? `DNI ${dniConPuntos(item.socioDni)}` : 'Sin DNI', tono: 'normal' };
  }

  protected iniciales(nombre: string): string {
    const partes = nombre.trim().split(/\s+/);
    return `${partes[0]?.charAt(0) ?? ''}${partes[1]?.charAt(0) ?? ''}`.toUpperCase();
  }

  protected cambiarFecha(fecha: string): void {
    if (fecha) this.fecha.set(fecha);
  }

  protected cambiarEstado(item: AsistenciaVista, estado: EstadoAsistencia): void {
    if (!this.puedeEditar()) return;
    this.mensaje.set('');
    this.tocados.update((actuales) => new Set(actuales).add(item.socioId));
    this.asistencia.update((lista) => lista.map((actual) => actual.socioId === item.socioId
      ? { ...actual, estado, presente: estado === 'PRESENTE' }
      : actual));
  }

  protected marcarTodosPresentes(): void {
    if (!this.puedeEditar()) return;
    this.mensaje.set('');
    this.tocados.set(new Set(this.asistencia().map((item) => item.socioId)));
    this.asistencia.update((lista) => lista.map((item) => ({ ...item, estado: 'PRESENTE', presente: true })));
  }

  protected guardar(): void {
    const clubId = this.club.clubActivoId();
    const actividadId = this.actividadId();
    if (!clubId || !actividadId || !this.puedeEditar()) return;
    this.error.set('');
    this.mensaje.set('');
    const payload = this.asistencia().map((item) => ({ socioId: item.socioId, estado: item.estado }));
    this.asistenciaService.guardar(clubId, actividadId, this.fecha(), payload).subscribe({
      next: (asistencia) => {
        this.asistencia.set(asistencia);
        this.tocados.set(new Set());
        const presentes = asistencia.filter((item) => item.estado === 'PRESENTE').length;
        this.mensaje.set(`Asistencia guardada: ${presentes} de ${asistencia.length} presentes.`);
        this.club.recargar({ tipo: 'dashboard' });
      },
      error: (error) => this.error.set(error.error?.message ?? 'No se pudo guardar la asistencia.'),
    });
  }

  private contar(estado: EstadoAsistencia): number {
    return this.asistencia().filter((item) => item.estado === estado).length;
  }

  private cargar(clubId: number | null, actividadId: number | null, fecha: string, diaDeClase: boolean): void {
    this.carga?.unsubscribe();
    this.asistencia.set([]);
    this.tocados.set(new Set());
    this.error.set('');
    this.mensaje.set('');
    if (!clubId || !actividadId || !diaDeClase) return;
    this.carga = this.asistenciaService.listar(clubId, actividadId, fecha).subscribe({
      next: (asistencia) => this.asistencia.set(asistencia),
      error: () => this.error.set('No se pudo cargar la asistencia.'),
    });
  }
}
