import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ClubContextStore } from '../../core/club/club-context.store';
import { ReportesData, SocioVista } from '../../core/models/gestion.models';
import { ReportesPage } from './reportes-page';

const anio = new Date().getFullYear();
const reporte = (socios: number, cobrado: number): ReportesData => ({
  sociosPorClub: [{ club: 'Club', socios, actividades: 0 }],
  pagosPorMes: [{ mes: 'Ene', valor: cobrado }],
  asistenciaMensual: [],
  deudaPendiente: 0,
  deudaVencida: 0,
  cuotasConDeuda: 0,
  sociosConDeuda: 0,
});

describe('Pantalla de reportes', () => {
  let http: HttpTestingController;
  let club: ClubContextStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [ReportesPage], providers: [provideHttpClient(), provideHttpClientTesting()] }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    club = TestBed.inject(ClubContextStore);
    club.clubesDisponibles.set([
      { clubId: 1, clubNombre: 'Club A' },
      { clubId: 2, clubNombre: 'Club B' },
    ] as never);
  });

  afterEach(() => http.verify());

  it('al cambiar de club descarta el reporte anterior y no lo pisa con una respuesta vieja', () => {
    club.clubActivoId.set(1);
    const fixture = TestBed.createComponent(ReportesPage);
    fixture.detectChanges();
    const anterior = http.expectOne(`/api/clubes/1/reportes?anio=${anio}`);

    club.clubActivoId.set(2);
    fixture.detectChanges();
    expect(anterior.cancelled).toBe(true);
    http.expectOne(`/api/clubes/2/reportes?anio=${anio}`).flush(reporte(7, 1500));
    fixture.detectChanges();

    const texto: string = fixture.nativeElement.textContent;
    expect(texto).toContain('Reportes de Club B');
    expect(texto).toContain('$ 1.500');
  });

  it('cuenta activos e inactivos según el estado con el que se pidió el reporte', () => {
    club.clubActivoId.set(1);
    club.socios.set([{ estado: 'ACTIVO' }, { estado: 'ACTIVO' }, { estado: 'INACTIVO' }] as SocioVista[]);
    const fixture = TestBed.createComponent(ReportesPage);
    fixture.detectChanges();
    http.expectOne(`/api/clubes/1/reportes?anio=${anio}`).flush(reporte(3, 0));
    fixture.detectChanges();
    const page = fixture.componentInstance as unknown as { estadoSocio: string; aplicarFiltros(): void; sociosActivos(): number; sociosInactivos(): number };
    expect([page.sociosActivos(), page.sociosInactivos()]).toEqual([2, 1]);

    // Cambiar el filtro sin aplicarlo no altera lo que se muestra.
    page.estadoSocio = 'INACTIVO';
    expect([page.sociosActivos(), page.sociosInactivos()]).toEqual([2, 1]);

    page.aplicarFiltros();
    http.expectOne(`/api/clubes/1/reportes?anio=${anio}&estadoSocio=INACTIVO`).flush(reporte(1, 0));
    expect([page.sociosActivos(), page.sociosInactivos()]).toEqual([0, 1]);
  });
});
