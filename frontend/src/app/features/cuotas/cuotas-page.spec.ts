import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { CuotaVista, EstadoCuentaSocioVista } from '../../core/models/gestion.models';
import { SociosStore } from '../socios/socios.store';
import { CuotasPage } from './cuotas-page';
import { CuotasStore } from './cuotas.store';
import { DeudoresPage } from './deudores-page';

const cuota = (id: number, datos: Partial<CuotaVista>): CuotaVista => ({
  id, clubId: 1, socioId: 1, socioNombre: 'Ana Ruiz', socioDni: '1', mes: 'Ene', periodo: '2026-01',
  importe: 100, pagado: 0, saldoPendiente: 100, estado: 'PENDIENTE', vencimiento: '2026-01-10', ...datos,
});
const deudor = (socioId: number, nombre: string, deudaTotal: number, alDia = false) => ({
  socioId, socioNombre: nombre, socioDni: String(socioId), estadoSocio: 'ACTIVO', cuotasPendientes: 1, cuotasVencidas: 1,
  cuotasAdeudadas: 1, deudaTotal, alDia,
}) as EstadoCuentaSocioVista;

describe('Cuotas y deudores', () => {
  let http: HttpTestingController;
  let club: ClubContextStore;
  let recargas: RecargaClub[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [CuotasPage, DeudoresPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    club = TestBed.inject(ClubContextStore);
    club.clubActivoId.set(1);
    recargas = [];
    club.recargas$.subscribe((recarga) => recargas.push(recarga));
  });

  afterEach(() => http.verify());

  it('arranca en el último mes con cuotas y filtra por período y por chip', () => {
    club.cuotas.set([
      cuota(1, { periodo: '2026-01', estado: 'PAGADA', saldoPendiente: 0 }),
      cuota(2, { periodo: '2026-02', estado: 'PENDIENTE', vencimiento: '2099-02-10' }),
      cuota(3, { periodo: '2026-02', estado: 'VENCIDA', vencimiento: '2026-02-10' }),
    ]);
    const page = TestBed.createComponent(CuotasPage).componentInstance as any;
    const ids = () => page.cuotasFiltradas().map((c: CuotaVista) => c.id);
    expect(page.periodoElegido()).toBe('2026-02');
    expect(ids()).toEqual([2, 3]);
    page.periodoFiltro.set('TODOS');
    expect(ids()).toEqual([1, 2, 3]);
    expect(page.conteoVistas()).toMatchObject({ TODAS: 3, SIN_PAGAR: 2, VENCIDAS: 1, PAGADAS: 1 });
    page.elegirVista('VENCIDAS');
    expect(ids()).toEqual([3]);
    page.elegirVista('PAGADAS');
    expect(ids()).toEqual([1]);
  });

  it('con un participante elegido muestra solo sus cuotas y se puede quitar', () => {
    club.cuotas.set([cuota(1, { socioId: 1 }), cuota(2, { socioId: 2, socioNombre: 'Luis Paz' })]);
    TestBed.inject(CuotasStore).participante.set('2');
    const page = TestBed.createComponent(CuotasPage).componentInstance as any;
    expect(page.cuotasFiltradas().map((c: CuotaVista) => c.id)).toEqual([2]);
    page.quitarParticipante();
    expect(page.cuotasFiltradas().map((c: CuotaVista) => c.id)).toEqual([1, 2]);
  });

  it('muestra en pantalla un pago inválido y, si es válido, lo registra y pide recargar las cuotas', () => {
    const fixture = TestBed.createComponent(CuotasPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    const pendiente = cuota(7, { saldoPendiente: 100 });

    page.pagoImportes[7] = 150;
    page.registrarPago(pendiente);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('no puede superar el saldo');

    delete page.pagoImportes[7];
    page.registrarPago(pendiente);
    const req = http.expectOne('/api/clubes/1/cuotas/7/pagos');
    expect(req.request.body).toEqual({ importe: 100, medioPago: 'EFECTIVO' });
    req.flush({});
    expect(page.mensaje()).toBe('Pago completo registrado correctamente.');
    expect(recargas).toEqual([{ tipo: 'cuotas' }]);
  });

  it('genera las cuotas del mes, avisa cuántas y pasa a mostrar ese mes', () => {
    const fixture = TestBed.createComponent(CuotasPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.periodo = '2027-01';
    page.importe = 5000;
    page.vencimiento = '2027-01-10';
    page.generarMes();
    const req = http.expectOne('/api/clubes/1/cuotas/generacion');
    expect(req.request.body).toEqual({ periodo: '2027-01', importe: 5000, vencimiento: '2027-01-10' });
    req.flush({ periodo: '2027-01', creadas: 4, omitidas: 1, cuotas: [] });
    expect(page.mensaje()).toBe('Se generaron 4 cuotas de Enero 2027. A 1 persona no se le generó porque está inactiva o ya la tenía.');
    expect(page.periodoFiltro()).toBe('2027-01');
    expect(recargas).toEqual([{ tipo: 'cuotas' }]);
  });

  it('Deudores: la búsqueda filtra la tabla pero no los totales, y "Ver cuotas" abre Cuotas con ese participante', () => {
    club.estadoCuentaSocios.set([deudor(1, 'Ana Ruiz', 300), deudor(2, 'Luis Paz', 500), deudor(3, 'Al Día', 0, true)]);
    TestBed.inject(SociosStore).busqueda.set('ana');
    const fixture = TestBed.createComponent(DeudoresPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    expect(page.deudoresFiltrados().map((d: EstadoCuentaSocioVista) => d.socioId)).toEqual([1]);
    expect([page.deudores().length, page.deudaTotal(), page.sociosAlDia()]).toEqual([2, 800, 1]);

    page.verCuotas(2);
    expect(TestBed.inject(CuotasStore).participante()).toBe('2');
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/cuotas');
  });

  it('al cambiar de club descarta una importación de deuda elegida para el club anterior', () => {
    const fixture = TestBed.createComponent(DeudoresPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.archivo.set(new File(['x'], 'deuda.csv'));
    club.clubActivoId.set(2);
    fixture.detectChanges();
    page.importar();
    expect(page.archivo()).toBeNull();
    http.expectNone(() => true);
  });
});
