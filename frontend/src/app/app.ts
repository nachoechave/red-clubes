import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MonoTypeOperatorFunction, Subject, filter, finalize, pipe, takeUntil } from 'rxjs';
import { AuthSessionStore } from './core/auth/auth-session.store';
import { AuthService } from './core/auth/auth.service';
import { ClubAsignado, RolClub, RolUsuario, UsuarioApp } from './core/auth/auth.models';
import { ActividadVista, AsignacionUsuarioForm, ClubVista, SocioVista } from './core/models/gestion.models';
import { ClubService } from './features/clubes/club.service';
import { ConsultaGlobalService, ClubConsulta, SocioConsulta } from './features/consulta-global/consulta-global.service';
import { SocioService } from './features/socios/socio.service';
import { ActividadService } from './features/actividades/actividad.service';
import { CuotaService } from './features/cuotas/cuota.service';
import { DashboardService } from './features/dashboard/dashboard.service';
import { ClubContextStore } from './core/club/club-context.store';
import { formatearImporte } from './core/format/importe';
import { SociosStore } from './features/socios/socios.store';
import { CuotasStore } from './features/cuotas/cuotas.store';
import { fechaNacimientoSocio, nombreMes, socioEdad, socioIniciales } from './features/socios/socio-texto';
import { UsuarioService } from './features/usuarios/usuario.service';
import { GruposStore } from './features/actividades/grupos.store';
import { ApiErrorStore } from './core/errors/api-error.store';
import { SolicitudesComponent } from './features/solicitudes/solicitudes';
import { SolicitudesResumenService } from './features/solicitudes/solicitudes-resumen.service';
import { HoyComponent } from './features/hoy/hoy';
import { AtajoHoy, GrupoHoy, PendienteHoy, plural, programaDeHoy, resolverBusqueda } from './features/hoy/hoy.logic';
import { ModuloClub, NombreParticipantes } from './core/models/gestion.models';
import { moduloHabilitado, seccionHabilitada, MODULOS_LEGACY } from './core/models/club-config';
import {
  LucideBuilding2,
  LucideCalendarDays,
  LucideChartNoAxesColumnIncreasing,
  LucideCirclePercent,
  LucideClipboardCheck,
  LucideDumbbell,
  LucideHeartHandshake,
  LucideHouse,
  LucideKey,
  LucideSettings,
  LucideUserPlus,
  LucideUsers,
  LucideWalletCards,
} from '@lucide/angular';

const lucideIcons = [
  LucideBuilding2,
  LucideCalendarDays,
  LucideChartNoAxesColumnIncreasing,
  LucideCirclePercent,
  LucideClipboardCheck,
  LucideDumbbell,
  LucideHeartHandshake,
  LucideHouse,
  LucideKey,
  LucideSettings,
  LucideUserPlus,
  LucideUsers,
  LucideWalletCards,
];

@Component({
  selector: 'app-root',
  imports: [
    CommonModule,
    FormsModule,
    ReactiveFormsModule,
    RouterOutlet,
    SolicitudesComponent,
    HoyComponent,
    ...lucideIcons,
  ],
  templateUrl: './app.html',
  // Los estilos de la aplicación son globales (angular.json): los comparten App y las
  // pantallas que se cargan por ruta.
})
export class App {
  private readonly authService = inject(AuthService);
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly router = inject(Router);
  private readonly clubService = inject(ClubService);
  private readonly socioService = inject(SocioService);
  private readonly actividadService = inject(ActividadService);
  private readonly cuotaService = inject(CuotaService);
  private readonly dashboardService = inject(DashboardService);
  private readonly solicitudesResumenService = inject(SolicitudesResumenService);
  private readonly destroyRef = inject(DestroyRef);
  /** Estado del club activo compartido con las pantallas que se cargan por ruta. */
  private readonly club = inject(ClubContextStore);
  /** Filtros y participante seleccionado, compartidos con la pantalla de Socios. */
  private readonly sociosStore = inject(SociosStore);
  /** Cobranza compartida con las pantallas de Cuotas y Deudores. */
  private readonly cuotasStore = inject(CuotasStore);
  private readonly gruposStore = inject(GruposStore);
  private readonly usuarioService = inject(UsuarioService);
  private readonly formBuilder = inject(FormBuilder);
  private readonly apiErrorStore = inject(ApiErrorStore);
  private socioRutaId: number | null = null;
  private actividadRutaId: number | null = null;
  /** Emite al cambiar de club: cancela las lecturas en curso del club anterior. */
  private readonly cambioDeClub$ = new Subject<void>();

  protected loggedIn = computed(() => this.sessionStore.usuario() !== null);
  protected apiError = this.apiErrorStore.message;
  protected activeSection = signal('dashboard');
  protected sidebarOpen = signal(true);
  protected userMenuOpen = signal(false);
  protected loginForm = this.formBuilder.nonNullable.group({
    dni: ['', [Validators.required, Validators.pattern(/^\d{7,11}$/)]],
    password: ['', [Validators.required, Validators.minLength(8)]],
  });
  protected loginLoading = signal(false);
  protected loginError = signal('');
  protected passwordVisible = signal(false);
  protected passwordActual = '';
  protected nuevaPassword = '';
  protected confirmarNuevaPassword = '';
  protected passwordError = signal('');
  protected configPasswordActual = '';
  protected configNuevaPassword = '';
  protected configConfirmarNuevaPassword = '';
  protected configMensaje = signal('');
  protected configError = signal('');
  protected perfilNombre = '';
  protected perfilApellido = '';
  protected perfilMensaje = signal('');
  protected perfilError = signal('');
  protected currentUser = this.sessionStore.usuario;
  private readonly consultaGlobalService = inject(ConsultaGlobalService);
  protected consultaClubes = signal<ClubConsulta[]>([]);
  protected consultaSocios = signal<SocioConsulta[]>([]);
  protected consultaBusqueda = signal('');
  protected consultaClubId = signal<number | null>(null);
  protected consultaError = signal('');
  protected consultaCargando = signal(false);
  protected consultaFiltrados = computed(() => {
    const q = this.consultaBusqueda().trim().toLowerCase();
    const club = this.consultaClubId();
    return this.consultaSocios().filter(s => (club === null || s.clubId === club) &&
      (!q || `${s.nombre} ${s.apellido} ${s.dni} ${s.numeroSocio ?? ''}`.toLowerCase().includes(q)));
  });
  protected consultaClubNombre(id: number): string { return this.consultaClubes().find(c => c.id === id)?.nombre ?? 'Institución'; }
  protected consultaTotalSocios = computed(() => this.consultaClubes().reduce((n, c) => n + c.sociosTotales, 0));
  protected consultaTotalActivos = computed(() => this.consultaClubes().reduce((n, c) => n + c.sociosActivos, 0));
  protected cargarConsultaGlobal(): void {
    if (this.currentUser()?.rol !== 'CONSULTOR_GLOBAL') return;
    this.consultaError.set(''); this.consultaCargando.set(true);
    this.consultaGlobalService.listarClubes().subscribe({
      next: clubes => { this.consultaClubes.set(clubes); this.consultaGlobalService.listarSocios().subscribe({
        next: socios => { this.consultaSocios.set(socios); this.consultaCargando.set(false); },
        error: () => { this.consultaError.set('No se pudieron obtener los socios.'); this.consultaCargando.set(false); }
      }); },
      error: () => { this.consultaError.set('No se pudieron obtener las instituciones.'); this.consultaCargando.set(false); }
    });
  }
  protected usuarios = signal<UsuarioApp[]>([]);
  protected usuarioAsignacionesEditando = signal<UsuarioApp | null>(null);
  protected actividadesPorClub = signal<Record<number, ActividadVista[]>>({});
  protected clubesDisponibles = this.club.clubesDisponibles;
  protected clubActivoId = this.club.clubActivoId;
  protected clubes = this.club.clubes;
  protected socios = this.club.socios;
  protected actividades = this.club.actividades;
  protected socioActividades = this.club.socioActividades;
  protected cuotas = this.club.cuotas;
  protected estadoCuentaSocios = this.club.estadoCuentaSocios;
  protected cuotasCargadas = this.club.cuotasCargadas;
  protected dashboard = this.club.dashboard;
  protected dashboardError = signal('');
  protected solicitudesPendientes = signal(0);
  protected ahora = signal(new Date());
  protected menuMovilAbierto = signal(false);
  protected usuarioError = signal('');
  protected clubError = signal('');
  protected clubMensaje = signal('');
  protected socioBusqueda = this.sociosStore.busqueda;
  protected socioEstadoFiltro = this.sociosStore.estadoFiltro;
  protected socioActividadFiltro = this.sociosStore.actividadFiltro;
  protected socioSeleccionado = this.sociosStore.seleccionado;
  protected historialIntegral = this.club.historialIntegral;
  protected clubPanelAbierto = signal(false);
  protected clubEditando = signal<ClubVista | null>(null);
  protected clubForm: ClubVista = this.crearClubVacio();
  protected selectedActivityId = this.gruposStore.actividadAsistenciaId;
  protected selectedMember = this.cuotasStore.participante;
  protected dataError = signal('');
  protected clubActual = this.club.clubActual;
  protected participantesLabel = this.club.participantesLabel;
  protected tiposGrupo = this.gruposStore.tiposGrupo;
  protected readonly opcionesModulos: { id: ModuloClub; nombre: string }[] = [
    { id: 'PARTICIPANTES', nombre: 'Participantes' }, { id: 'CATEGORIAS', nombre: 'Categorías' },
    { id: 'ACTIVIDADES', nombre: 'Actividades' }, { id: 'TALLERES', nombre: 'Talleres' },
    { id: 'PROFESORES', nombre: 'Profesores / responsables' }, { id: 'ASISTENCIAS', nombre: 'Asistencias' },
    { id: 'CUOTAS', nombre: 'Cuotas y pagos' },
  ];
  protected configModulos: ModuloClub[] = [...MODULOS_LEGACY];
  protected configParticipantes: NombreParticipantes = 'SOCIOS';
  protected configuracionClubMensaje = signal('');
  protected moduloActivo(modulo: ModuloClub): boolean { return moduloHabilitado(this.clubActual(), modulo); }
  protected seccionDisponible(seccion: string): boolean {
    if (this.currentUser()?.rol === 'CONSULTOR_GLOBAL') return seccion === 'consulta-global' || seccion === 'configuracion';
    if (seccion === 'consulta-global') return false;
    return seccionHabilitada(this.clubActual(), seccion);
  }
  protected asistenciaDisponible(grupo: ActividadVista): boolean {
    return this.gruposStore.asistenciaDisponible(grupo);
  }
  protected alternarModulo(modulo: ModuloClub, habilitado: boolean): void {
    this.configModulos = habilitado ? [...new Set([...this.configModulos, modulo])] : this.configModulos.filter(item => item !== modulo);
  }
  protected guardarConfiguracionClub(): void {
    const clubId = this.clubActivoId();
    if (!clubId || !this.esAdministradorClubActual()) return;
    this.configuracionClubMensaje.set('');
    this.clubService.configurar(clubId, { modulos: this.configModulos, nombreParticipantes: this.configParticipantes }).subscribe({
      next: club => {
        this.clubes.update(clubes => clubes.map(item => item.id === club.id ? club : item));
        this.cargarDatosClub();
        this.configuracionClubMensaje.set('Configuración del club guardada.');
      },
      error: error => this.configuracionClubMensaje.set(error.error?.message ?? 'No se pudo guardar la configuración.'),
    });
  }
  protected nuevoUsuario = {
    dni: '',
    nombre: '',
    apellido: '',
    rol: 'PROFESOR' as RolUsuario,
    clubId: null as number | null,
    rolClub: 'PROFESOR' as RolClub,
    passwordInicial: '',
  };
  protected asignacionesUsuarioForm: AsignacionUsuarioForm[] = [];

  protected readonly baseNavItems = [
    { id: 'consulta-global', label: 'Consulta institucional', icon: 'users' },
    { id: 'dashboard', label: 'Dashboard', icon: 'home' },
    { id: 'socios', label: 'Socios', icon: 'users' },
    { id: 'solicitudes', label: 'Solicitudes', icon: 'add' },
    { id: 'clubes', label: 'Clubes', icon: 'home' },
    { id: 'actividades', label: 'Actividades', icon: 'music' },
    { id: 'inscripciones', label: 'Inscripciones', icon: 'add' },
    { id: 'asistencias', label: 'Asistencias', icon: 'check' },
    { id: 'cuotas', label: 'Cuotas y pagos', icon: 'receipt' },
    { id: 'deudores', label: 'Deudores', icon: 'receipt' },
    { id: 'reportes', label: 'Reportes', icon: 'chart' },
    { id: 'usuarios', label: 'Usuarios y roles', icon: 'key' },
    { id: 'configuracion', label: 'Configuración', icon: 'settings' },
  ];

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe((event) => this.activarSeccionDesdeUrl(event.urlAfterRedirects));
    const reloj = setInterval(() => this.ahora.set(new Date()), 60_000);
    this.destroyRef.onDestroy(() => clearInterval(reloj));
    // Las pantallas separadas (Socios, Reportes...) piden recargas de datos del club por acá.
    this.club.recargas$.pipe(takeUntilDestroyed()).subscribe((recarga) => {
      if (recarga.tipo === 'grupos') {
        this.cargarActividades();
      } else if (recarga.tipo === 'cuotas') {
        if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
        this.cargarDashboard();
      } else if (recarga.tipo === 'dashboard') {
        this.cargarDashboard();
      } else {
        this.cargarDatosClub(recarga.socioSeleccionadoId);
      }
    });
    this.restaurarSesion();
  }

  @HostListener('document:keydown.escape')
  protected cerrarSuperficiesConEscape(): void {
    this.userMenuOpen.set(false);
    if (this.clubPanelAbierto()) {
      this.cerrarPanelClub();
    }
  }

  protected clubActivo = computed(() => this.clubes().find((club) => club.id === this.clubActivoId()) ?? null);
  protected esBomberos = computed(() => this.clubActivo()?.tipoInstitucion === 'BOMBEROS');

  protected navItems = computed(() => this.baseNavItems.filter((item) => {
    if (this.currentUser()?.rol === 'CONSULTOR_GLOBAL') return item.id === 'consulta-global' || item.id === 'configuracion';
    if (item.id === 'solicitudes') return this.esAdministradorClubActual() && this.moduloActivo('PARTICIPANTES');
    if (!this.seccionDisponible(item.id)) return false;
    if (!this.esBomberos() && item.id === 'deudores') return false;
    if (item.id === 'usuarios') {
      return this.puedeAdministrarUsuarios();
    }
    if (this.currentUser()?.rol === 'OPERADOR') {
      return item.id !== 'clubes';
    }
    if (this.currentUser()?.rol === 'PROFESOR') {
      return this.esBomberos()
        ? item.id === 'configuracion'
        : ['actividades', 'asistencias', 'configuracion'].includes(item.id);
    }

    return true;
  }).map(item => ({ ...item, label: item.id === 'clubes' ? this.institucionesLabel() : item.id === 'socios' ? this.participantesLabel()
    : item.id === 'actividades' ? this.gruposStore.titulo() : item.label })));

  protected sectionTitle = computed(() => this.navItems().find((item) => item.id === this.activeSection())?.label ?? 'Inicio');
  protected institucionesLabel = computed(() => this.esSuperusuario() ? 'Clubes' : this.clubes().length > 1 ? 'Mis instituciones' : 'Mi institución');
  protected actualizarTrasSolicitud(): void {
    this.cargarSocios(); this.cargarDashboard();
    if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
  }

  protected sociosFiltrados = this.sociosStore.filtrados;


  // Declaraciones históricas: no tienen importe, vencimiento ni comprobante contable.
  // Nunca se agregan a deudaTotal ni a los indicadores de recaudación.


  // Los CSV históricos no incluyen vencimiento. "No pagó" no equivale a deuda vencida.




  protected deudores = this.cuotasStore.deudores;


  protected deudaTotalDeudores = this.cuotasStore.deudaTotalDeudores;
  protected cuotasVencidasEstadoCuenta = this.cuotasStore.cuotasVencidas;

  protected sociosMorosos = this.club.sociosMorosos;


  protected sociosAlDia = computed(() => Math.max(0, this.socios().length - this.sociosMorosos()));

  protected metrics = computed(() => {
    const dashboard = this.dashboard();
    if (this.esBomberos()) {
      return [
        { label: 'Socios activos', value: String(this.socios().filter((socio) => socio.estado === 'ACTIVO').length || dashboard?.sociosActivos || 0), change: `${this.socios().length || dashboard?.sociosTotales || 0} socios totales`, tone: 'success' },
        { label: 'Deudores', value: String(this.deudores().length), change: this.formatearImporte(this.deudaTotalDeudores()), tone: 'warning' },
        { label: 'Cuotas vencidas', value: String(this.cuotasVencidasEstadoCuenta()), change: 'Cuotas que requieren seguimiento', tone: 'warning' },
        { label: 'Recaudación', value: this.formatearImporte(dashboard?.totalCobrado ?? 0), change: 'Total cobrado en el período', tone: 'success' },
      ];
    }
    return [
      ...(this.esSuperusuario() ? [{ label: 'Clubes activos', value: String(this.clubes().filter((club) => club.estado === 'ACTIVO').length), change: `${this.clubes().length} instituciones en total`, tone: 'info' }] : []),
      { section: 'socios', label: `${this.participantesLabel()} activos`, value: String(this.socios().filter((socio) => socio.estado === 'ACTIVO').length || dashboard?.sociosActivos || 0), change: `${this.socios().length || dashboard?.sociosTotales || 0} en total`, tone: 'success' },
      { section: 'actividades', label: 'Grupos', value: String(this.actividades().filter((actividad) => actividad.estado === 'ACTIVA').length || dashboard?.actividadesActivas || 0), change: `${this.actividades().length} grupos registrados`, tone: 'violet' },
      { section: 'inscripciones', label: 'Inscripciones', value: String(this.inscriptosTotalActividades()), change: 'Asignaciones a grupos', tone: 'info' },
      { section: 'asistencias', label: 'Asistencias', value: String(dashboard?.asistenciaMes ?? 0), change: 'Del período actual', tone: 'warning' },
      { section: 'cuotas', label: 'Recaudación', value: this.formatearImporte(dashboard?.totalCobrado ?? 0), change: 'Cobrado en el período', tone: 'success' },
    ].filter(metric => !metric.section || this.seccionDisponible(metric.section));
  });

  protected actividadesProximasDelClub = computed(() => this.dashboard()?.proximasActividades ?? []);

  protected atajosHoy = computed<AtajoHoy[]>(() => [
    { texto: 'Registrar un pago', seccion: 'cuotas' },
    { texto: 'Anotar un socio', seccion: 'nuevo-socio' },
    { texto: 'Tomar asistencia', seccion: 'asistencias' },
    { texto: 'Ver quién debe', seccion: this.esBomberos() ? 'deudores' : 'cuotas' },
  ].filter((atajo) => this.seccionDisponible(atajo.seccion)));
  protected pendientesHoy = computed<PendienteHoy[]>(() => {
    const pendientes: PendienteHoy[] = [];
    const solicitudes = this.solicitudesPendientes();
    if (solicitudes > 0 && this.esAdministradorClubActual() && this.moduloActivo('PARTICIPANTES')) {
      pendientes.push({ id: 'solicitudes', numero: solicitudes, titulo: `${solicitudes} ${plural(solicitudes, 'persona quiere hacerse socia', 'personas quieren hacerse socias')}`, detalle: 'Llegaron por el formulario de la web y esperan tu revisión', accion: 'Revisar', seccion: 'solicitudes' });
    }
    if (this.moduloActivo('CUOTAS') && this.cuotasCargadas()) {
      const morosos = this.sociosMorosos();
      if (morosos > 0) {
        pendientes.push({ id: 'morosos', numero: morosos, titulo: `${morosos} ${plural(morosos, 'socio debe', 'socios deben')} cuotas`, detalle: 'Revisá quién debe y cuánto', accion: 'Ver quién debe', seccion: this.esBomberos() ? 'deudores' : 'cuotas' });
      }
      const vencidas = this.cuotas().filter((cuota) => cuota.estado === 'VENCIDA').length;
      if (vencidas > 0) {
        pendientes.push({ id: 'vencidas', numero: vencidas, titulo: `${vencidas} ${plural(vencidas, 'cuota vencida', 'cuotas vencidas')}`, detalle: `${this.formatearImporte(this.deudaPorEstado().vencida)} para cobrar`, accion: 'Ver cuotas', seccion: 'cuotas' });
      }
    }
    return pendientes;
  });
  protected programaHoy = computed<GrupoHoy[]>(() => programaDeHoy(this.actividades(), this.ahora(), (actividad) => this.asistenciaDisponible(actividad)));
  protected dashboardCargando = computed(() => this.dashboard() === null && !this.dashboardError());
  protected itemsNavInferior = computed(() => this.navItems().filter((item) => ['dashboard', 'socios', 'actividades', 'cuotas', 'deudores', 'consulta-global'].includes(item.id)).slice(0, 4));
  protected cuotasPendientesDelClub = computed(() => this.cuotasCargadas() ? this.cuotas().filter((cuota) => cuota.estado !== 'PAGADA').slice(0, 4) : this.dashboard()?.cuotasPendientes ?? []);
  protected sociosActivosClub = computed(() => this.socios().filter((socio) => socio.estado === 'ACTIVO').length);
  protected sociosInactivosClub = computed(() => this.socios().filter((socio) => socio.estado === 'INACTIVO').length);
  protected totalDeudaClub = computed(() => this.cuotas().filter((cuota) => cuota.estado !== 'PAGADA' && cuota.estado !== 'ANULADA').reduce((total, cuota) => total + cuota.saldoPendiente, 0));
  protected cantidadCuotasDeuda = computed(() => this.cuotas().filter((cuota) => cuota.estado !== 'PAGADA' && cuota.estado !== 'ANULADA').length);
  protected actividadesActivasClub = computed(() => this.actividades().filter((actividad) => actividad.estado === 'ACTIVA').length);
  protected cupoTotalActividades = computed(() => this.actividades().reduce((total, actividad) => total + (actividad.cupo ?? 0), 0));
  protected inscriptosTotalActividades = computed(() => this.actividades().reduce((total, actividad) => total + actividad.inscriptos, 0));
  protected deudaPorEstado = this.cuotasStore.deudaPorEstado;

  protected porcentajeCobranza = this.cuotasStore.porcentajeCobranza;

  protected distribucionSociosActivos = computed(() => {
    const total = this.socios().length;
    return total > 0 ? Math.round((this.sociosActivosClub() / total) * 100) : 0;
  });
  protected alertasGestion = computed(() => {
    const alertas: { titulo: string; detalle: string; tono: 'danger' | 'warning' | 'info' }[] = [];
    const vencidas = this.cuotas().filter((cuota) => cuota.estado === 'VENCIDA');
    const completas = this.actividades().filter((actividad) => (actividad.cupo ?? 0) > 0 && actividad.inscriptos >= (actividad.cupo ?? 0));
    if (vencidas.length > 0) {
      alertas.push({ titulo: `${vencidas.length} cuotas vencidas`, detalle: `${this.formatearImporte(this.deudaPorEstado().vencida)} requieren seguimiento`, tono: 'danger' });
    }
    if (completas.length > 0) {
      alertas.push({ titulo: `${completas.length} actividades sin cupo`, detalle: 'Revisá la capacidad antes de nuevas inscripciones', tono: 'warning' });
    }
    if (this.socios().some((socio) => !socio.telefono || !socio.direccion)) {
      alertas.push({ titulo: 'Información incompleta', detalle: 'Hay socios con datos de contacto pendientes', tono: 'info' });
    }
    return alertas;
  });
  protected asistenciaBars = computed(() => this.normalizarBarras(this.dashboard()?.asistenciaMensual ?? []));
  protected cumpleaniosDelMes = computed(() => {
    const mesActual = new Date().getMonth();
    return this.socios()
      .map((socio) => {
        const nacimiento = fechaNacimientoSocio(socio);
        const edad = this.socioEdad(socio);
        return nacimiento && edad !== null ? { socio, nacimiento, edad } : null;
      })
      .filter((cumple): cumple is { socio: SocioVista; nacimiento: Date; edad: number } => cumple !== null && cumple.nacimiento.getMonth() === mesActual)
      .sort((a, b) => a.nacimiento.getDate() - b.nacimiento.getDate())
      .slice(0, 4);
  });
  protected actividadesFiltro = this.sociosStore.nombresDeGrupo;

  protected nombreClubActivo(): string {
    return this.club.nombreClubActivo();
  }

  protected logoClubActivo(): string | null {
    const clubActivoId = this.clubActivoId();
    return this.clubesDisponibles().find((club) => club.clubId === clubActivoId)?.logoUrl ?? null;
  }

  protected login(): void {
    this.loginError.set('');
    if (this.loginForm.invalid || this.loginLoading()) {
      this.loginForm.markAllAsTouched();
      return;
    }
    const credentials = this.loginForm.getRawValue();
    this.loginLoading.set(true);

    this.authService.login({
      dni: credentials.dni,
      password: credentials.password,
    }).pipe(finalize(() => this.loginLoading.set(false))).subscribe({
      next: (response) => {
        this.cargarFormularioPerfil(response.usuario);
        void this.router.navigate([response.usuario.rol === 'CONSULTOR_GLOBAL' ? '/consulta-global' : '/dashboard']);
        this.passwordActual = credentials.password;
        this.loginForm.reset();
        this.cargarDatosIniciales(response.usuario);
      },
      error: (error) => {
        this.loginError.set(error.status === 0 ? 'No se pudo conectar. Volvé a intentar en unos momentos.' : 'DNI o contraseña incorrectos.');
      },
    });
  }

  protected cambiarClub(clubId: number): void {
    this.cambioDeClub$.next();
    this.clubActivoId.set(Number(clubId));
    this.nuevoUsuario.clubId = Number(clubId);
    this.selectedMember.set('TODOS');
    this.cerrarPanelClub();
    if (!this.navItems().some((item) => item.id === this.activeSection()) && this.activeSection() !== 'nuevo-socio') {
      this.goTo('dashboard');
    }
    this.cargarDatosClub();
  }

  protected goTo(section: string): void {
    this.menuMovilAbierto.set(false);
    if (!this.seccionDisponible(section)) section = this.currentUser()?.rol === 'CONSULTOR_GLOBAL' ? 'consulta-global' : 'configuracion';
    void this.router.navigateByUrl(section === 'nuevo-socio' ? '/socios/nuevo' : `/${section}`);
  }

  private activarSeccionDesdeUrl(url: string): void {
    const path = url.split('?')[0].replace(/^\//, '');
    const socioMatch = path.match(/^socios\/(\d+)$/);
    const actividadMatch = path.match(/^actividades\/(\d+)$/);
    this.socioRutaId = socioMatch ? Number(socioMatch[1]) : null;
    this.actividadRutaId = actividadMatch ? Number(actividadMatch[1]) : null;
    const section = path === 'socios/nuevo'
      ? 'nuevo-socio'
      : path.startsWith('socios/')
        ? 'socios'
        : path.startsWith('actividades/')
          ? 'actividades'
          : path;
    if (!section || section === 'login' || !this.baseNavItems.some((item) => item.id === section)
      && section !== 'nuevo-socio' && section !== 'no-encontrado') {
      return;
    }
    if (this.clubActual() && !this.seccionDisponible(section)) { this.goTo('configuracion'); return; }
    this.activeSection.set(section);
    this.userMenuOpen.set(false);
    const socioDeRuta = this.socios().find((socio) => socio.id === this.socioRutaId);
    if (socioDeRuta) {
      this.prepararInscripcionesSocio(socioDeRuta);
    }
    if (this.actividadRutaId && this.actividades().some((actividad) => actividad.id === this.actividadRutaId)) {
      this.selectedActivityId.set(this.actividadRutaId);
    }

    if (section === 'usuarios' && this.puedeAdministrarUsuarios()) {
      this.cargarUsuarios();
    }
  }

  protected toggleSidebar(): void {
    this.sidebarOpen.update((open) => !open);
  }

  protected cerrarErrorGlobal(): void {
    this.apiErrorStore.clear();
  }

  protected toggleUserMenu(): void {
    this.userMenuOpen.update((open) => !open);
  }

  protected logout(): void {
    const limpiar = () => this.limpiarEstadoSesion();
    this.authService.logout().subscribe({
      error: limpiar,
      complete: limpiar,
    });
  }

  private limpiarEstadoSesion(): void {
    this.userMenuOpen.set(false);
    void this.router.navigate(['/login']);
    this.usuarios.set([]);
    this.clubesDisponibles.set([]);
    this.clubActivoId.set(null);
    this.clubes.set([]);
    this.socios.set([]);
    this.actividades.set([]);
    this.cuotas.set([]);
    this.estadoCuentaSocios.set([]);
    this.cuotasCargadas.set(false);
    this.dashboard.set(null);
    this.consultaSocios.set([]);
    this.consultaClubes.set([]);
    this.loginForm.reset();
  }

  protected debeCambiarPassword(): boolean {
    return this.currentUser()?.debeCambiarPassword === true;
  }

  protected cambiarPassword(): void {
    this.passwordError.set('');
    if (this.nuevaPassword !== this.confirmarNuevaPassword) {
      this.passwordError.set('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.authService.changePassword(this.passwordActual, this.nuevaPassword).subscribe({
      next: (usuario) => {
        this.sessionStore.setUser(usuario);
        this.passwordActual = '';
        this.nuevaPassword = '';
        this.confirmarNuevaPassword = '';
        this.cargarDatosIniciales(usuario);
      },
      error: (error) => this.passwordError.set(error.status === 0 ? 'No se pudo conectar. Volvé a intentar en unos momentos.' : 'No se pudo cambiar la contraseña. Usá al menos 8 caracteres y revisá la actual.'),
    });
  }

  protected cambiarPasswordDesdeConfiguracion(): void {
    this.configMensaje.set('');
    this.configError.set('');
    if (this.configNuevaPassword !== this.configConfirmarNuevaPassword) {
      this.configError.set('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.authService.changePassword(this.configPasswordActual, this.configNuevaPassword).subscribe({
      next: (usuario) => {
        this.sessionStore.setUser(usuario);
        this.configPasswordActual = '';
        this.configNuevaPassword = '';
        this.configConfirmarNuevaPassword = '';
        this.configMensaje.set('Contraseña actualizada correctamente.');
      },
      error: (error) => this.configError.set(error.status === 0 ? 'No se pudo conectar. Volvé a intentar en unos momentos.' : 'No se pudo cambiar la contraseña. Revisá la actual y usá al menos 8 caracteres.'),
    });
  }

  protected guardarPerfil(): void {
    this.perfilMensaje.set('');
    this.perfilError.set('');
    this.authService.updateProfile(this.perfilNombre, this.perfilApellido).subscribe({
      next: (usuario) => {
        this.sessionStore.setUser(usuario);
        this.cargarFormularioPerfil(usuario);
        this.perfilMensaje.set('Datos actualizados correctamente.');
      },
      error: (error) => this.perfilError.set(error.status === 0 ? 'No se pudo conectar. Volvé a intentar en unos momentos.' : 'No se pudieron actualizar los datos.'),
    });
  }

  protected puedeAdministrarUsuarios(): boolean {
    const usuario = this.currentUser();
    return usuario?.rol === 'SUPERUSUARIO' || usuario?.rol === 'ADMINISTRADOR';
  }

  protected esSuperusuario(): boolean {
    return this.currentUser()?.rol === 'SUPERUSUARIO';
  }

  protected esAdministradorClubActual(): boolean {
    const usuario = this.currentUser();
    const clubId = this.clubActivoId();
    return usuario?.rol === 'SUPERUSUARIO' || usuario?.clubes.some((club) => club.clubId === clubId && club.rol === 'ADMINISTRADOR') === true;
  }

  protected puedeOperarClubActual(): boolean {
    const usuario = this.currentUser();
    const clubId = this.clubActivoId();
    return usuario?.rol === 'SUPERUSUARIO' || usuario?.clubes.some((club) =>
      club.clubId === clubId && (club.rol === 'ADMINISTRADOR' || club.rol === 'OPERADOR')) === true;
  }

  protected nombreUsuarioActual(): string {
    const usuario = this.currentUser();
    return usuario ? `${usuario.nombre} ${usuario.apellido}` : 'Usuario';
  }

  protected inicialesUsuarioActual(): string {
    const usuario = this.currentUser();
    return usuario ? `${usuario.nombre.charAt(0)}${usuario.apellido.charAt(0)}`.toUpperCase() : 'RC';
  }

  protected togglePasswordVisibility(): void {
    this.passwordVisible.update((visible) => !visible);
  }

  protected rolVisible(rol: RolUsuario): string {
    return { SUPERUSUARIO: 'Superusuario', ADMINISTRADOR: 'Administrador', OPERADOR: 'Operador', PROFESOR: 'Profesor', CONSULTOR_GLOBAL: 'Consultor institucional' }[rol];
  }

  protected sincronizarRolNuevoUsuario(rol: RolUsuario): void {
    this.nuevoUsuario.rol = rol;
    this.nuevoUsuario.rolClub = this.rolClubEsperado(rol);
  }

  private rolClubEsperado(rol: RolUsuario): RolClub {
    return rol === 'ADMINISTRADOR' ? 'ADMINISTRADOR' : rol === 'OPERADOR' ? 'OPERADOR' : 'PROFESOR';
  }

  protected cargarUsuarios(): void {
    this.usuarioError.set('');
    this.usuarioService.listar().subscribe({
      next: (usuarios) => {
        this.usuarios.set(usuarios);
        usuarios.flatMap((usuario) => usuario.clubes).forEach((club) => this.cargarActividadesParaAsignacion(club.clubId));
      },
      error: () => this.usuarioError.set('No se pudieron cargar los usuarios. Volvé a intentar en unos momentos.'),
    });
  }

  protected crearUsuario(): void {
    this.usuarioError.set('');
    const payload = {
      ...this.nuevoUsuario,
      asignaciones: ['SUPERUSUARIO', 'CONSULTOR_GLOBAL'].includes(this.nuevoUsuario.rol) ? [] : [{
        clubId: this.nuevoUsuario.clubId,
        rolClub: this.nuevoUsuario.rolClub,
        actividadIds: [],
      }],
    };
    this.usuarioService.crear(payload).subscribe({
      next: () => {
        this.nuevoUsuario = { dni: '', nombre: '', apellido: '', rol: 'PROFESOR', clubId: this.clubActivoId(), rolClub: 'PROFESOR', passwordInicial: '' };
        this.cargarUsuarios();
      },
      error: () => this.usuarioError.set('No se pudo crear el usuario. Revisá los datos y permisos.'),
    });
  }

  protected desactivarUsuario(id: number): void {
    this.usuarioError.set('');
    this.usuarioService.desactivar(id).subscribe({
      next: (usuarioActualizado) => this.actualizarUsuarioEnLista(usuarioActualizado),
      error: () => this.usuarioError.set('No se pudo desactivar el usuario.'),
    });
  }

  protected activarUsuario(id: number): void {
    this.usuarioError.set('');
    this.usuarioService.activar(id).subscribe({
      next: (usuarioActualizado) => this.actualizarUsuarioEnLista(usuarioActualizado),
      error: () => this.usuarioError.set('No se pudo activar el usuario.'),
    });
  }

  protected editarAsignacionesUsuario(usuario: UsuarioApp): void {
    this.usuarioError.set('');
    this.usuarioAsignacionesEditando.set(usuario);
    this.asignacionesUsuarioForm = usuario.clubes.length > 0
      ? usuario.clubes.map((club) => ({ clubId: club.clubId, rolClub: club.rol, actividadIds: [...(club.actividadIds ?? [])] }))
      : [{ clubId: this.clubActivoId(), rolClub: this.rolClubEsperado(usuario.rol), actividadIds: [] }];
    this.asignacionesUsuarioForm.forEach((asignacion) => {
      if (asignacion.clubId) {
        this.cargarActividadesParaAsignacion(asignacion.clubId);
      }
    });
  }

  protected cancelarAsignacionesUsuario(): void {
    this.usuarioAsignacionesEditando.set(null);
    this.asignacionesUsuarioForm = [];
  }

  protected agregarAsignacionUsuario(): void {
    const clubId = this.clubesDisponibles().find((club) => !this.asignacionesUsuarioForm.some((asignacion) => asignacion.clubId === club.clubId))?.clubId ?? null;
    const rol = this.usuarioAsignacionesEditando()?.rol ?? 'PROFESOR';
    this.asignacionesUsuarioForm.push({ clubId, rolClub: this.rolClubEsperado(rol), actividadIds: [] });
    if (clubId) {
      this.cargarActividadesParaAsignacion(clubId);
    }
  }

  protected quitarAsignacionUsuario(index: number): void {
    this.asignacionesUsuarioForm.splice(index, 1);
  }

  protected cambiarClubAsignacion(index: number, clubId: number | null): void {
    const asignacion = this.asignacionesUsuarioForm[index];
    if (!asignacion) {
      return;
    }
    asignacion.clubId = clubId === null ? null : Number(clubId);
    asignacion.actividadIds = [];
    if (asignacion.clubId) {
      this.cargarActividadesParaAsignacion(asignacion.clubId);
    }
  }

  protected toggleActividadAsignacion(index: number, actividadId: number, checked: boolean): void {
    const asignacion = this.asignacionesUsuarioForm[index];
    if (!asignacion) {
      return;
    }
    asignacion.actividadIds = checked
      ? Array.from(new Set([...asignacion.actividadIds, actividadId]))
      : asignacion.actividadIds.filter((id) => id !== actividadId);
  }

  protected actividadesDeAsignacion(clubId: number | null): ActividadVista[] {
    return clubId ? this.actividadesPorClub()[clubId] ?? [] : [];
  }

  protected actividadAsignada(asignacion: AsignacionUsuarioForm, actividadId: number): boolean {
    return asignacion.actividadIds.includes(actividadId);
  }

  protected guardarAsignacionesUsuario(): void {
    const usuario = this.usuarioAsignacionesEditando();
    if (!usuario) {
      return;
    }
    const asignaciones = this.asignacionesUsuarioForm
      .filter((asignacion) => asignacion.clubId)
      .map((asignacion) => ({
        clubId: asignacion.clubId,
        rolClub: asignacion.rolClub,
        actividadIds: asignacion.rolClub === 'PROFESOR' ? asignacion.actividadIds : [],
      }));

    this.usuarioError.set('');
    this.usuarioService.actualizarAsignaciones(usuario.id, asignaciones).subscribe({
      next: (usuarioActualizado) => {
        this.actualizarUsuarioEnLista(usuarioActualizado);
        this.cancelarAsignacionesUsuario();
      },
      error: () => this.usuarioError.set('No se pudieron guardar las asignaciones.'),
    });
  }

  protected editarClub(club: ClubVista): void {
    if (!this.esSuperusuario()) {
      return;
    }
    this.clubError.set('');
    this.clubMensaje.set('');
    this.clubEditando.set(club);
    this.clubForm = { ...club };
    this.clubPanelAbierto.set(true);
  }

  protected nuevoClub(): void {
    if (!this.esSuperusuario()) {
      return;
    }
    this.clubError.set('');
    this.clubMensaje.set('');
    this.clubEditando.set(null);
    this.clubForm = this.crearClubVacio();
    this.clubPanelAbierto.set(true);
  }

  protected guardarClub(): void {
    const editando = this.clubEditando();
    if (!this.esSuperusuario()) {
      return;
    }

    this.clubError.set('');
    this.clubMensaje.set('');

    const payload = {
      nombre: this.clubForm.nombre,
      direccion: this.clubForm.direccion,
      logoUrl: this.clubForm.logoUrl ?? null,
      estado: this.clubForm.estado,
      tipoInstitucion: this.clubForm.tipoInstitucion,
    };
    const request = editando
      ? this.clubService.actualizar(editando.id, payload)
      : this.clubService.crear(payload);

    request.subscribe({
      next: (clubActualizado) => {
        if (editando) {
          this.clubes.update((clubes) => clubes.map((club) => club.id === clubActualizado.id ? clubActualizado : club));
        } else {
          this.clubes.update((clubes) => [...clubes, clubActualizado]);
        }
        this.sincronizarClubesDisponibles(this.clubes());
        this.clubActivoId.set(clubActualizado.id);
        this.nuevoUsuario.clubId = clubActualizado.id;
        this.cargarDatosClub();
        this.cerrarPanelClub();
        this.clubMensaje.set(editando ? 'Club actualizado correctamente.' : 'Club creado correctamente.');
      },
      error: () => this.clubError.set('No se pudo guardar el club. Revisá los datos y permisos.'),
    });
  }

  protected cargarLogoClub(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0];
    if (!archivo) {
      return;
    }
    if (!archivo.type.startsWith('image/')) {
      this.clubError.set('Seleccioná una imagen válida para el logo.');
      input.value = '';
      return;
    }
    if (archivo.size > 1_000_000) {
      this.clubError.set('El logo no puede superar 1 MB.');
      input.value = '';
      return;
    }

    const lector = new FileReader();
    lector.onload = () => {
      this.clubForm.logoUrl = String(lector.result);
      this.clubError.set('');
    };
    lector.readAsDataURL(archivo);
  }

  protected quitarLogoClub(): void {
    this.clubForm.logoUrl = null;
  }

  protected seleccionarActividadAsistencia(actividad: ActividadVista): void {
    if (this.gruposStore.tomarAsistencia(actividad)) this.goTo('asistencias');
  }

  protected cerrarPanelClub(): void {
    this.clubPanelAbierto.set(false);
    this.clubEditando.set(null);
    this.clubForm = this.crearClubVacio();
  }

  protected socioEdad(socio: SocioVista): number | null {
    return socioEdad(socio);
  }

  protected socioAvatarIniciales(socio: SocioVista): string {
    return socioIniciales(socio);
  }

  protected socioActividadesPreview(socio: SocioVista): ActividadVista[] {
    return this.sociosStore.gruposDe(socio);
  }

  /** Abre la ficha del participante (la pantalla de Socios la muestra). */
  protected prepararInscripcionesSocio(socio: SocioVista): void {
    this.sociosStore.seleccionar(socio);
  }

  protected formatearImporte(importe: number): string {
    return formatearImporte(importe);
  }

  protected talleresAsignadosTexto(club: ClubAsignado): string {
    if (club.rol === 'ADMINISTRADOR') {
      return 'Todos los talleres';
    }
    if (club.rol === 'OPERADOR') {
      return 'Todas las actividades (operación)';
    }
    const nombres = (club.actividadIds ?? [])
      .map((actividadId) => this.actividadesPorClub()[club.clubId]?.find((actividad) => actividad.id === actividadId)?.nombre)
      .filter((nombre): nombre is string => Boolean(nombre));
    return nombres.length > 0 ? nombres.join(', ') : 'Sin talleres asignados';
  }

  private restaurarSesion(): void {
    this.authService.restore().subscribe((usuario) => {
      if (!usuario) {
        void this.router.navigate(['/login']);
        return;
      }

      this.cargarFormularioPerfil(usuario);
      const rutaActual = this.router.url.split('?')[0].replace(/^\//, '');
      const permitidaProfesor = ['actividades', 'asistencias', 'configuracion'].includes(rutaActual)
        || rutaActual.startsWith('actividades/');
      const permitidaOperador = !['usuarios', 'clubes', 'solicitudes'].includes(rutaActual);
      if (rutaActual === 'login' || (usuario.rol === 'CONSULTOR_GLOBAL' && !['consulta-global', 'configuracion'].includes(rutaActual)) || (usuario.rol === 'PROFESOR' && !permitidaProfesor)
        || (usuario.rol === 'OPERADOR' && !permitidaOperador)) {
        void this.router.navigate([usuario.rol === 'CONSULTOR_GLOBAL' ? '/consulta-global' : usuario.rol === 'PROFESOR' ? '/actividades' : '/dashboard']);
      }
      this.cargarDatosIniciales(usuario);
    });
  }

  /**
   * Carga los datos de trabajo después de iniciar sesión. Si el usuario todavía debe
   * cambiar la contraseña inicial no se pide nada: se carga al guardar la nueva.
   */
  private cargarDatosIniciales(usuario: UsuarioApp): void {
    if (usuario.debeCambiarPassword) {
      return;
    }
    if (usuario.rol === 'CONSULTOR_GLOBAL') this.cargarConsultaGlobal();
    else this.cargarClubes();
    if (this.puedeAdministrarUsuarios()) {
      this.cargarUsuarios();
    }
  }

  private cargarClubes(): void {
    this.clubService.listar().subscribe({
      next: (clubes) => {
        this.clubes.set(clubes);
        this.sincronizarClubesDisponibles(clubes);
        const clubInicial = this.clubesDisponibles()[0]?.clubId ?? null;
        this.clubActivoId.set(clubInicial);
        this.nuevoUsuario.clubId = clubInicial;
        if (clubInicial) {
          this.cargarDatosClub();
        } else {
          this.cargarDatosClub();
          if (this.esSuperusuario()) {
            this.goTo('clubes');
          }
        }
      },
      error: () => this.dataError.set('No se pudieron cargar los clubes.'),
    });
  }

  private sincronizarClubesDisponibles(clubes: ClubVista[]): void {
    this.clubesDisponibles.set(clubes.map((club) => ({
      clubId: club.id,
      clubNombre: club.nombre,
      logoUrl: club.logoUrl ?? null,
      rol: 'ADMINISTRADOR' as RolClub,
      actividadIds: [],
    })));
  }

  private cargarDatosClub(socioSeleccionadoId?: number): void {
    this.dataError.set('');
    this.socios.set([]);
    this.actividades.set([]);
    this.socioActividades.set({});
    this.cuotas.set([]);
    this.historialIntegral.set([]);
    this.cuotasCargadas.set(false);
    this.dashboard.set(null);
    this.socioSeleccionado.set(null);
    this.configModulos = [...(this.clubActual()?.modulos ?? MODULOS_LEGACY)];
    this.configParticipantes = this.clubActual()?.nombreParticipantes ?? 'SOCIOS';
    this.selectedActivityId.set(null);
    if (!this.seccionDisponible(this.activeSection())) this.goTo('configuracion');
    if (this.tiposGrupo().length > 0) this.cargarActividades();
    if (this.currentUser()?.rol === 'PROFESOR') {
      return;
    }
    if (this.moduloActivo('PARTICIPANTES')) this.cargarSocios(socioSeleccionadoId);
    if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
    this.cargarDashboard();
  }

  private cargarSocios(socioSeleccionadoId?: number): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    this.socioService.listar(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (socios) => {
        this.socios.set(socios);
        const socioObjetivoId = socioSeleccionadoId ?? this.socioRutaId;
        const socioParaSeleccionar = socios.find((socio) => socio.id === socioObjetivoId) ?? socios[0];
        if (!this.socioSeleccionado() && socioParaSeleccionar) {
          this.prepararInscripcionesSocio(socioParaSeleccionar);
        }
        if (!this.esBomberos()) {
          this.cargarActividadesDeSocios(socios);
        }
      },
      error: () => this.dataError.set('No se pudieron cargar los socios.'),
    });
  }

  /** Grupos de todos los socios del club en un solo pedido (antes era uno por socio). */
  private cargarActividadesDeSocios(socios: SocioVista[]): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }

    this.socioActividades.set({});
    this.actividadService.gruposPorSocio(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (porSocio) => {
        const actividades: Record<number, ActividadVista[]> = {};
        socios.forEach((socio) => (actividades[socio.id] = []));
        porSocio.forEach(({ socioId, grupos }) => (actividades[socioId] = grupos));
        this.sociosStore.guardarGruposDeTodos(actividades);
      },
    });
  }

  /**
   * Para lecturas de datos de un club: se cancelan si el usuario cambia de club y,
   * por las dudas, se descarta cualquier respuesta que no sea del club activo.
   */
  private delClubActivo<T>(clubId: number): MonoTypeOperatorFunction<T> {
    return pipe(takeUntil(this.cambioDeClub$), filter(() => this.clubActivoId() === clubId));
  }

  private cargarActividades(): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    this.actividadService.listarGrupos(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (actividades) => {
        this.actividades.set(actividades);
        const actividadRuta = actividades.find((actividad) => actividad.id === this.actividadRutaId);
        if (actividadRuta || !this.selectedActivityId() && actividades.length > 0) {
          this.selectedActivityId.set(actividadRuta?.id ?? actividades.find(grupo => this.asistenciaDisponible(grupo))?.id ?? null);
        }
      },
      error: () => this.dataError.set('No se pudieron cargar las actividades.'),
    });
  }

  private cargarActividadesParaAsignacion(clubId: number): void {
    if (this.actividadesPorClub()[clubId]) {
      return;
    }
    this.actividadService.listarGrupos(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (actividades) => this.actividadesPorClub.update((actual) => ({ ...actual, [clubId]: actividades })),
      error: () => this.usuarioError.set('No se pudieron cargar los talleres del club.'),
    });
  }

  private cargarCuotas(): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    this.cuotaService.listar(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (cuotas) => {
        this.cuotas.set(cuotas);
        this.cuotasCargadas.set(true);
      },
      error: () => {
        this.cuotasCargadas.set(true);
        this.dataError.set('No se pudieron cargar las cuotas.');
      },
    });
    this.socioService.listarHistorialIntegral(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (historial) => this.historialIntegral.set(historial),
      error: () => this.dataError.set('No se pudo cargar el historial de cuotas importadas.'),
    });
    this.cuotaService.estadoSocios(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (estadoCuenta) => this.estadoCuentaSocios.set(estadoCuenta),
      error: () => this.dataError.set('No se pudo cargar el estado de cuenta de los socios.'),
    });
  }

  private cargarDashboard(): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    this.dashboardError.set('');
    this.dashboardService.cargar(clubId, this.periodoActualIso()).pipe(this.delClubActivo(clubId)).subscribe({
      next: (dashboard) => this.dashboard.set(dashboard),
      error: () => {
        this.dashboardError.set('No se pudo cargar el dashboard.');
        this.dataError.set('No se pudo cargar el dashboard.');
      },
    });
    this.cargarSolicitudesPendientes(clubId);
  }

  private cargarSolicitudesPendientes(clubId: number): void {
    this.solicitudesPendientes.set(0);
    if (!this.esAdministradorClubActual() || !this.moduloActivo('PARTICIPANTES')) {
      return;
    }
    this.solicitudesResumenService.pendientes(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (pagina) => { if (this.clubActivoId() === clubId) this.solicitudesPendientes.set(pagina.total); },
      error: () => this.solicitudesPendientes.set(0),
    });
  }

  protected reintentarDashboard(): void {
    this.dataError.set('');
    this.cargarDashboard();
  }

  protected irDesdeHoy(seccion: string): void {
    this.goTo(seccion);
  }

  protected buscarDesdeHoy(texto: string): void {
    const resultado = resolverBusqueda(texto, (seccion) => this.seccionDisponible(seccion));
    if (!resultado) return;
    if (resultado.tipo === 'seccion') {
      this.goTo(resultado.seccion);
      return;
    }
    if (this.seccionDisponible('socios')) {
      this.socioBusqueda.set(resultado.texto);
      this.goTo('socios');
    }
  }

  protected abrirGrupoDesdeHoy(grupo: GrupoHoy): void {
    const actividad = this.actividades().find((item) => item.id === grupo.id);
    if (!actividad) return;
    if (grupo.tipoAccion === 'asistencia') {
      this.seleccionarActividadAsistencia(actividad);
      return;
    }
    void this.router.navigateByUrl(`/actividades/${actividad.id}`);
  }

  protected alternarMenuMovil(): void {
    this.menuMovilAbierto.update((abierto) => !abierto);
  }

  private cargarFormularioPerfil(usuario: UsuarioApp): void {
    this.perfilNombre = usuario.nombre;
    this.perfilApellido = usuario.apellido;
  }

  private actualizarUsuarioEnLista(usuarioActualizado: UsuarioApp): void {
    this.usuarios.update((usuarios) => usuarios.map((usuario) => usuario.id === usuarioActualizado.id ? usuarioActualizado : usuario));
  }

  private crearClubVacio(): ClubVista {
    return {
      id: 0,
      nombre: '',
      direccion: '',
      logoUrl: null,
      estado: 'ACTIVO',
      tipoInstitucion: 'CLUB',
    };
  }

  private normalizarBarras(datos: { valor: number }[]): number[] {
    const max = Math.max(1, ...datos.map((item) => item.valor));
    return datos.map((item) => Math.max(8, Math.round((item.valor / max) * 100)));
  }

  private periodoActualIso(): string {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  }

  protected fechaCumpleTexto(fecha: Date): string {
    return `${fecha.getDate()} de ${nombreMes(fecha)}`;
  }
}
