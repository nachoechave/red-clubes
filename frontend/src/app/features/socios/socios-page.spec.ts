import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { ActividadVista, CuotaVista, SocioVista } from '../../core/models/gestion.models';
import { CuotasStore } from '../cuotas/cuotas.store';
import { NuevoSocioPage } from './nuevo-socio-page';
import { SociosPage } from './socios-page';
import { SociosStore } from './socios.store';
import { crearSocioVacio } from './socio-texto';

const socio = (id: number, datos: Partial<SocioVista> = {}): SocioVista =>
  ({ ...crearSocioVacio(1), id, nombre: `Nombre${id}`, apellido: `Apellido${id}`, dni: `3000000${id}`, ...datos });
const grupo = (id: number, nombre: string) => ({ id, nombre, dias: 'Lunes' }) as ActividadVista;

describe('Socios', () => {
  let http: HttpTestingController;
  let club: ClubContextStore;
  let store: SociosStore;
  let recargas: RecargaClub[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SociosPage, NuevoSocioPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    club = TestBed.inject(ClubContextStore);
    store = TestBed.inject(SociosStore);
    club.clubActivoId.set(1);
    recargas = [];
    club.recargas$.subscribe((recarga) => recargas.push(recarga));
  });

  afterEach(() => http.verify());

  it('filtra por grupo y por rango de edad', () => {
    const anio = new Date().getFullYear();
    club.socios.set([
      socio(1, { fechaNacimiento: `${anio - 75}-01-01` }),
      socio(2, { fechaNacimiento: `${anio - 30}-01-01` }),
      socio(3, { fechaNacimiento: null }),
    ]);
    club.socioActividades.set({ 1: [grupo(9, 'Yoga')], 2: [grupo(8, 'Tango')], 3: [] });

    store.actividadFiltro.set('Yoga');
    expect(store.filtrados().map((s) => s.id)).toEqual([1]);
    store.actividadFiltro.set('TODAS');
    store.edadFiltro.set('70_79');
    expect(store.filtrados().map((s) => s.id)).toEqual([1]);
    expect(store.nombresDeGrupo()).toEqual(['Yoga', 'Tango']);
  });

  it('no aplica grupos de un participante si la respuesta llega después de cambiar de club', () => {
    const ana = socio(5);
    store.seleccionar(ana);
    const pedido = http.expectOne('/api/clubes/1/socios/5/grupos');
    club.clubActivoId.set(2);
    pedido.flush([grupo(1, 'Del club anterior')]);
    expect(club.socioActividades()[5]).toBeUndefined();
  });

  it('al guardar la edición pide recargar el club con el participante editado seleccionado', () => {
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.editar(socio(4));
    page.socioForm.nombre = '  Ana  ';
    page.socioForm.fechaNacimiento = '05/03/1950';
    page.guardarEdicion();
    const req = http.expectOne('/api/clubes/1/socios/4');
    expect(req.request.body).toMatchObject({ nombre: 'Ana', fechaNacimiento: '1950-03-05' });
    req.flush(socio(4, { nombre: 'Ana' }));
    expect(page.socioEditando()).toBeNull();
    expect(recargas).toEqual([{ tipo: 'todo', socioSeleccionadoId: 4 }]);
  });

  it('muestra en la pantalla los errores que antes solo se veían con la edición abierta', () => {
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    (fixture.componentInstance as any).alternarEstado(socio(4));
    http.expectOne('/api/clubes/1/socios/4').flush({}, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[role=alert]')?.textContent).toContain('No se pudo cambiar el estado');
  });

  it('muestra el error de carga de datos del club, en el listado y en el alta', () => {
    club.errorCarga.set('No se pudieron cargar los socios.');
    const listado = TestBed.createComponent(SociosPage);
    listado.detectChanges();
    expect(listado.nativeElement.querySelector('[role=alert]')?.textContent).toContain('No se pudieron cargar los socios.');
    const alta = TestBed.createComponent(NuevoSocioPage);
    alta.detectChanges();
    expect(alta.nativeElement.querySelector('.form-error')?.textContent).toContain('No se pudieron cargar los socios.');
  });

  it('al cambiar de club descarta una importación ya validada', () => {
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.archivoIntegral.set(new File(['x'], 'socios.csv'));
    page.resultadoIntegral.set({ valida: true, ejecutada: false, errores: [] });
    club.clubActivoId.set(2);
    fixture.detectChanges();
    expect(page.archivoIntegral()).toBeNull();
    expect(page.resultadoIntegral()).toBeNull();
    page.ejecutarIntegral(true);
    http.expectNone(() => true);
  });

  it('el alta permite un participante sin DNI y lo envía como null', () => {
    const fixture = TestBed.createComponent(NuevoSocioPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    Object.assign(page.form, { nombre: 'Ana', apellido: 'Sosa', dni: '  ' });
    page.guardar();
    const req = http.expectOne('/api/clubes/1/socios');
    expect(req.request.body.dni).toBeNull();
    req.flush(socio(78));
  });

  it('el alta muestra razón social y envía una empresa sin apellido inventado', async () => {
    const fixture = TestBed.createComponent(NuevoSocioPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    await fixture.whenStable();
    const tipo = fixture.nativeElement.querySelector('[name=nuevoSocioTipoPersona]') as HTMLSelectElement;
    tipo.value = 'EMPRESA';
    tipo.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    const razon = fixture.nativeElement.querySelector('[name=nuevoSocioRazonSocial]') as HTMLInputElement;
    razon.value = '  Empresa de prueba S.A.  ';
    razon.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('[name=nuevoSocioRazonSocial]')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('[name=nuevoSocioApellido]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[name=nuevoSocioFechaNacimiento]')).toBeNull();
    page.guardar();
    const req = http.expectOne('/api/clubes/1/socios');
    expect(req.request.body).toMatchObject({ tipoPersona: 'EMPRESA', razonSocial: 'Empresa de prueba S.A.', nombre: '', apellido: '', dni: null, fechaNacimiento: null });
    req.flush(socio(80, { tipoPersona: 'EMPRESA', razonSocial: 'Empresa de prueba S.A.' }));
  });

  it('rechaza empresa sin razón social y acepta persona con solo apellido', () => {
    const fixture = TestBed.createComponent(NuevoSocioPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.form.tipoPersona = 'EMPRESA';
    page.guardar();
    expect(page.error()).toContain('razón social');
    http.expectNone(() => true);
    Object.assign(page.form, { tipoPersona: 'PERSONA', apellido: 'Perez' });
    page.guardar();
    const req = http.expectOne('/api/clubes/1/socios');
    expect(req.request.body).toMatchObject({ tipoPersona: 'PERSONA', nombre: '', apellido: 'Perez', razonSocial: null });
    req.flush(socio(81));
  });

  it('edita y busca una empresa por razón social conservando el tipo', () => {
    const empresa = socio(6, { tipoPersona: 'EMPRESA', razonSocial: 'Empresa del Sur S.A.', nombre: '', apellido: '',
      email: null as any, telefono: null as any, direccion: null as any,
      emergenciaNombre: null as any, emergenciaTelefono: null as any, emergenciaRelacion: null as any });
    club.socios.set([empresa]);
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    store.busqueda.set('Empresa del Sur');
    fixture.detectChanges();
    expect(store.filtrados()).toEqual([empresa]);
    expect(fixture.nativeElement.querySelector('.pt-nombre').textContent).toContain('Empresa del Sur S.A.');
    page.editar(empresa);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[name=socioRazonSocial]')).not.toBeNull();
    page.socioForm.razonSocial = 'Empresa del Norte S.A.';
    page.guardarEdicion();
    const req = http.expectOne('/api/clubes/1/socios/6');
    expect(req.request.body).toMatchObject({ tipoPersona: 'EMPRESA', razonSocial: 'Empresa del Norte S.A.', nombre: '', apellido: '' });
    req.flush({ ...empresa, razonSocial: 'Empresa del Norte S.A.' });
  });

  it('el alta crea el participante, pide recargar y vuelve al listado', () => {
    const fixture = TestBed.createComponent(NuevoSocioPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.guardar();
    expect(page.error()).toContain('Completá al menos nombre o apellido');
    Object.assign(page.form, { nombre: 'Luis', apellido: 'Paz', dni: '30111000' });
    page.guardar();
    page.guardar();
    const req = http.expectOne('/api/clubes/1/socios');
    expect(req.request.method).toBe('POST');
    req.flush(socio(77));
    expect(recargas).toEqual([{ tipo: 'todo', socioSeleccionadoId: 77 }]);
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/socios');
  });

  it('los chips filtran por estado, deuda y grupo, y la ficha lleva a pagar', () => {
    club.socios.set([socio(1), socio(2), socio(3, { estado: 'INACTIVO' })]);
    club.socioActividades.set({ 1: [grupo(9, 'Yoga')], 2: [], 3: [] });
    club.cuotas.set([{ id: 1, socioId: 2, estado: 'VENCIDA', saldoPendiente: 5000, vencimiento: '2026-01-10', periodo: '2026-01' } as CuotaVista]);
    club.cuotasCargadas.set(true);
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    const ids = () => page.lista().map((s: SocioVista) => s.id);

    expect(page.conteo()).toEqual({ activos: 2, inactivos: 1, conDeuda: 1, sinGrupo: 1 });
    page.elegirVista('INACTIVOS');
    expect(ids()).toEqual([3]);
    page.elegirVista('DEUDA');
    expect(ids()).toEqual([2]);
    expect(page.vista()).toBe('DEUDA');
    page.elegirVista('SIN_GRUPO');
    expect(ids()).toEqual([2, 3]);
    page.elegirVista('TODOS');
    expect(ids()).toEqual([1, 2, 3]);

    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pt-etiqueta[data-tono=alerta]')?.textContent).toContain('Debe 1 cuota');
    page.registrarPago(socio(2));
    expect(TestBed.inject(CuotasStore).participante()).toBe('2');
    expect(TestBed.inject(Router).navigateByUrl).toHaveBeenCalledWith('/cuotas');
  });

  it('pagina la tabla de a 25 y vuelve a la primera página al filtrar', () => {
    club.socios.set(Array.from({ length: 30 }, (_, i) => socio(i + 1)));
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    expect(page.visibles().length).toBe(25);
    page.irAPagina(2);
    expect(page.visibles().length).toBe(5);
    expect(page.rango()).toEqual({ desde: 26, hasta: 30, total: 30 });
    store.busqueda.set('Nombre1');
    fixture.detectChanges();
    expect(page.paginaActual()).toBe(1);
  });

  it('al cambiar grupos parte de los que ya tiene, aunque no se lo haya elegido', () => {
    club.socios.set([socio(1)]);
    club.socioActividades.set({ 1: [grupo(9, 'Yoga')] });
    const fixture = TestBed.createComponent(SociosPage);
    fixture.detectChanges();
    const page = fixture.componentInstance as any;
    page.cambiarGrupos(page.preview());
    expect(store.gruposMarcados()).toEqual([9]);
    expect(page.editandoGrupos()).toBe(true);
  });
});
