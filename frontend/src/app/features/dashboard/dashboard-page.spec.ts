import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { formatearImporte } from '../../core/format/importe';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { ActividadVista, ClubVista, CuotaVista, DashboardData, SocioVista } from '../../core/models/gestion.models';
import { GruposStore } from '../actividades/grupos.store';
import { SociosStore } from '../socios/socios.store';
import { DashboardPage, normalizarBarras } from './dashboard-page';

const clubBase: ClubVista = { id: 1, nombre: 'Centro', direccion: '', estado: 'ACTIVO', tipoInstitucion: 'CLUB',
  modulos: ['PARTICIPANTES', 'ACTIVIDADES', 'ASISTENCIAS', 'CUOTAS'] };
const usuario = (datos: Partial<UsuarioApp>): UsuarioApp => ({
  id: 1, dni: '1', nombre: 'Ana', apellido: 'Paz', rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [], ...datos,
});
const administrador = usuario({ rol: 'ADMINISTRADOR', clubes: [{ clubId: 1, clubNombre: 'Centro', rol: 'ADMINISTRADOR', actividadIds: [] }] });
const socio = (id: number, datos: Partial<SocioVista> = {}): SocioVista => ({
  id, clubId: 1, nombre: `Socio ${id}`, apellido: 'Paz', dni: String(id), telefono: '1', email: '', direccion: 'Calle 1',
  estado: 'ACTIVO', fechaAlta: '2026-01-01', ...datos,
} as SocioVista);
const grupo = (id: number, datos: Partial<ActividadVista> = {}): ActividadVista => ({
  id, clubId: 1, clubNombre: 'Centro', nombre: `Grupo ${id}`, profesor: '', dias: '', categoria: 'Bienestar', icono: 'check',
  cupo: 10, inscriptos: 2, estado: 'ACTIVA', tipo: 'ACTIVIDAD', asistenciaHabilitada: true, ...datos,
});
const cuota = (id: number, socioId: number, estado: CuotaVista['estado'], saldoPendiente = 1000): CuotaVista => ({
  id, socioId, estado, saldoPendiente,
} as CuotaVista);
const dashboard = (datos: Partial<DashboardData> = {}): DashboardData => ({
  sociosActivos: 0, sociosTotales: 0, cuotasAlDia: 0, morosos: 0, actividadesActivas: 0, asistenciaMes: 7, totalCobrado: 5000,
  movimientos: [], proximasActividades: [], cuotasPendientes: [], sociosRecientes: [], pagosPorMes: [], asistenciaMensual: [], ...datos,
});

describe('Dashboard', () => {
  let store: ClubContextStore;
  let sesion: AuthSessionStore;
  let navegar: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DashboardPage],
      providers: [provideRouter([])],
    }).compileComponents();
    store = TestBed.inject(ClubContextStore);
    sesion = TestBed.inject(AuthSessionStore);
    sesion.setUser(usuario({}));
    store.clubes.set([clubBase]);
    store.clubActivoId.set(1);
    navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
  });

  function abrir() {
    const fixture = TestBed.createComponent(DashboardPage);
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance as any, el: fixture.nativeElement as HTMLElement };
  }

  it('muestra al superusuario los indicadores de la red con los datos del club', () => {
    store.socios.set([socio(1), socio(2), socio(3, { estado: 'INACTIVO' })]);
    store.actividades.set([grupo(1), grupo(2, { estado: 'INACTIVA', inscriptos: 3 })]);
    store.dashboard.set(dashboard());
    const { page, el } = abrir();

    expect(page.metrics().map((m: { label: string; value: string }) => [m.label, m.value])).toEqual([
      ['Clubes activos', '1'], ['Socios activos', '2'], ['Grupos', '1'], ['Inscripciones', '5'], ['Asistencias', '7'],
      ['Recaudación', formatearImporte(5000)],
    ]);
    expect(page.distribucionSociosActivos()).toBe(67);
    expect(el.querySelector('app-hoy')).toBeNull();
  });

  it('oculta los indicadores de los módulos apagados', () => {
    store.clubes.set([{ ...clubBase, modulos: ['PARTICIPANTES'] }]);
    sesion.setUser(administrador);
    const { page } = abrir();
    expect(page.metrics().map((m: { label: string }) => m.label)).toEqual(['Socios activos']);
  });

  it('en bomberos muestra deudores y cuotas vencidas', () => {
    store.clubes.set([{ ...clubBase, tipoInstitucion: 'BOMBEROS' }]);
    store.socios.set([socio(1), socio(2)]);
    store.estadoCuentaSocios.set([
      { socioId: 1, cuotasVencidas: 2, deudaTotal: 3000 },
    ] as never);
    store.dashboard.set(dashboard({ totalCobrado: 100 }));
    const { page } = abrir();
    expect(page.metrics().map((m: { label: string }) => m.label)).toEqual(['Socios activos', 'Deudores', 'Cuotas vencidas', 'Recaudación']);
  });

  it('arma los pendientes de hoy para un administrador', () => {
    sesion.setUser(administrador);
    store.socios.set([socio(1), socio(2)]);
    store.cuotas.set([cuota(1, 1, 'VENCIDA', 1500), cuota(2, 1, 'PENDIENTE')]);
    store.cuotasCargadas.set(true);
    store.solicitudesPendientes.set(2);
    const { page, el } = abrir();

    expect(page.pendientesHoy().map((p: { id: string; titulo: string }) => [p.id, p.titulo])).toEqual([
      ['solicitudes', '2 personas quieren hacerse socias'],
      ['morosos', '1 socio debe cuotas'],
      ['vencidas', '1 cuota vencida'],
    ]);
    expect(el.querySelector('app-hoy')).not.toBeNull();
    expect(page.atajosHoy().map((a: { seccion: string }) => a.seccion)).toEqual(['cuotas', 'nuevo-socio', 'asistencias', 'cuotas']);
  });

  it('los atajos y la búsqueda navegan a la sección; un texto libre busca en Socios', () => {
    sesion.setUser(administrador);
    const { page } = abrir();

    page.ir('nuevo-socio');
    expect(navegar).toHaveBeenLastCalledWith('/socios/nuevo');
    page.buscar('Juana');
    expect(TestBed.inject(SociosStore).busqueda()).toBe('Juana');
    expect(navegar).toHaveBeenLastCalledWith('/socios');
  });

  it('un grupo de hoy abre la asistencia o su detalle', () => {
    sesion.setUser(administrador);
    store.actividades.set([grupo(4), grupo(5)]);
    const grupos = TestBed.inject(GruposStore);
    const { page } = abrir();

    page.abrirGrupo({ id: 4, tipoAccion: 'asistencia' });
    expect(grupos.actividadAsistenciaId()).toBe(4);
    expect(navegar).toHaveBeenLastCalledWith('/asistencias');
    page.abrirGrupo({ id: 5, tipoAccion: 'detalle' });
    expect(navegar).toHaveBeenLastCalledWith('/actividades/5');
  });

  it('reintentar pide de nuevo el dashboard', () => {
    sesion.setUser(administrador);
    store.dashboardError.set('No se pudo cargar el dashboard.');
    const recargas: RecargaClub[] = [];
    store.recargas$.subscribe((recarga) => recargas.push(recarga));
    const { page } = abrir();
    page.reintentar();
    expect(recargas).toEqual([{ tipo: 'dashboard' }]);
  });

  it('las barras de asistencia se escalan a la más alta, con un mínimo visible', () => {
    expect(normalizarBarras([{ valor: 0 }, { valor: 5 }, { valor: 10 }])).toEqual([8, 50, 100]);
  });
});
