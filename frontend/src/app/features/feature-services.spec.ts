import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { SocioService } from './socios/socio.service';
import { PagoService } from './cuotas/pago.service';
import { CuotaService } from './cuotas/cuota.service';
import { DashboardService } from './dashboard/dashboard.service';
import { SolicitudesResumenService } from './solicitudes/solicitudes-resumen.service';

describe('feature API services', () => {
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('scopes member requests by club', () => {
    TestBed.inject(SocioService).listar(7).subscribe();
    http.expectOne('/api/clubes/7/socios').flush([]);
  });

  it('uploads members as multipart CSV', () => {
    const archivo = new File(['nombre;apellido;dni'], 'socios.csv', { type: 'text/csv' });
    TestBed.inject(SocioService).importar(7, archivo).subscribe();
    const request = http.expectOne('/api/clubes/7/socios/importacion');
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('archivo')).toBe(archivo);
    request.flush({ valida: true, totalFilas: 0, importados: 0, sociosImportados: [], errores: [] });
  });

  it('registers a payment below its club and fee', () => {
    TestBed.inject(PagoService).registrar(7, 22, 2500, 'TRANSFERENCIA').subscribe();
    const request = http.expectOne('/api/clubes/7/cuotas/22/pagos');
    expect(request.request.method).toBe('POST');
    expect(request.request.body).toEqual({ importe: 2500, medioPago: 'TRANSFERENCIA' });
    request.flush({});
  });

  it('uploads historical debt as multipart CSV', () => {
    const archivo = new File(['dni;periodo;importe;vencimiento'], 'deuda.csv', { type: 'text/csv' });
    TestBed.inject(CuotaService).importarHistorica(7, archivo).subscribe();
    const request = http.expectOne('/api/clubes/7/cuotas/importacion-historica');
    expect(request.request.method).toBe('POST');
    expect(request.request.body instanceof FormData).toBe(true);
    expect((request.request.body as FormData).get('archivo')).toBe(archivo);
    request.flush({ valida: true, totalFilas: 0, importadas: 0, cuotasImportadas: [], errores: [] });
  });

  it('encodes the selected dashboard period', () => {
    TestBed.inject(DashboardService).cargar(7, '2026-08').subscribe();
    http.expectOne('/api/clubes/7/dashboard?periodo=2026-08').flush({});
  });

  it('asks only for the pending request total of the club', () => {
    let total = -1;
    TestBed.inject(SolicitudesResumenService).pendientes(7).subscribe((pagina) => (total = pagina.total));
    const request = http.expectOne((req) => req.url === '/api/clubes/7/solicitudes');
    expect(request.request.method).toBe('GET');
    expect(request.request.params.get('estado')).toBe('PENDIENTE');
    expect(request.request.params.get('pagina')).toBe('0');
    request.flush({ contenido: [], pagina: 0, totalPaginas: 1, total: 3 });
    expect(total).toBe(3);
  });
});
