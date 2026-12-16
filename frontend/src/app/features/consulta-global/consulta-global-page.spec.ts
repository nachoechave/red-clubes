import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ConsultaGlobalPage } from './consulta-global-page';
import { SocioConsulta } from './consulta-global.service';

const consultor: UsuarioApp = { id: 9, dni: '1', nombre: 'Eva', apellido: 'Sol', rol: 'CONSULTOR_GLOBAL', estado: 'ACTIVO',
  debeCambiarPassword: false, clubes: [] };
const socio = (id: number, clubId: number, nombre: string): SocioConsulta => ({
  id, clubId, nombre, apellido: 'Paz', dni: `3000${id}`, numeroSocio: id, estado: 'ACTIVO', telefono: null, email: null,
  direccion: null, fechaNacimiento: null, fechaAlta: null, mesesPagadosHistoricos: 0, mesesPendientesHistoricos: 0,
});

describe('Consulta global', () => {
  let http: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConsultaGlobalPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  function abrir() {
    const fixture = TestBed.createComponent(ConsultaGlobalPage);
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance as any };
  }

  it('al abrir pide instituciones y participantes, y filtra por institución y por texto', () => {
    TestBed.inject(AuthSessionStore).setUser(consultor);
    const { fixture, page } = abrir();
    http.expectOne('/api/consulta-global/clubes').flush([
      { id: 1, nombre: 'Club A', sociosTotales: 3, sociosActivos: 2 }, { id: 2, nombre: 'Club B', sociosTotales: 1, sociosActivos: 1 },
    ]);
    http.expectOne('/api/consulta-global/socios').flush([socio(1, 1, 'Ana'), socio(2, 1, 'Beto'), socio(3, 2, 'Carla')]);
    fixture.detectChanges();

    expect(page.totalSocios()).toBe(4);
    expect(page.totalActivos()).toBe(3);
    expect(page.cargando()).toBe(false);
    expect(fixture.nativeElement.querySelectorAll('tbody tr').length).toBe(3);
    page.clubId.set(1);
    expect(page.filtrados().map((s: SocioConsulta) => s.nombre)).toEqual(['Ana', 'Beto']);
    page.busqueda.set('beto');
    expect(page.filtrados().map((s: SocioConsulta) => s.nombre)).toEqual(['Beto']);
    expect(page.nombreClub(2)).toBe('Club B');
  });

  it('muestra qué pedido falló', () => {
    TestBed.inject(AuthSessionStore).setUser(consultor);
    const { fixture, page } = abrir();
    http.expectOne('/api/consulta-global/clubes').flush([]);
    http.expectOne('/api/consulta-global/socios').flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]').textContent).toContain('No se pudieron obtener los socios.');

    page.cargar();
    http.expectOne('/api/consulta-global/clubes').flush({}, { status: 500, statusText: 'Error' });
    expect(page.error()).toBe('No se pudieron obtener las instituciones.');
  });

  it('no pide nada si el usuario no es consultor global', () => {
    TestBed.inject(AuthSessionStore).setUser({ ...consultor, rol: 'ADMINISTRADOR' });
    abrir();
    http.expectNone('/api/consulta-global/clubes');
  });
});
