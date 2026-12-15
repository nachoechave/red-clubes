import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { AuthSessionStore } from './core/auth/auth-session.store';
import { ClubContextStore } from './core/club/club-context.store';
import { UsuarioApp } from './core/auth/auth.models';
import { ActividadVista, ClubVista, SocioVista } from './core/models/gestion.models';

const clubA: ClubVista = { id: 1, nombre: 'Club A', direccion: 'Calle 1', estado: 'ACTIVO', tipoInstitucion: 'CLUB',
  modulos: ['PARTICIPANTES', 'ACTIVIDADES'], nombreParticipantes: 'SOCIOS' };
const clubB: ClubVista = { ...clubA, id: 2, nombre: 'Club B' };

const admin: UsuarioApp = { id: 1, dni: '12345678', nombre: 'Admin', apellido: 'Prueba',
  rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [] };

describe('Carga de datos por club', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({ imports: [App],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
  });

  function preparar(usuario: UsuarioApp = admin) {
    const fixture = TestBed.createComponent(App);
    // Acceso al estado interno: estas cargas no tienen una superficie pública más chica.
    const app = fixture.componentInstance as any;
    TestBed.inject(AuthSessionStore).setUser(usuario);
    app.clubes.set([clubA, clubB]);
    app.clubesDisponibles.set([
      { clubId: 1, clubNombre: 'Club A', logoUrl: null, rol: 'ADMINISTRADOR', actividadIds: [] },
      { clubId: 2, clubNombre: 'Club B', logoUrl: null, rol: 'ADMINISTRADOR', actividadIds: [] },
    ]);
    app.clubActivoId.set(1);
    return app;
  }

  it('pide los grupos de todos los socios en un solo pedido', () => {
    const app = preparar();
    const socios = [{ id: 10 }, { id: 11 }, { id: 12 }] as SocioVista[];
    const grupo = { id: 5, nombre: 'Fútbol' } as ActividadVista;

    app.cargarActividadesDeSocios(socios);

    http.expectOne('/api/clubes/1/grupos-por-socio').flush([{ socioId: 10, grupos: [grupo] }]);
    http.expectNone((req) => /\/socios\/\d+\/grupos$/.test(req.url));
    expect(app.socioActividades()).toEqual({ 10: [grupo], 11: [], 12: [] });
  });

  it('atiende los pedidos de recarga de las pantallas separadas', () => {
    const app = preparar();
    app.clubes.set([{ ...clubA, modulos: ['PARTICIPANTES', 'ACTIVIDADES', 'CUOTAS'] }, clubB]);
    const club = TestBed.inject(ClubContextStore);
    http.match(() => true);

    club.recargar({ tipo: 'grupos' });
    http.expectOne('/api/clubes/1/grupos');
    http.expectNone((req) => req.url.endsWith('/socios'));

    club.recargar({ tipo: 'cuotas' });
    expect(http.match((req) => req.url === '/api/clubes/1/cuotas').length).toBe(1);
    expect(http.match((req) => req.url.startsWith('/api/clubes/1/dashboard')).length).toBe(1);
    http.match(() => true);

    club.recargar({ tipo: 'socios' });
    expect(http.match((req) => req.url === '/api/clubes/1/socios').length).toBe(1);
    expect(http.match((req) => req.url === '/api/clubes/1/cuotas').length).toBe(1);
    expect(http.match((req) => req.url.startsWith('/api/clubes/1/dashboard')).length).toBe(1);
    http.expectNone('/api/clubes/1/grupos');
    http.match(() => true);

    club.recargar({ tipo: 'todo' });
    expect(http.match((req) => req.url === '/api/clubes/1/socios').length).toBe(1);
    http.match(() => true);
  });

  it('activa el club que pide una pantalla y, si cambió la lista, rehace el selector de clubes', () => {
    const app = preparar();
    const club = TestBed.inject(ClubContextStore);
    http.match(() => true);

    club.recargar({ tipo: 'activarClub', clubId: 2 });
    expect(app.clubActivoId()).toBe(2);
    expect(http.match((req) => req.url === '/api/clubes/2/socios').length).toBe(1);
    http.match(() => true);

    const nuevo = { ...clubA, id: 3, nombre: 'Club C', logoUrl: 'data:logo' };
    app.clubes.update((clubes: ClubVista[]) => [...clubes, nuevo]);
    club.recargar({ tipo: 'activarClub', clubId: 3, clubesCambiados: true });
    expect(app.clubActivoId()).toBe(3);
    expect(app.clubesDisponibles().map((item: { clubNombre: string }) => item.clubNombre)).toEqual(['Club A', 'Club B', 'Club C']);
    expect(app.logoClubActivo()).toBe('data:logo');
    http.match(() => true);
  });

  it('al cambiar de club cancela las lecturas del club anterior', () => {
    const app = preparar();
    app.cargarDashboard();
    const pendiente = http.expectOne((req) => req.url.startsWith('/api/clubes/1/dashboard'));

    app.cambiarClub(2);

    expect(pendiente.cancelled).toBe(true);
    http.match(() => true);
    expect(app.dashboard()).toBeNull();
  });

  it('descarta una respuesta que llega para un club que ya no está activo', () => {
    const app = preparar();
    app.cargarDashboard();
    const pendiente = http.expectOne((req) => req.url.startsWith('/api/clubes/1/dashboard'));

    // Cambio directo, sin pasar por cambiarClub(): la respuesta igual se ignora.
    app.clubActivoId.set(2);
    pendiente.flush({ sociosActivos: 99 });

    expect(app.dashboard()).toBeNull();
  });

  it('no carga datos mientras el usuario debe cambiar la contraseña inicial', () => {
    const app = preparar({ ...admin, debeCambiarPassword: true });

    app.cargarDatosIniciales({ ...admin, debeCambiarPassword: true });
    http.expectNone(() => true);

    app.cargarDatosIniciales(admin);
    http.expectOne('/api/clubes');
    http.match(() => true);
  });
});
