import { RecuperacionComponent } from './core/auth/recuperacion.component';
import { CommonModule } from '@angular/common';
import { Component, HostListener, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { MonoTypeOperatorFunction, Subject, filter, finalize, pipe, takeUntil } from 'rxjs';
import { AuthSessionStore } from './core/auth/auth-session.store';
import { AuthService } from './core/auth/auth.service';
import { RolClub, UsuarioApp } from './core/auth/auth.models';
import { rolVisible } from './core/auth/roles';
import { ActividadVista, ClubVista, SocioVista } from './core/models/gestion.models';
import { ClubService } from './features/clubes/club.service';
import { SocioService } from './features/socios/socio.service';
import { ActividadService } from './features/actividades/actividad.service';
import { CuotaService } from './features/cuotas/cuota.service';
import { DashboardService } from './features/dashboard/dashboard.service';
import { ClubContextStore } from './core/club/club-context.store';
import { SociosStore } from './features/socios/socios.store';
import { CuotasStore } from './features/cuotas/cuotas.store';
import { GruposStore } from './features/actividades/grupos.store';
import { ApiErrorStore } from './core/errors/api-error.store';
import { SolicitudesResumenService } from './features/solicitudes/solicitudes-resumen.service';
import { ModuloClub } from './core/models/gestion.models';
import {
  LucideCalendarDays,
  LucideChartNoAxesColumnIncreasing,
  LucideCirclePercent,
  LucideClipboardCheck,
  LucideHeartHandshake,
  LucideHouse,
  LucideKey,
  LucideSettings,
  LucideUserPlus,
  LucideUsers,
  LucideWalletCards,
} from '@lucide/angular';

const lucideIcons = [
  LucideCalendarDays,
  LucideChartNoAxesColumnIncreasing,
  LucideCirclePercent,
  LucideClipboardCheck,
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
    RecuperacionComponent,
    FormsModule,
    ReactiveFormsModule,
    RouterOutlet,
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
  /** Estado del club activo compartido con las pantallas que se cargan por ruta. */
  private readonly club = inject(ClubContextStore);
  /** Filtros y participante seleccionado, compartidos con la pantalla de Socios. */
  private readonly sociosStore = inject(SociosStore);
  /** Cobranza compartida con las pantallas de Cuotas y Deudores. */
  private readonly cuotasStore = inject(CuotasStore);
  private readonly gruposStore = inject(GruposStore);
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
    identificador: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required]],
  });
  protected recuperacionToken = (() => {
    if (typeof window === 'undefined') return '';
    const params=new URLSearchParams(window.location.hash.slice(1));
    const token=params.get('recuperar') ?? '';
    if(params.has('recuperar')) window.history.replaceState(null,'',window.location.pathname+window.location.search);
    return token;
  })();
  protected recuperacionVisible = signal(!!this.recuperacionToken);
  protected cerrarRecuperacion(): void {
    this.recuperacionToken=''; this.recuperacionVisible.set(false);
    this.sessionStore.clear(); void this.router.navigate(['/login']);
  }
  protected loginLoading = signal(false);
  protected loginError = signal('');
  protected passwordVisible = signal(false);
  protected passwordActual = '';
  protected nuevaPassword = '';
  protected confirmarNuevaPassword = '';
  protected passwordError = signal('');
  protected currentUser = this.sessionStore.usuario;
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
  private readonly dashboardError = this.club.dashboardError;
  private readonly solicitudesPendientes = this.club.solicitudesPendientes;
  protected menuMovilAbierto = signal(false);
  protected socioSeleccionado = this.sociosStore.seleccionado;
  protected historialIntegral = this.club.historialIntegral;
  protected selectedActivityId = this.gruposStore.actividadAsistenciaId;
  protected selectedMember = this.cuotasStore.participante;
  /** Errores de carga de datos: los muestran las pantallas (Socios, Actividades...). */
  private readonly dataError = this.club.errorCarga;
  protected clubActual = this.club.clubActual;
  protected participantesLabel = this.club.participantesLabel;
  protected tiposGrupo = this.gruposStore.tiposGrupo;
  protected moduloActivo(modulo: ModuloClub): boolean { return this.club.moduloActivo(modulo); }
  protected seccionDisponible(seccion: string): boolean { return this.club.seccionDisponible(seccion); }
  protected asistenciaDisponible(grupo: ActividadVista): boolean {
    return this.gruposStore.asistenciaDisponible(grupo);
  }
  /** Orden y grupos del menú lateral: primero lo del día, después por tarea (ver DESIGN.md). */
  protected readonly baseNavItems: { id: string; label: string; icon: string; grupo?: string }[] = [
    { id: 'consulta-global', label: 'Consulta institucional', icon: 'users' },
    { id: 'dashboard', label: 'Hoy', icon: 'home' },
    { id: 'socios', label: 'Socios', icon: 'users', grupo: 'Personas' },
    { id: 'solicitudes', label: 'Solicitudes', icon: 'add', grupo: 'Personas' },
    { id: 'inscripciones', label: 'Inscripciones', icon: 'add', grupo: 'Personas' },
    { id: 'actividades', label: 'Actividades', icon: 'music', grupo: 'Actividades' },
    { id: 'asistencias', label: 'Asistencias', icon: 'check', grupo: 'Actividades' },
    { id: 'cuotas', label: 'Cuotas y pagos', icon: 'receipt', grupo: 'Dinero' },
    { id: 'deudores', label: 'Deudores', icon: 'receipt', grupo: 'Dinero' },
    { id: 'reportes', label: 'Reportes', icon: 'chart', grupo: 'Dinero' },
    { id: 'clubes', label: 'Clubes', icon: 'home', grupo: 'Administración' },
    { id: 'usuarios', label: 'Usuarios y roles', icon: 'key', grupo: 'Administración' },
    { id: 'configuracion', label: 'Configuración', icon: 'settings', grupo: 'Administración' },
  ];

  constructor() {
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      takeUntilDestroyed(),
    ).subscribe((event) => {
      const token=new URLSearchParams(event.urlAfterRedirects.split('#')[1] ?? '').get('recuperar');
      if(token) {
        this.recuperacionToken=token; this.recuperacionVisible.set(true);
        void this.router.navigateByUrl(event.urlAfterRedirects.split('#')[0], {replaceUrl:true});
      }
      this.activarSeccionDesdeUrl(event.urlAfterRedirects);
    });
    // Las pantallas separadas (Socios, Reportes...) piden recargas de datos del club por acá.
    this.club.recargas$.pipe(takeUntilDestroyed()).subscribe((recarga) => {
      if (recarga.tipo === 'grupos') {
        this.cargarActividades();
      } else if (recarga.tipo === 'socios') {
        this.cargarSocios();
        this.cargarDashboard();
        if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
      } else if (recarga.tipo === 'cuotas') {
        if (this.moduloActivo('CUOTAS')) this.cargarCuotas();
        this.cargarDashboard();
      } else if (recarga.tipo === 'dashboard') {
        this.cargarDashboard();
      } else if (recarga.tipo === 'activarClub') {
        if (recarga.clubesCambiados) this.sincronizarClubesDisponibles(this.clubes());
        this.cambiarClub(recarga.clubId);
      } else {
        this.cargarDatosClub(recarga.socioSeleccionadoId);
      }
    });
    this.restaurarSesion();
  }

  @HostListener('window:hashchange', ['$event'])
  protected abrirEnlaceRecuperacion(event: HashChangeEvent): void {
    const token=new URLSearchParams(new URL(event.newURL).hash.slice(1)).get('recuperar');
    if (!token) return;
    this.recuperacionToken=token;
    this.recuperacionVisible.set(true);
    window.history.replaceState(null,'',window.location.pathname+window.location.search);
  }

  @HostListener('document:keydown.escape')
  protected cerrarSuperficiesConEscape(): void {
    this.userMenuOpen.set(false);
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
    // El superusuario ve el estado de toda la red, no el día de un club.
    : item.id === 'dashboard' && this.currentUser()?.rol === 'SUPERUSUARIO' ? 'Inicio'
    : item.id === 'actividades' ? this.gruposStore.titulo() : item.label })));

  protected sectionTitle = computed(() => this.navItems().find((item) => item.id === this.activeSection())?.label ?? 'Inicio');
  protected institucionesLabel = this.club.institucionesLabel;

  protected itemsNavInferior = computed(() => this.navItems().filter((item) => ['dashboard', 'socios', 'actividades', 'cuotas', 'deudores', 'consulta-global'].includes(item.id)).slice(0, 4));

  protected nombreClubActivo(): string {
    return this.club.nombreClubActivo();
  }

  protected logoClubActivo = this.club.logoClubActivo;

  protected login(): void {
    this.loginError.set('');
    if (this.loginForm.invalid || this.loginLoading()) {
      this.loginForm.markAllAsTouched();
      return;
    }
    const credentials = this.loginForm.getRawValue();
    this.loginLoading.set(true);

    this.authService.login({
      identificador: credentials.identificador.trim(),
      password: credentials.password,
    }).pipe(finalize(() => this.loginLoading.set(false))).subscribe({
      next: (response) => {
        void this.router.navigate([response.usuario.rol === 'CONSULTOR_GLOBAL' ? '/consulta-global' : '/dashboard']);
        this.passwordActual = credentials.password;
        this.loginForm.reset();
        this.cargarDatosIniciales(response.usuario);
      },
      error: (error) => {
        this.loginError.set(error.status === 0 ? 'No se pudo conectar. Volvé a intentar en unos momentos.' : 'Usuario, correo o contraseña incorrectos.');
      },
    });
  }

  protected cambiarClub(clubId: number): void {
    this.cambioDeClub$.next();
    this.clubActivoId.set(Number(clubId));
    this.selectedMember.set('TODOS');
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
    this.clubesDisponibles.set([]);
    this.clubActivoId.set(null);
    this.clubes.set([]);
    this.socios.set([]);
    this.actividades.set([]);
    this.cuotas.set([]);
    this.estadoCuentaSocios.set([]);
    this.cuotasCargadas.set(false);
    this.dashboard.set(null);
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

  protected readonly rolVisible = rolVisible;

  /** Abre la ficha del participante (la pantalla de Socios la muestra). */
  protected prepararInscripcionesSocio(socio: SocioVista): void {
    this.sociosStore.seleccionar(socio);
  }

  private restaurarSesion(): void {
    this.authService.restore().subscribe((usuario) => {
      if (!usuario) {
        void this.router.navigate(['/login']);
        return;
      }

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
    // El consultor global no trabaja sobre un club: su pantalla pide sus propios datos.
    if (usuario.rol !== 'CONSULTOR_GLOBAL') this.cargarClubes();
  }

  private cargarClubes(): void {
    this.clubService.listar().subscribe({
      next: (clubes) => {
        this.clubes.set(clubes);
        this.sincronizarClubesDisponibles(clubes);
        const clubInicial = this.clubesDisponibles()[0]?.clubId ?? null;
        this.clubActivoId.set(clubInicial);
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

  protected alternarMenuMovil(): void {
    this.menuMovilAbierto.update((abierto) => !abierto);
  }

  private periodoActualIso(): string {
    const hoy = new Date();
    return `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}`;
  }

}
