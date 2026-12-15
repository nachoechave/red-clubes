import { CommonModule } from '@angular/common';
import { Component, DestroyRef, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MonoTypeOperatorFunction, Subject, filter, finalize, pipe, takeUntil } from 'rxjs';
import { AuthSessionStore } from './core/auth/auth-session.store';
import { AuthService } from './core/auth/auth.service';
import { ClubAsignado, RolClub, RolUsuario, UsuarioApp } from './core/auth/auth.models';
import { ActividadVista, AsignacionUsuarioForm, AsistenciaVista, ClubVista, CuotaResumenSocio, CuotaVista, DashboardData, EstadoActividad, EstadoAsistencia, EstadoCuentaSocioVista, EstadoSocio, ImportacionDeudaHistoricaVista, ImportacionSociosVista, MedioPago, PagoVista, ReportesData, SocioVista } from './core/models/gestion.models';
import { ClubService } from './features/clubes/club.service';
import { ConsultaGlobalService, ClubConsulta, SocioConsulta } from './features/consulta-global/consulta-global.service';
import { SocioService, ImportacionIntegralResultado, HistorialCuotaImportada } from './features/socios/socio.service';
import { ActividadService } from './features/actividades/actividad.service';
import { InscripcionService } from './features/inscripciones/inscripcion.service';
import { CuotaService } from './features/cuotas/cuota.service';
import { PagoService } from './features/cuotas/pago.service';
import { AsistenciaService } from './features/asistencias/asistencia.service';
import { DashboardService } from './features/dashboard/dashboard.service';
import { ReporteService } from './features/reportes/reporte.service';
import { UsuarioService } from './features/usuarios/usuario.service';
import { ApiErrorStore } from './core/errors/api-error.store';
import { SolicitudesComponent } from './features/solicitudes/solicitudes';
import { SolicitudesResumenService } from './features/solicitudes/solicitudes-resumen.service';
import { HoyComponent } from './features/hoy/hoy';
import { AtajoHoy, GrupoHoy, PendienteHoy, plural, programaDeHoy, resolverBusqueda } from './features/hoy/hoy.logic';
import { ModuloClub, NombreParticipantes, TipoGrupo } from './core/models/gestion.models';
import { etiquetaParticipantes, moduloHabilitado, seccionHabilitada, TIPOS_GRUPO, MODULOS_LEGACY } from './core/models/club-config';
import {
  LucideBuilding2,
  LucideTriangleAlert,
  LucideCalendarDays,
  LucideChartNoAxesColumnIncreasing,
  LucideCirclePercent,
  LucideClipboardCheck,
  LucideDumbbell,
  LucideHeartHandshake,
  LucideHeartPulse,
  LucideHouse,
  LucideKey,
  LucideMusic,
  LucidePalette,
  LucideSettings,
  LucideTheater,
  LucideUserRoundCheck,
  LucideUserPlus,
  LucideUserX,
  LucideUsers,
  LucideWalletCards,
} from '@lucide/angular';

const lucideIcons = [
  LucideBuilding2,
  LucideTriangleAlert,
  LucideCalendarDays,
  LucideChartNoAxesColumnIncreasing,
  LucideCirclePercent,
  LucideClipboardCheck,
  LucideDumbbell,
  LucideHeartHandshake,
  LucideHeartPulse,
  LucideHouse,
  LucideKey,
  LucideMusic,
  LucidePalette,
  LucideSettings,
  LucideTheater,
  LucideUserPlus,
  LucideUserRoundCheck,
  LucideUserX,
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
  styleUrls: ['./app.css', './app-legacy-features.css', './app-redesign.css']
})
export class App {
  private readonly authService = inject(AuthService);
  private readonly sessionStore = inject(AuthSessionStore);
  private readonly router = inject(Router);
  private readonly clubService = inject(ClubService);
  private readonly socioService = inject(SocioService);
  private readonly actividadService = inject(ActividadService);
  private readonly inscripcionService = inject(InscripcionService);
  private readonly cuotaService = inject(CuotaService);
  private readonly pagoService = inject(PagoService);
  private readonly asistenciaService = inject(AsistenciaService);
  private readonly dashboardService = inject(DashboardService);
  private readonly solicitudesResumenService = inject(SolicitudesResumenService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly reporteService = inject(ReporteService);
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
  protected clubesDisponibles = signal<ClubAsignado[]>([]);
  protected clubActivoId = signal<number | null>(null);
  protected clubes = signal<ClubVista[]>([]);
  protected socios = signal<SocioVista[]>([]);
  protected actividades = signal<ActividadVista[]>([]);
  protected socioActividades = signal<Record<number, ActividadVista[]>>({});
  protected cuotas = signal<CuotaVista[]>([]);
  protected estadoCuentaSocios = signal<EstadoCuentaSocioVista[]>([]);
  protected pagosPorCuota = signal<Partial<Record<number, PagoVista[]>>>({});
  protected cuotaPagosAbiertaId = signal<number | null>(null);
  protected cuotasCargadas = signal(false);
  protected asistencia = signal<AsistenciaVista[]>([]);
  protected dashboard = signal<DashboardData | null>(null);
  protected dashboardError = signal('');
  protected solicitudesPendientes = signal(0);
  protected ahora = signal(new Date());
  protected menuMovilAbierto = signal(false);
  protected reportes = signal<ReportesData | null>(null);
  protected usuarioError = signal('');
  protected clubError = signal('');
  protected clubMensaje = signal('');
  protected socioBusqueda = signal('');
  protected socioApellidoFiltro = signal('');
  protected socioEstadoFiltro = signal('TODOS');
  protected socioActividadFiltro = signal('TODAS');
  protected socioEdadFiltro = signal('TODOS');
  protected socioSeleccionado = signal<SocioVista | null>(null);
  protected socioEditando = signal<SocioVista | null>(null);
  protected socioForm: SocioVista = this.crearSocioVacio();
  protected nuevoSocioForm: SocioVista = this.crearSocioVacio();
  protected historialIntegral = signal<HistorialCuotaImportada[]>([]);
  protected mostrarHistorialIntegral = signal(false);
  protected archivoIntegral = signal<File | null>(null);
  protected anioIntegral = signal(2026);
  protected resultadoIntegral = signal<ImportacionIntegralResultado | null>(null);
  protected importacionIntegralCargando = signal(false);
  protected archivoSociosImportacion = signal<File | null>(null);
  protected importacionSocios = signal<ImportacionSociosVista | null>(null);
  protected importacionSociosCargando = signal(false);
  protected clubPanelAbierto = signal(false);
  protected clubEditando = signal<ClubVista | null>(null);
  protected clubForm: ClubVista = this.crearClubVacio();
  protected socioActividadesSeleccionadas = signal<number[]>([]);
  protected selectedActivityId = signal<number | null>(null);
  protected selectedAttendanceDate = signal(this.fechaActualIso());
  protected asistenciaBusqueda = signal('');
  protected asistenciaEstadoFiltro = signal('TODOS');
  protected selectedMember = signal('TODOS');
  protected cuotaPeriodo = this.periodoActualIso();
  protected cuotaPeriodoFiltro = 'TODOS';
  protected cuotaEstadoFiltro = 'TODOS';
  protected cuotaImporte = 6500;
  protected cuotaVencimiento = `${this.periodoActualIso()}-10`;
  protected reporteAnio = new Date().getFullYear();
  protected reporteDesde = '';
  protected reporteHasta = '';
  protected reporteActividadId = 'TODAS';
  protected reporteEstadoSocio = 'TODOS';
  protected medioPago: MedioPago = 'EFECTIVO';
  protected pagoImportes: Record<number, number> = {};
  protected motivoAnulacionPago = '';
  protected cuotaMensaje = signal('');
  protected archivoDeudaHistorica = signal<File | null>(null);
  protected importacionDeudaHistorica = signal<ImportacionDeudaHistoricaVista | null>(null);
  protected importacionDeudaCargando = signal(false);
  protected dataError = signal('');
  protected clubActual = computed(() => this.clubes().find(club => club.id === this.clubActivoId()));
  protected participantesLabel = computed(() => etiquetaParticipantes(this.clubActual()));
  protected tiposGrupo = computed(() => TIPOS_GRUPO.filter(tipo => this.moduloActivo(tipo.modulo)));
  protected grupoTipoFiltro = signal<TipoGrupo | 'TODOS'>('TODOS');
  protected gruposVisibles = computed(() => this.actividades().filter(grupo =>
    this.tiposGrupo().some(tipo => tipo.tipo === (grupo.tipo ?? 'ACTIVIDAD')) &&
    (this.grupoTipoFiltro() === 'TODOS' || grupo.tipo === this.grupoTipoFiltro())));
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
    return this.moduloActivo('ASISTENCIAS') && grupo.asistenciaHabilitada !== false;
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
  protected nuevaActividad = {
    tipo: 'ACTIVIDAD' as TipoGrupo,
    disciplina: '', anioCategoria: '', asistenciaHabilitada: true,
    nombre: '',
    profesor: '',
    profesorUsuarioId: null as number | null,
    dias: '',
    categoria: 'Bienestar',
    icono: 'check',
    cupo: 20 as number | null,
  };
  protected actividadEditando = signal<ActividadVista | null>(null);
  protected actividadForm = {
    tipo: 'ACTIVIDAD' as TipoGrupo,
    disciplina: '', anioCategoria: '', asistenciaHabilitada: true,
    nombre: '',
    profesor: '',
    profesorUsuarioId: null as number | null,
    dias: '',
    categoria: 'Bienestar',
    icono: 'check',
    cupo: 20 as number | null,
    estado: 'ACTIVA' as EstadoActividad,
  };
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
  protected readonly diasSemana = ['Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado', 'Domingo'];
  protected nuevaActividadDia = 'Martes';
  protected nuevaActividadHora = '10:00';
  protected actividadFormDia = 'Martes';
  protected actividadFormHora = '10:00';

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe((event) => this.activarSeccionDesdeUrl(event.urlAfterRedirects));
    const reloj = setInterval(() => this.ahora.set(new Date()), 60_000);
    this.destroyRef.onDestroy(() => clearInterval(reloj));
    this.restaurarSesion();
  }

  @HostListener('document:keydown.escape')
  protected cerrarSuperficiesConEscape(): void {
    this.userMenuOpen.set(false);
    if (this.socioEditando()) {
      this.cerrarPanelSocio();
    }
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
    : item.id === 'actividades' ? (this.tiposGrupo().length === 1 ? ({ ACTIVIDAD: 'Actividades', TALLER: 'Talleres', CATEGORIA_DEPORTIVA: 'Categorías' }[this.tiposGrupo()[0].tipo]) : 'Grupos') : item.label })));

  protected sectionTitle = computed(() => this.navItems().find((item) => item.id === this.activeSection())?.label ?? 'Inicio');
  protected institucionesLabel = computed(() => this.esSuperusuario() ? 'Clubes' : this.clubes().length > 1 ? 'Mis instituciones' : 'Mi institución');
  protected actualizarTrasSolicitud(): void {
    this.cargarSocios(); this.cargarDashboard();
    if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
  }

  protected sociosFiltrados = computed(() => {
    const busqueda = this.socioBusqueda().trim().toLowerCase();
    const apellido = this.socioApellidoFiltro().trim().toLowerCase();
    const estado = this.socioEstadoFiltro();
    const actividad = this.socioActividadFiltro();
    const edad = this.socioEdadFiltro();

    return this.socios().filter((socio) => {
      const coincideEstado = estado === 'TODOS' || socio.estado === estado;
      const coincideApellido = !apellido || socio.apellido.toLowerCase().includes(apellido);
      const coincideActividad = actividad === 'TODAS' || this.socioActividadesPreview(socio).some((item) => item.nombre === actividad);
      const coincideEdad = edad === 'TODOS' || this.coincideRangoEdad(this.socioEdad(socio), edad);
      const texto = `${socio.nombre} ${socio.apellido} ${socio.dni} ${socio.telefono}`.toLowerCase();
      return coincideEstado && coincideApellido && coincideActividad && coincideEdad && (!busqueda || texto.includes(busqueda));
    });
  });

  // Declaraciones históricas: no tienen importe, vencimiento ni comprobante contable.
  // Nunca se agregan a deudaTotal ni a los indicadores de recaudación.
  protected historialCuotasFiltrado = computed(() => {
    const socioId = this.selectedMember();
    const busqueda = this.socioBusqueda().trim().toLowerCase();
    return this.historialIntegral()
      .filter((registro) => socioId === 'TODOS' || String(registro.socioId) === socioId)
      .filter((registro) => {
        const texto = `${registro.socio} ${registro.dni} ${registro.periodo} ${registro.estado}`.toLowerCase();
        return !busqueda || texto.includes(busqueda);
      })
      .sort((a, b) => b.periodo.localeCompare(a.periodo) || a.socio.localeCompare(b.socio));
  });

  // Los CSV históricos no incluyen vencimiento. "No pagó" no equivale a deuda vencida.
  protected periodoActualHistorico(): string {
    const fecha = new Date();
    const partes = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Argentina/Buenos_Aires', year: 'numeric', month: '2-digit',
    }).formatToParts(fecha);
    const anio = partes.find(p => p.type === 'year')?.value ?? String(fecha.getFullYear());
    const mes = partes.find(p => p.type === 'month')?.value ?? String(fecha.getMonth() + 1).padStart(2, '0');
    return `${anio}-${mes}`;
  }

  protected estadoMensualDeclarado(registro: HistorialCuotaImportada): string {
    if (registro.estado === 'PAGADO') return 'Pago informado (CSV)';
    const actual = this.periodoActualHistorico();
    if (registro.periodo > actual) return 'Mes futuro · sin pago informado';
    if (registro.periodo === actual) return 'Mes en curso · sin pago informado';
    return 'Sin pago informado (vencimiento desconocido)';
  }

  protected periodosHistoricosSinPago(socioId: number): { anteriores: number; actual: number; futuros: number } {
    const periodo = this.periodoActualHistorico();
    const registros = this.historialIntegral().filter(item => item.socioId === socioId && item.estado === 'PENDIENTE');
    return {
      anteriores: registros.filter(item => item.periodo < periodo).length,
      actual: registros.filter(item => item.periodo === periodo).length,
      futuros: registros.filter(item => item.periodo > periodo).length,
    };
  }

  protected resumenHistoricoPorSocio = computed(() => {
    const mapa = new Map<number, { pagadas: number; pendientes: number; ultimoPeriodo: string | null }>();
    for (const registro of this.historialIntegral()) {
      const actual = mapa.get(registro.socioId) ?? { pagadas: 0, pendientes: 0, ultimoPeriodo: null };
      if (registro.estado === 'PAGADO') actual.pagadas++;
      if (registro.estado === 'PENDIENTE') actual.pendientes++;
      if (actual.ultimoPeriodo === null || registro.periodo > actual.ultimoPeriodo) actual.ultimoPeriodo = registro.periodo;
      mapa.set(registro.socioId, actual);
    }
    return mapa;
  });

  protected cuotasFiltradas = computed(() => {
    const socioId = this.selectedMember();
    const busqueda = this.socioBusqueda().trim().toLowerCase();
    return this.cuotas().filter((cuota) => {
      const coincideSocio = socioId === 'TODOS' || String(cuota.socioId) === socioId;
      const coincidePeriodo = this.cuotaPeriodoFiltro === 'TODOS' || cuota.periodo === this.cuotaPeriodoFiltro || cuota.mes === this.cuotaPeriodoFiltro;
      const coincideEstado = this.cuotaEstadoFiltro === 'TODOS' || cuota.estado === this.cuotaEstadoFiltro;
      const texto = `${cuota.socioNombre} ${cuota.socioDni} ${cuota.mes} ${cuota.estado}`.toLowerCase();
      return coincideSocio && coincidePeriodo && coincideEstado && (!busqueda || texto.includes(busqueda));
    });
  });

  protected periodosCuotas = computed(() => Array.from(new Set(this.cuotas().map((cuota) => cuota.periodo ?? cuota.mes))).sort().reverse());

  protected cuotasResumenSocios = computed(() => {
    const busqueda = this.socioBusqueda().trim().toLowerCase();

    return this.socios()
      .filter((socio) => {
        const texto = `${socio.nombre} ${socio.apellido} ${socio.dni} ${socio.telefono}`.toLowerCase();
        return !busqueda || texto.includes(busqueda);
      })
      .map((socio) => {
        const cuotasSocio = this.cuotas().filter((cuota) => cuota.socioId === socio.id);
        const pendientes = cuotasSocio.filter((cuota) => cuota.estado !== 'PAGADA').length;
        const ultimaCuota = [...cuotasSocio].sort((a, b) => b.vencimiento.localeCompare(a.vencimiento))[0];

        return {
          socioId: socio.id,
          socioNombre: `${socio.nombre} ${socio.apellido}`,
          socioDni: socio.dni,
          estado: pendientes === 0 ? 'AL_DIA' : 'NO_AL_DIA',
          pendientes,
          ultimoMes: ultimaCuota?.mes ?? 'Sin cuotas',
        } satisfies CuotaResumenSocio;
      });
  });

  protected deudores = computed(() => {
    const busqueda = this.socioBusqueda().trim().toLowerCase();
    return this.estadoCuentaSocios()
      .filter((estado) => !estado.alDia)
      .filter((estado) => {
        const texto = `${estado.socioNombre} ${estado.socioDni} ${estado.numeroSocio ?? ''}`.toLowerCase();
        return !busqueda || texto.includes(busqueda);
      })
      .sort((a, b) => b.deudaTotal - a.deudaTotal);
  });

  protected deudaTotalDeudores = computed(() => this.deudores().reduce((total, socio) => total + socio.deudaTotal, 0));
  protected cuotasVencidasEstadoCuenta = computed(() => this.estadoCuentaSocios().reduce((total, socio) => total + socio.cuotasVencidas, 0));
  protected sociosAlDiaEstadoCuenta = computed(() => this.estadoCuentaSocios().filter((socio) => socio.alDia).length);

  protected sociosMorosos = computed(() => {
    if (!this.cuotasCargadas()) {
      return this.dashboard()?.morosos ?? 0;
    }

    return this.cuotasResumenSocios().filter((resumen) => resumen.estado === 'NO_AL_DIA').length;
  });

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
  protected sociosRecientesDelClub = computed(() => this.dashboard()?.sociosRecientes ?? []);
  protected sociosActivosClub = computed(() => this.socios().filter((socio) => socio.estado === 'ACTIVO').length);
  protected sociosInactivosClub = computed(() => this.socios().filter((socio) => socio.estado === 'INACTIVO').length);
  protected totalDeudaClub = computed(() => this.cuotas().filter((cuota) => cuota.estado !== 'PAGADA' && cuota.estado !== 'ANULADA').reduce((total, cuota) => total + cuota.saldoPendiente, 0));
  protected cantidadCuotasDeuda = computed(() => this.cuotas().filter((cuota) => cuota.estado !== 'PAGADA' && cuota.estado !== 'ANULADA').length);
  protected actividadesActivasClub = computed(() => this.actividades().filter((actividad) => actividad.estado === 'ACTIVA').length);
  protected cupoTotalActividades = computed(() => this.actividades().reduce((total, actividad) => total + (actividad.cupo ?? 0), 0));
  protected inscriptosTotalActividades = computed(() => this.actividades().reduce((total, actividad) => total + actividad.inscriptos, 0));
  protected profesoresDelClubActual = computed(() => {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return [];
    }

    return this.usuarios()
      .filter((usuario) => usuario.estado === 'ACTIVO')
      .filter((usuario) => usuario.rol === 'PROFESOR')
      .filter((usuario) => usuario.clubes.some((club) => club.clubId === clubId && club.rol === 'PROFESOR'))
      .sort((a, b) => `${a.apellido} ${a.nombre}`.localeCompare(`${b.apellido} ${b.nombre}`));
  });
  protected responsablesDelClubActual = computed(() => this.usuarios()
    .filter(usuario => usuario.estado === 'ACTIVO' && usuario.clubes.some(club => club.clubId === this.clubActivoId())));
  protected deudaPorEstado = computed(() => ({
    pendiente: this.cuotas().filter((cuota) => cuota.estado === 'PENDIENTE').reduce((total, cuota) => total + cuota.saldoPendiente, 0),
    vencida: this.cuotas().filter((cuota) => cuota.estado === 'VENCIDA').reduce((total, cuota) => total + cuota.saldoPendiente, 0),
  }));
  protected totalDeudaPeriodo = computed(() => this.deudaPorEstado().pendiente + this.deudaPorEstado().vencida);
  protected porcentajeCobranza = computed(() => {
    const cobrado = this.dashboard()?.totalCobrado ?? 0;
    const total = cobrado + this.totalDeudaPeriodo();
    return total > 0 ? Math.round((cobrado / total) * 100) : 0;
  });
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
  protected asistenciaBars = computed(() => this.normalizarBarras(this.dashboard()?.asistenciaMensual ?? this.reportes()?.asistenciaMensual ?? []));
  protected cumpleaniosDelMes = computed(() => {
    const mesActual = new Date().getMonth();
    return this.socios()
      .map((socio) => {
        const nacimiento = this.fechaNacimientoSocio(socio);
        const edad = this.socioEdad(socio);
        return nacimiento && edad !== null ? { socio, nacimiento, edad } : null;
      })
      .filter((cumple): cumple is { socio: SocioVista; nacimiento: Date; edad: number } => cumple !== null && cumple.nacimiento.getMonth() === mesActual)
      .sort((a, b) => a.nacimiento.getDate() - b.nacimiento.getDate())
      .slice(0, 4);
  });
  protected socioPreview = computed(() => this.socioSeleccionado() ?? this.sociosFiltrados()[0] ?? null);
  protected actividadesFiltro = computed(() => {
    const nombres = new Set<string>();
    Object.values(this.socioActividades()).forEach((actividades) => actividades.forEach((actividad) => nombres.add(actividad.nombre)));
    return Array.from(nombres).length > 0 ? Array.from(nombres) : this.actividades().map((actividad) => actividad.nombre);
  });
  protected actividadesParaAsistencia = computed(() => this.actividades().filter((actividad) => this.asistenciaDisponible(actividad) && this.esFechaDeClase(actividad.dias, this.selectedAttendanceDate())));
  protected actividadSeleccionada = computed(() => this.actividades().find((actividad) => actividad.id === this.selectedActivityId()) ?? null);
  protected actividadDetalleRuta = computed(() => this.actividadRutaId
    ? this.actividades().find((actividad) => actividad.id === this.actividadRutaId) ?? null
    : null);
  protected asistenciaFiltrada = computed(() => {
    const busqueda = this.asistenciaBusqueda().trim().toLowerCase();
    const estado = this.asistenciaEstadoFiltro();

    return this.asistencia().filter((item) => {
      const coincideEstado = estado === 'TODOS' || item.estado === estado;
      const texto = `${item.socioNombre} ${item.socioDni} ${item.socioTelefono}`.toLowerCase();
      return coincideEstado && (!busqueda || texto.includes(busqueda));
    });
  });
  protected asistenciaPresentes = computed(() => this.asistencia().filter((item) => item.estado === 'PRESENTE').length);
  protected asistenciaAusentes = computed(() => this.asistencia().filter((item) => item.estado === 'AUSENTE').length);
  protected asistenciaJustificadas = computed(() => this.asistencia().filter((item) => item.estado === 'JUSTIFICADO').length);
  protected asistenciaPorcentaje = computed(() => {
    const total = this.asistencia().length;
    return total === 0 ? 0 : Math.round((this.asistenciaPresentes() / total) * 100);
  });
  protected esFechaDeClaseSeleccionada = computed(() => {
    const actividad = this.actividadSeleccionada();
    return actividad && this.asistenciaDisponible(actividad) ? this.esFechaDeClase(actividad.dias, this.selectedAttendanceDate()) : false;
  });
  protected puedeEditarAsistencia = computed(() => {
    if (!this.esFechaDeClaseSeleccionada()) {
      return false;
    }

    return this.puedeOperarClubActual() || this.selectedAttendanceDate() === this.fechaActualIso();
  });
  protected avisoAsistencia = computed(() => {
    if (!this.actividadSeleccionada()) {
      return 'Seleccioná una actividad para tomar asistencia.';
    }
    if (!this.esFechaDeClaseSeleccionada()) {
      return 'La fecha elegida no corresponde a los días de clase de esta actividad.';
    }
    if (!this.puedeOperarClubActual() && this.selectedAttendanceDate() !== this.fechaActualIso()) {
      return 'Los profesores solo pueden guardar asistencia el día de la clase.';
    }
    return '';
  });

  protected nombreClubActivo(): string {
    const clubActivoId = this.clubActivoId();
    return this.clubesDisponibles().find((club) => club.clubId === clubActivoId)?.clubNombre ?? 'Sin club';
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
    this.nuevoSocioForm = this.crearSocioVacio();
    this.selectedMember.set('TODOS');
    this.cerrarPanelSocio();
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
    if (section === 'actividades' && this.puedeAdministrarUsuarios()) {
      this.cargarUsuarios();
    }
    if (section === 'asistencias') {
      this.cargarAsistencia();
    }
    if (section === 'reportes') {
      this.cargarReportes();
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
    this.asistencia.set([]);
    this.dashboard.set(null);
    this.reportes.set(null);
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

  protected verSocio(socio: SocioVista): void {
    this.socioSeleccionado.set(socio);
  }

  protected editarSocio(socio: SocioVista): void {
    this.dataError.set('');
    this.socioEditando.set(socio);
    this.socioForm = { ...socio };
  }

  protected prepararInscripcionesSocio(socio: SocioVista): void {
    this.verSocio(socio);
    this.socioActividadesSeleccionadas.set((this.socioActividades()[socio.id] ?? []).map((actividad) => actividad.id));
    this.cargarActividadesDeSocio(socio);
  }

  protected guardarSocioEditado(): void {
    const clubId = this.clubActivoId();
    const editando = this.socioEditando();
    if (!clubId || !editando) {
      return;
    }
    this.dataError.set('');

    if (!this.socioForm.nombre.trim() || !this.socioForm.apellido.trim() || !this.socioForm.dni.trim()) {
      this.dataError.set('Completá nombre, apellido y DNI para guardar los cambios.');
      return;
    }

    const payload = {
      nombre: this.socioForm.nombre.trim(),
      apellido: this.socioForm.apellido.trim(),
      dni: this.socioForm.dni.trim(),
      email: this.socioForm.email.trim(),
      fechaNacimiento: this.normalizarFechaFormulario(this.socioForm.fechaNacimiento),
      telefono: this.socioForm.telefono.trim(),
      direccion: this.socioForm.direccion.trim(),
      emergenciaNombre: this.socioForm.emergenciaNombre.trim(),
      emergenciaTelefono: this.socioForm.emergenciaTelefono.trim(),
      emergenciaRelacion: this.socioForm.emergenciaRelacion.trim(),
      estado: this.socioForm.estado,
    };

    this.socioService.actualizar(clubId, editando.id, payload).subscribe({
      next: (socioActualizado) => {
        this.cerrarPanelSocio();
        this.cargarDatosClub(socioActualizado.id);
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo guardar el socio.'),
    });
  }

  protected guardarNuevoSocio(): void {
    const clubId = this.clubActivoId();
    this.dataError.set('');

    if (!clubId || !this.nuevoSocioForm.nombre.trim() || !this.nuevoSocioForm.apellido.trim() || !this.nuevoSocioForm.dni.trim()) {
      this.dataError.set('Completá nombre, apellido y DNI para guardar el socio.');
      return;
    }

    const payload = {
      nombre: this.nuevoSocioForm.nombre.trim(),
      apellido: this.nuevoSocioForm.apellido.trim(),
      dni: this.nuevoSocioForm.dni.trim(),
      email: this.nuevoSocioForm.email.trim(),
      fechaNacimiento: this.normalizarFechaFormulario(this.nuevoSocioForm.fechaNacimiento),
      telefono: this.nuevoSocioForm.telefono.trim(),
      direccion: this.nuevoSocioForm.direccion.trim(),
      emergenciaNombre: this.nuevoSocioForm.emergenciaNombre.trim(),
      emergenciaTelefono: this.nuevoSocioForm.emergenciaTelefono.trim(),
      emergenciaRelacion: this.nuevoSocioForm.emergenciaRelacion.trim(),
      estado: this.nuevoSocioForm.estado,
    };

    this.socioService.crear(clubId, payload).subscribe({
      next: (socioCreado) => {
        this.nuevoSocioForm = this.crearSocioVacio();
        this.goTo('socios');
        this.cargarDatosClub(socioCreado.id);
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo crear el socio. Revisá los datos y permisos.'),
    });
  }

  protected consultarHistorialIntegral(): void {
    const clubId = this.clubActivoId();
    if (!clubId) return;
    this.socioService.listarHistorialIntegral(clubId).pipe(this.delClubActivo(clubId)).subscribe({
      next: (valores) => {
        this.historialIntegral.set(valores);
        this.mostrarHistorialIntegral.set(true);
      },
      error: () => this.dataError.set('No se pudo consultar el historial de cuotas.')
    });
  }

  protected seleccionarArchivoIntegral(event: Event): void {
    const file = (event.target as HTMLInputElement).files?.[0] ?? null;
    this.resultadoIntegral.set(null);
    this.archivoIntegral.set(file && file.name.toLowerCase().endsWith('.csv') && file.size <= 1_000_000 ? file : null);
    if (file && !this.archivoIntegral()) this.dataError.set('Seleccioná un CSV de hasta 1 MB.');
  }

  protected ejecutarIntegral(confirmar = false): void {
    const clubId = this.clubActivoId();
    const archivo = this.archivoIntegral();
    if (!clubId || !archivo || this.importacionIntegralCargando()) return;
    if (confirmar && !this.resultadoIntegral()?.valida) return;
    this.dataError.set('');
    this.importacionIntegralCargando.set(true);
    this.socioService.importarIntegral(clubId, archivo, this.anioIntegral(), confirmar)
      .pipe(finalize(() => this.importacionIntegralCargando.set(false)))
      .subscribe({
        next: (resultado) => {
          this.resultadoIntegral.set(resultado);
          if (resultado.ejecutada) {
            this.archivoIntegral.set(null);
            this.cargarDatosClub();
          }
        },
        error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo procesar la importación integral.'),
      });
  }

  protected seleccionarArchivoSocios(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.importacionSocios.set(null);
    if (!archivo) {
      this.archivoSociosImportacion.set(null);
      return;
    }
    if (!archivo.name.toLowerCase().endsWith('.csv')) {
      this.archivoSociosImportacion.set(null);
      this.dataError.set('Seleccioná un archivo CSV.');
      input.value = '';
      return;
    }
    if (archivo.size > 1_000_000) {
      this.archivoSociosImportacion.set(null);
      this.dataError.set('El archivo no puede superar 1 MB.');
      input.value = '';
      return;
    }
    this.dataError.set('');
    this.archivoSociosImportacion.set(archivo);
  }

  protected importarSociosMasivamente(): void {
    const clubId = this.clubActivoId();
    const archivo = this.archivoSociosImportacion();
    if (!clubId || !archivo || this.importacionSociosCargando()) {
      return;
    }

    this.dataError.set('');
    this.importacionSocios.set(null);
    this.importacionSociosCargando.set(true);
    this.socioService.importar(clubId, archivo)
      .pipe(finalize(() => this.importacionSociosCargando.set(false)))
      .subscribe({
        next: (resultado) => {
          this.importacionSocios.set(resultado);
          if (resultado.valida) {
            this.archivoSociosImportacion.set(null);
            this.cargarDatosClub();
          }
        },
        error: (error) => this.dataError.set(error.error?.message ?? 'No se pudieron importar los socios.'),
      });
  }

  protected descargarPlantillaIntegral(): void {
    const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
    const columnas = ['nombre','apellido','dni','numero_socio','telefono','email','fecha_nacimiento','fecha_alta','direccion','estado',...meses];
    const ejemplo = ['Ana','Perez','12345678','25','','','','','','ACTIVO','Pagó','No pagó',...Array(10).fill('')];
    const contenido = '\uFEFF' + columnas.join(';') + '\r\n' + ejemplo.join(';') + '\r\n';
    const url = URL.createObjectURL(new Blob([contenido], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'plantilla-socios-cuotas-historicas.csv';
    link.click();
    URL.revokeObjectURL(url);
  }

  protected descargarPlantillaSocios(): void {
    const contenido = '\uFEFFnombre;apellido;dni;numero_socio;telefono;email;fecha_nacimiento;fecha_alta;direccion;estado\r\n'
      + 'Ana;Perez;12345678;25;2215551234;ana@example.com;1980-05-10;2020-01-15;Calle 1 123;ACTIVO\r\n';
    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'plantilla-importacion-socios.csv';
    enlace.click();
    URL.revokeObjectURL(url);
  }

  protected alternarEstadoSocio(socio: SocioVista): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    const actualizado = { ...socio, estado: socio.estado === 'ACTIVO' ? 'INACTIVO' : 'ACTIVO' as EstadoSocio };
    this.socioService.desactivar(clubId, socio.id, actualizado).subscribe({
      next: () => this.cargarDatosClub(),
      error: () => this.dataError.set('No se pudo cambiar el estado del socio.'),
    });
  }

  protected registrarPago(cuota: CuotaVista): void {
    const clubId = this.clubActivoId();
    const importe = Number(this.pagoImportes[cuota.id] ?? cuota.saldoPendiente);
    if (!clubId) {
      return;
    }
    if (!Number.isFinite(importe) || importe <= 0) {
      this.dataError.set('Ingresá un importe de pago mayor a cero.');
      return;
    }
    if (importe > cuota.saldoPendiente) {
      this.dataError.set('El pago no puede superar el saldo pendiente.');
      return;
    }
    this.dataError.set('');
    this.cuotaMensaje.set('');
    this.pagoService.registrar(clubId, cuota.id, importe, this.medioPago).subscribe({
      next: () => {
        this.cuotaMensaje.set(importe < cuota.saldoPendiente
          ? 'Pago parcial registrado correctamente.'
          : 'Pago completo registrado correctamente.');
        delete this.pagoImportes[cuota.id];
        this.cargarDatosClub();
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo registrar el pago.'),
    });
  }

  protected seleccionarArchivoDeudaHistorica(event: Event): void {
    const input = event.target as HTMLInputElement;
    const archivo = input.files?.[0] ?? null;
    this.importacionDeudaHistorica.set(null);
    if (!archivo) {
      this.archivoDeudaHistorica.set(null);
      return;
    }
    if (!archivo.name.toLowerCase().endsWith('.csv')) {
      this.archivoDeudaHistorica.set(null);
      this.dataError.set('Seleccioná un archivo CSV.');
      input.value = '';
      return;
    }
    if (archivo.size > 1_000_000) {
      this.archivoDeudaHistorica.set(null);
      this.dataError.set('El archivo no puede superar 1 MB.');
      input.value = '';
      return;
    }
    this.dataError.set('');
    this.archivoDeudaHistorica.set(archivo);
  }

  protected importarDeudaHistorica(): void {
    const clubId = this.clubActivoId();
    const archivo = this.archivoDeudaHistorica();
    if (!clubId || !archivo || this.importacionDeudaCargando()) {
      return;
    }
    this.dataError.set('');
    this.cuotaMensaje.set('');
    this.importacionDeudaHistorica.set(null);
    this.importacionDeudaCargando.set(true);
    this.cuotaService.importarHistorica(clubId, archivo)
      .pipe(finalize(() => this.importacionDeudaCargando.set(false)))
      .subscribe({
        next: (resultado) => {
          this.importacionDeudaHistorica.set(resultado);
          if (resultado.valida) {
            this.cuotaMensaje.set(`Importación completa: ${resultado.importadas} cuotas históricas cargadas.`);
            this.archivoDeudaHistorica.set(null);
            this.cargarDatosClub();
          }
        },
        error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo importar la deuda histórica.'),
      });
  }

  protected descargarPlantillaDeudaHistorica(): void {
    const contenido = '\uFEFFdni;periodo;importe;vencimiento\r\n12345678;2026-01;6500,00;2026-01-10\r\n';
    const blob = new Blob([contenido], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const enlace = document.createElement('a');
    enlace.href = url;
    enlace.download = 'plantilla-deuda-historica.csv';
    enlace.click();
    URL.revokeObjectURL(url);
  }

  protected generarCuotasMensuales(): void {
    const clubId = this.clubActivoId();
    if (!clubId || !this.cuotaPeriodo || this.cuotaImporte <= 0 || !this.cuotaVencimiento) {
      this.dataError.set('Completá período, importe y vencimiento.');
      return;
    }
    this.cuotaMensaje.set('');
    this.cuotaService.generar(clubId, {
      periodo: this.cuotaPeriodo,
      importe: this.cuotaImporte,
      vencimiento: this.cuotaVencimiento,
    }).subscribe({
      next: (resultado) => {
        this.cuotaMensaje.set(`Generación completa: ${resultado.creadas} creadas y ${resultado.omitidas} omitidas.`);
        this.cargarCuotas();
        this.cargarDashboard();
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudieron generar las cuotas.'),
    });
  }

  protected crearCuotaIndividual(): void {
    const clubId = this.clubActivoId();
    const socioId = Number(this.selectedMember());
    if (!clubId || this.selectedMember() === 'TODOS' || !Number.isFinite(socioId)) {
      this.dataError.set('Seleccioná un socio para crear una cuota individual.');
      return;
    }
    this.cuotaService.crear(clubId, {
      socioId,
      periodo: this.cuotaPeriodo,
      importe: this.cuotaImporte,
      vencimiento: this.cuotaVencimiento,
    }).subscribe({
      next: () => {
        this.cuotaMensaje.set('Cuota individual creada correctamente.');
        this.cargarCuotas();
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo crear la cuota.'),
    });
  }

  protected verHistorialPagos(cuota: CuotaVista): void {
    if (this.cuotaPagosAbiertaId() === cuota.id) {
      this.cuotaPagosAbiertaId.set(null);
      return;
    }
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    this.pagoService.listar(clubId, cuota.id).pipe(this.delClubActivo(clubId)).subscribe({
      next: (pagos) => {
        this.pagosPorCuota.update((actual) => ({ ...actual, [cuota.id]: pagos }));
        this.cuotaPagosAbiertaId.set(cuota.id);
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo cargar el historial de pagos.'),
    });
  }

  protected anularPago(cuota: CuotaVista, pago: PagoVista): void {
    const clubId = this.clubActivoId();
    const motivo = this.motivoAnulacionPago.trim();
    if (!clubId || !motivo) {
      this.dataError.set('Indicá el motivo de anulación.');
      return;
    }
    this.pagoService.anular(clubId, cuota.id, pago.id, motivo).subscribe({
      next: () => {
        this.motivoAnulacionPago = '';
        this.cuotaMensaje.set('Pago anulado; la cuota volvio a estado pendiente o vencido.');
        this.cargarCuotas();
        this.cuotaPagosAbiertaId.set(null);
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo anular el pago.'),
    });
  }

  protected socioActividadSeleccionada(actividadId: number): boolean {
    return this.socioActividadesSeleccionadas().includes(actividadId);
  }

  protected alternarActividadSocio(actividadId: number, seleccionada: boolean): void {
    this.socioActividadesSeleccionadas.update((actuales) => {
      if (seleccionada) {
        return actuales.includes(actividadId) ? actuales : [...actuales, actividadId];
      }
      return actuales.filter((id) => id !== actividadId);
    });
  }

  protected guardarInscripcionesSocio(socio: SocioVista): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }

    this.inscripcionService.actualizarGrupos(clubId, socio.id, this.socioActividadesSeleccionadas()).subscribe({
      next: (actividades) => {
        this.socioActividades.update((actual) => ({ ...actual, [socio.id]: actividades }));
        this.cargarActividades();
        if (this.activeSection() === 'asistencias') {
          this.cargarAsistencia();
        }
      },
      error: () => this.dataError.set('No se pudieron guardar las actividades del socio.'),
    });
  }

  protected verDetalleCuotasSocio(socioId: number): void {
    this.selectedMember.set(String(socioId));
  }

  protected crearActividad(): void {
    const clubId = this.clubActivoId();
    this.dataError.set('');
    if (!clubId || !this.nuevaActividad.nombre.trim()) return;

    const payload = {
      ...this.nuevaActividad,
      dias: this.nuevaActividad.tipo === 'CATEGORIA_DEPORTIVA' ? '' : this.formatearDiaHorario(this.nuevaActividadDia, this.nuevaActividadHora),
      cupo: this.nuevaActividad.tipo === 'CATEGORIA_DEPORTIVA' ? null : this.nuevaActividad.cupo,
      asistenciaHabilitada: this.moduloActivo('ASISTENCIAS') && this.nuevaActividad.asistenciaHabilitada,
    };

    this.actividadService.crearGrupo(clubId, payload).subscribe({
      next: (actividad) => {
        this.nuevaActividad = {
          tipo: this.tiposGrupo()[0]?.tipo ?? 'ACTIVIDAD',
          disciplina: '', anioCategoria: '', asistenciaHabilitada: this.moduloActivo('ASISTENCIAS'),
          nombre: '',
          profesor: '',
          profesorUsuarioId: null,
          dias: '',
          categoria: 'Bienestar',
          icono: 'check',
          cupo: 20,
        };
        this.nuevaActividadDia = 'Martes';
        this.nuevaActividadHora = '10:00';
        this.selectedActivityId.set(actividad.id);
        this.cargarDatosClub();
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo crear la actividad.'),
    });
  }

  protected editarActividad(actividad: ActividadVista): void {
    if (!this.esAdministradorClubActual()) {
      return;
    }

    const horario = this.extraerDiaHorario(actividad.dias);
    this.actividadEditando.set(actividad);
    this.actividadForm = {
      tipo: actividad.tipo ?? 'ACTIVIDAD',
      disciplina: actividad.disciplina ?? '', anioCategoria: actividad.anioCategoria ?? '',
      asistenciaHabilitada: actividad.asistenciaHabilitada !== false,
      nombre: actividad.nombre,
      profesor: actividad.profesor,
      profesorUsuarioId: actividad.profesorUsuarioId
        ?? this.profesoresDelClubActual().find((profesor) => `${profesor.nombre} ${profesor.apellido}` === actividad.profesor)?.id
        ?? null,
      dias: actividad.dias,
      categoria: actividad.categoria,
      icono: actividad.icono,
      cupo: actividad.cupo,
      estado: actividad.estado,
    };
    this.actividadFormDia = horario.dia;
    this.actividadFormHora = horario.hora;
  }

  protected guardarActividadEditada(): void {
    const clubId = this.clubActivoId();
    const actividad = this.actividadEditando();
    this.dataError.set('');

    if (!clubId || !actividad || !this.esAdministradorClubActual()) return;

    const payload = {
      ...this.actividadForm,
      dias: this.actividadForm.tipo === 'CATEGORIA_DEPORTIVA' ? '' : this.formatearDiaHorario(this.actividadFormDia, this.actividadFormHora),
      cupo: this.actividadForm.tipo === 'CATEGORIA_DEPORTIVA' ? null : this.actividadForm.cupo,
      asistenciaHabilitada: this.moduloActivo('ASISTENCIAS') && this.actividadForm.asistenciaHabilitada,
    };

    this.actividadService
      .actualizarGrupo(clubId, actividad.id, payload)
      .subscribe({
        next: () => {
          this.actividadEditando.set(null);
          this.cargarDatosClub();
        },
        error: (error) => {
          this.dataError.set(error.error?.message ?? 'No se pudo guardar la actividad.');
        },
      });
  }

  protected cancelarEdicionActividad(): void {
    this.actividadEditando.set(null);
  }

  protected seleccionarActividadAsistencia(actividad: ActividadVista): void {
    if (!this.asistenciaDisponible(actividad)) return;
    const horario = this.extraerDiaHorario(actividad.dias);
    if (this.puedeOperarClubActual() && !this.esFechaDeClase(actividad.dias, this.selectedAttendanceDate())) {
      this.selectedAttendanceDate.set(this.proximaFechaParaDia(horario.dia));
    }
    this.selectedActivityId.set(actividad.id);
    this.goTo('asistencias');
    this.cargarAsistencia();
  }

  protected cambiarActividadAsistencia(actividadId: number | null): void {
    this.selectedActivityId.set(actividadId === null ? null : Number(actividadId));
    this.cargarAsistencia();
  }

  protected cambiarFechaAsistencia(fecha: string): void {
    this.selectedAttendanceDate.set(fecha);
    this.cargarAsistencia();
  }

  protected cargarAsistencia(): void {
    const clubId = this.clubActivoId();
    const actividadId = this.selectedActivityId();
    if (!clubId || !actividadId || !this.esFechaDeClaseSeleccionada()) {
      this.asistencia.set([]);
      return;
    }
    this.dataError.set('');
    this.asistenciaService.listar(clubId, actividadId, this.selectedAttendanceDate()).pipe(this.delClubActivo(clubId)).subscribe({
      next: (asistencia) => this.asistencia.set(asistencia),
      error: () => this.dataError.set('No se pudo cargar la asistencia.'),
    });
  }

  protected cambiarEstadoAsistencia(item: AsistenciaVista, estado: EstadoAsistencia): void {
    if (!this.puedeEditarAsistencia()) {
      return;
    }

    this.asistencia.update((asistencias) => asistencias.map((actual) => actual.socioId === item.socioId
      ? { ...actual, estado, presente: estado === 'PRESENTE' }
      : actual));
  }

  protected marcarTodosPresentes(): void {
    if (!this.puedeEditarAsistencia()) {
      return;
    }

    this.asistencia.update((asistencias) => asistencias.map((item) => ({ ...item, estado: 'PRESENTE', presente: true })));
  }

  protected guardarAsistencia(): void {
    const clubId = this.clubActivoId();
    const actividadId = this.selectedActivityId();
    if (!clubId || !actividadId || !this.puedeEditarAsistencia()) {
      return;
    }
    const payload = this.asistencia().map((item) => ({ socioId: item.socioId, estado: item.estado }));
    this.asistenciaService.guardar(clubId, actividadId, this.selectedAttendanceDate(), payload).subscribe({
      next: (asistencia) => {
        this.asistencia.set(asistencia);
        this.cargarDashboard();
      },
      error: (error) => this.dataError.set(error.error?.message ?? 'No se pudo guardar la asistencia.'),
    });
  }

  protected cerrarPanelSocio(): void {
    this.socioSeleccionado.set(null);
    this.socioEditando.set(null);
    this.socioForm = this.crearSocioVacio();
  }

  protected cerrarPanelClub(): void {
    this.clubPanelAbierto.set(false);
    this.clubEditando.set(null);
    this.clubForm = this.crearClubVacio();
  }

  protected formatearImporte(importe: number): string {
    // Espacio no separable: evita que "$" quede en una línea y el monto en otra.
    return `$\u00a0${new Intl.NumberFormat('es-AR').format(importe)}`;
  }

  protected socioEdad(socio: SocioVista): number | null {
    const nacimiento = this.fechaNacimientoSocio(socio);
    if (!nacimiento) {
      return null;
    }

    const hoy = new Date();
    let edad = hoy.getFullYear() - nacimiento.getFullYear();
    const yaCumplio = hoy.getMonth() > nacimiento.getMonth() || (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() >= nacimiento.getDate());
    if (!yaCumplio) {
      edad--;
    }
    return edad;
  }

  protected socioNacimientoTexto(socio: SocioVista): string {
    const nacimiento = this.fechaNacimientoSocio(socio);
    if (nacimiento) {
      const edad = this.socioEdad(socio);
      return `${nacimiento.getDate()} de ${this.nombreMes(nacimiento)} de ${nacimiento.getFullYear()}${edad === null ? '' : ` (${edad} años)`}`;
    }

    return 'Sin fecha cargada';
  }

  protected socioNumero(socio: SocioVista): string {
    return String(socio.numeroSocio ?? socio.id);
  }

  protected socioAltaTexto(socio: SocioVista): string {
    if (!socio.fechaAlta) {
      return 'Sin fecha de alta';
    }

    const fecha = new Date(`${socio.fechaAlta}T12:00:00`);
    if (Number.isNaN(fecha.getTime())) {
      return 'Sin fecha de alta';
    }

    return `${this.nombreMes(fecha)} de ${fecha.getFullYear()}`;
  }

  protected socioEdadTexto(socio: SocioVista): string {
    const edad = this.socioEdad(socio);
    return edad === null ? '-' : String(edad);
  }

  protected socioAvatarIniciales(socio: SocioVista): string {
    return `${socio.nombre.charAt(0)}${socio.apellido.charAt(0)}`.toUpperCase();
  }

  protected socioCuotaResumen(socio: SocioVista): { estado: string; importe: number } {
    if (!this.cuotasCargadas()) {
      return { estado: 'Cargando', importe: 0 };
    }

    const cuotasSocio = this.cuotas().filter((cuota) => cuota.socioId === socio.id);
    const pendiente = cuotasSocio.find((cuota) => cuota.estado !== 'PAGADA');
    return {
      estado: pendiente ? 'Moroso' : 'Al día',
      importe: pendiente?.saldoPendiente ?? 0,
    };
  }

  protected socioActividadesCount(socio: SocioVista): number {
    return this.socioActividadesPreview(socio).length;
  }

  protected socioActividadesPreview(socio: SocioVista): { nombre: string; dias: string; icono: string }[] {
    return (this.socioActividades()[socio.id] ?? []).map((actividad) => ({
      nombre: actividad.nombre,
      dias: actividad.dias,
      icono: actividad.icono,
    }));
  }

  protected estadoCuotaVisible(cuota: CuotaVista): string {
    return cuota.estado === 'PAGADA' ? 'Al día' : 'No al día';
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

  protected alturaPagos(valor: number): number {
    const pagos = this.reportes()?.pagosPorMes.map((item) => item.valor) ?? [];
    const max = Math.max(1, ...pagos);
    return valor <= 0 ? 0 : Math.max(8, Math.round((valor / max) * 100));
  }

  protected totalCobradoReporte = computed(() =>
    this.reportes()?.pagosPorMes.reduce((total, mes) => total + mes.valor, 0) ?? 0
  );
  protected sociosTotalReporte = computed(() => this.reportes()?.sociosPorClub[0]?.socios ?? this.socios().length);
  protected sociosActivosReporte = computed(() => this.reporteEstadoSocio === 'INACTIVO' ? 0
    : this.reporteEstadoSocio === 'ACTIVO' ? this.sociosTotalReporte() : this.sociosActivosClub());
  protected sociosInactivosReporte = computed(() => this.reporteEstadoSocio === 'ACTIVO' ? 0
    : this.reporteEstadoSocio === 'INACTIVO' ? this.sociosTotalReporte() : this.sociosInactivosClub());
  protected deudaReporte = computed(() => ({
    pendiente: this.reportes()?.deudaPendiente ?? 0,
    vencida: this.reportes()?.deudaVencida ?? 0,
    total: (this.reportes()?.deudaPendiente ?? 0) + (this.reportes()?.deudaVencida ?? 0),
    cantidad: this.reportes()?.cuotasConDeuda ?? 0,
  }));

  protected actualizarVencimientoCuota(periodo: string): void {
    if (/^\d{4}-\d{2}$/.test(periodo)) {
      this.cuotaVencimiento = `${periodo}-10`;
    }
  }

  protected cambiarAnioReporte(): void {
    const anio = Math.trunc(Number(this.reporteAnio));
    if (anio >= 2000 && anio <= 2100) {
      this.reporteAnio = anio;
      this.cargarReportes();
    }
  }

  protected aplicarFiltrosReporte(): void {
    if ((this.reporteDesde && !this.reporteHasta) || (!this.reporteDesde && this.reporteHasta)) {
      this.dataError.set('Completá ambas fechas del rango.');
      return;
    }
    this.cargarReportes();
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
    this.mostrarHistorialIntegral.set(false);
    this.cuotasCargadas.set(false);
    this.asistencia.set([]);
    this.dashboard.set(null);
    this.socioSeleccionado.set(null);
    this.configModulos = [...(this.clubActual()?.modulos ?? MODULOS_LEGACY)];
    this.configParticipantes = this.clubActual()?.nombreParticipantes ?? 'SOCIOS';
    this.nuevaActividad.tipo = this.tiposGrupo()[0]?.tipo ?? 'ACTIVIDAD';
    this.nuevaActividad.asistenciaHabilitada = this.moduloActivo('ASISTENCIAS') && this.nuevaActividad.tipo !== 'CATEGORIA_DEPORTIVA';
    this.actividadEditando.set(null);
    this.selectedActivityId.set(null);
    this.grupoTipoFiltro.set('TODOS');
    if (!this.seccionDisponible(this.activeSection())) this.goTo('configuracion');
    if (this.tiposGrupo().length > 0) this.cargarActividades();
    if (this.currentUser()?.rol === 'PROFESOR') {
      return;
    }
    if (this.moduloActivo('PARTICIPANTES')) this.cargarSocios(socioSeleccionadoId);
    if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
    this.cargarDashboard();
    if (this.activeSection() === 'reportes') {
      this.cargarReportes();
    }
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
        this.socioActividades.set(actividades);
        const seleccionado = this.socioSeleccionado();
        if (seleccionado) {
          this.socioActividadesSeleccionadas.set((actividades[seleccionado.id] ?? []).map((actividad) => actividad.id));
        }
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

  private cargarActividadesDeSocio(socio: SocioVista): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }

    this.actividadService.gruposDeSocio(clubId, socio.id).pipe(this.delClubActivo(clubId)).subscribe({
      next: (actividades) => {
        this.socioActividades.update((actual) => ({ ...actual, [socio.id]: actividades }));
        if (this.socioSeleccionado()?.id === socio.id) {
          this.socioActividadesSeleccionadas.set(actividades.map((actividad) => actividad.id));
        }
      },
    });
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
        if (this.activeSection() === 'asistencias') {
          this.cargarAsistencia();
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
        cuotas.forEach((cuota) => {
          if (cuota.saldoPendiente > 0 && this.pagoImportes[cuota.id] === undefined) {
            this.pagoImportes[cuota.id] = cuota.saldoPendiente;
          }
        });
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

  private cargarReportes(): void {
    const clubId = this.clubActivoId();
    if (!clubId) {
      return;
    }
    this.reporteService.cargar(clubId, this.reporteAnio, {
      desde: this.reporteDesde || undefined,
      hasta: this.reporteHasta || undefined,
      actividadId: this.reporteActividadId === 'TODAS' ? undefined : Number(this.reporteActividadId),
      estadoSocio: this.reporteEstadoSocio === 'TODOS' ? undefined : this.reporteEstadoSocio,
    }).pipe(this.delClubActivo(clubId)).subscribe({
      next: (reportes) => this.reportes.set(reportes),
      error: () => this.dataError.set('No se pudieron cargar los reportes.'),
    });
  }

  private cargarFormularioPerfil(usuario: UsuarioApp): void {
    this.perfilNombre = usuario.nombre;
    this.perfilApellido = usuario.apellido;
  }

  private actualizarUsuarioEnLista(usuarioActualizado: UsuarioApp): void {
    this.usuarios.update((usuarios) => usuarios.map((usuario) => usuario.id === usuarioActualizado.id ? usuarioActualizado : usuario));
  }

  private crearSocioVacio(): SocioVista {
    return {
      id: 0,
      clubId: this.clubActivoId() ?? 0,
      nombre: '',
      apellido: '',
      dni: '',
      email: '',
      fechaNacimiento: null,
      fechaAlta: null,
      numeroSocio: null,
      telefono: '',
      direccion: '',
      emergenciaNombre: '',
      emergenciaTelefono: '',
      emergenciaRelacion: '',
      estado: 'ACTIVO',
    };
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

  private coincideRangoEdad(edad: number | null, rango: string): boolean {
    if (edad === null) {
      return false;
    }

    if (rango === 'MENORES') return edad < 18;
    if (rango === '18_59') return edad >= 18 && edad < 60;

    if (rango === '60_69') {
      return edad >= 60 && edad <= 69;
    }
    if (rango === '70_79') {
      return edad >= 70 && edad <= 79;
    }
    if (rango === '80_MAS') {
      return edad >= 80;
    }
    return true;
  }

  protected fechaActualIso(): string {
    return this.formatearFechaIso(new Date());
  }

  private periodoActualIso(): string {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  }

  protected fechaCumpleTexto(fecha: Date): string {
    return `${fecha.getDate()} de ${this.nombreMes(fecha)}`;
  }

  private esFechaDeClase(dias: string, fechaIso: string): boolean {
    const fecha = new Date(`${fechaIso}T12:00:00`);
    const dia = fecha.getDay();
    if (!dias?.trim()) return true;
    const texto = dias.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const nombres = ['domingo', 'lunes', 'martes', 'miercoles', 'jueves', 'viernes', 'sabado'];
    return texto.includes(nombres[dia]);
  }

  private proximaFechaParaDia(dia: string): string {
    const nombres = ['Domingo', 'Lunes', 'Martes', 'Miercoles', 'Jueves', 'Viernes', 'Sabado'];
    const objetivo = nombres.findIndex((nombre) => nombre.toLowerCase() === dia.toLowerCase());
    if (objetivo < 0) {
      return this.fechaActualIso();
    }

    const fecha = new Date();
    const diferencia = (objetivo - fecha.getDay() + 7) % 7;
    fecha.setDate(fecha.getDate() + diferencia);
    return this.formatearFechaIso(fecha);
  }

  private formatearDiaHorario(dia: string, hora: string): string {
    return `${dia} ${hora} hs`;
  }

  private extraerDiaHorario(texto: string): { dia: string; hora: string } {
    texto = texto ?? '';
    const normalizado = texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const dia = this.diasSemana.find((item) => normalizado.includes(item.toLowerCase())) ?? 'Martes';
    const hora = texto.match(/(\d{1,2}:\d{2})/)?.[1] ?? '10:00';
    return { dia, hora };
  }

  private formatearFechaIso(fecha: Date): string {
    const year = fecha.getFullYear();
    const month = String(fecha.getMonth() + 1).padStart(2, '0');
    const day = String(fecha.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
  }

  private fechaNacimientoSocio(socio: SocioVista): Date | null {
    if (!socio.fechaNacimiento) {
      return null;
    }

    const fecha = new Date(`${socio.fechaNacimiento}T12:00:00`);
    return Number.isNaN(fecha.getTime()) ? null : fecha;
  }

  private nombreMes(fecha: Date): string {
    return new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(fecha);
  }

  private normalizarFechaFormulario(fecha: string | null | undefined): string | null {
    if (!fecha) {
      return null;
    }

    const valor = fecha.trim();
    if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
      return valor;
    }

    const partes = valor.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (!partes) {
      return null;
    }

    const dia = partes[1].padStart(2, '0');
    const mes = partes[2].padStart(2, '0');
    return `${partes[3]}-${mes}-${dia}`;
  }
}
