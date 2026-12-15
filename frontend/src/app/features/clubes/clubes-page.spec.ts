import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { ClubVista } from '../../core/models/gestion.models';
import { ClubesPage } from './clubes-page';

const clubA: ClubVista = { id: 1, nombre: 'Club A', direccion: 'Calle 1', estado: 'ACTIVO', tipoInstitucion: 'CLUB', logoUrl: null };
const clubB: ClubVista = { ...clubA, id: 2, nombre: 'Club B' };
const usuario = (datos: Partial<UsuarioApp>): UsuarioApp => ({
  id: 1, dni: '1', nombre: 'Ana', apellido: 'Paz', rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [], ...datos,
});

describe('Clubes', () => {
  let http: HttpTestingController;
  let store: ClubContextStore;
  let recargas: RecargaClub[];
  let navegar: ReturnType<typeof vi.spyOn>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ClubesPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ClubContextStore);
    TestBed.inject(AuthSessionStore).setUser(usuario({}));
    store.clubes.set([clubA, clubB]);
    store.clubActivoId.set(1);
    recargas = [];
    store.recargas$.subscribe((recarga) => recargas.push(recarga));
  });

  afterEach(() => http.verify());

  function abrir() {
    const fixture = TestBed.createComponent(ClubesPage);
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance as any, html: fixture.nativeElement as HTMLElement };
  }

  it('"Ver dashboard" activa ese club y abre el dashboard', () => {
    const { page } = abrir();
    page.verDashboard(clubB);
    expect(recargas).toEqual([{ tipo: 'activarClub', clubId: 2 }]);
    expect(navegar).toHaveBeenCalledWith('/dashboard');
  });

  it('crear un club lo suma a la lista, lo activa y muestra el aviso', () => {
    const { fixture, page, html } = abrir();
    page.nuevoClub();
    page.form.nombre = 'Club C';
    page.form.direccion = 'Calle 3';
    page.guardar();
    const req = http.expectOne({ method: 'POST', url: '/api/clubes' });
    expect(req.request.body).toEqual({ nombre: 'Club C', direccion: 'Calle 3', logoUrl: null, estado: 'ACTIVO', tipoInstitucion: 'CLUB' });
    req.flush({ ...clubA, id: 3, nombre: 'Club C', direccion: 'Calle 3' });
    expect(store.clubes().map((club) => club.nombre)).toEqual(['Club A', 'Club B', 'Club C']);
    expect(recargas).toEqual([{ tipo: 'activarClub', clubId: 3, clubesCambiados: true }]);
    expect(page.panelAbierto()).toBe(false);
    fixture.detectChanges();
    expect(html.textContent).toContain('Club creado correctamente.');
  });

  it('editar reemplaza el club en la lista; si falla, el panel queda abierto con el error', () => {
    const { page } = abrir();
    page.editarClub(clubB);
    page.form.nombre = 'Club B2';
    expect(clubB.nombre).toBe('Club B'); // se edita una copia
    page.guardar();
    http.expectOne({ method: 'PUT', url: '/api/clubes/2' }).flush({}, { status: 403, statusText: 'Forbidden' });
    expect(page.panelAbierto()).toBe(true);
    expect(page.error()).toContain('No se pudo guardar el club');

    page.guardar();
    http.expectOne({ method: 'PUT', url: '/api/clubes/2' }).flush({ ...clubB, nombre: 'Club B2' });
    expect(store.clubes().map((club) => club.nombre)).toEqual(['Club A', 'Club B2']);
    expect(page.mensaje()).toBe('Club actualizado correctamente.');
  });

  it('Escape cierra el panel y un usuario que no es superusuario no puede abrirlo', () => {
    const { page } = abrir();
    page.nuevoClub();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(page.panelAbierto()).toBe(false);

    TestBed.inject(AuthSessionStore).setUser(usuario({ rol: 'ADMINISTRADOR', clubes: [{ clubId: 1, clubNombre: 'Club A', rol: 'ADMINISTRADOR', actividadIds: [] }] }));
    page.nuevoClub();
    page.editarClub(clubA);
    expect(page.panelAbierto()).toBe(false);
    expect(page.institucionesLabel()).toBe('Mis instituciones');
  });

  it('rechaza un logo que no es imagen o que pesa más de 1 MB', () => {
    const { page } = abrir();
    const input = document.createElement('input');
    const elegir = (archivo: File) => {
      Object.defineProperty(input, 'files', { value: [archivo], configurable: true });
      page.cargarLogo({ target: input } as unknown as Event);
    };
    elegir(new File(['x'], 'nota.txt', { type: 'text/plain' }));
    expect(page.error()).toBe('Seleccioná una imagen válida para el logo.');
    elegir(new File([new Uint8Array(1_000_001)], 'logo.png', { type: 'image/png' }));
    expect(page.error()).toBe('El logo no puede superar 1 MB.');
  });
});
