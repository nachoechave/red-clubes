import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore } from '../../core/club/club-context.store';
import { UsuariosPage } from './usuarios-page';

const usuario = (id: number, datos: Partial<UsuarioApp> = {}): UsuarioApp => ({
  id, dni: String(id), nombre: `Nombre${id}`, apellido: 'Paz', rol: 'PROFESOR', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [], ...datos,
});
const superusuario = usuario(1, { rol: 'SUPERUSUARIO' });
const profe = usuario(2, { clubes: [{ clubId: 2, clubNombre: 'Club B', rol: 'PROFESOR', actividadIds: [7] }] });

describe('Usuarios', () => {
  let http: HttpTestingController;
  let store: ClubContextStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [UsuariosPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ClubContextStore);
    TestBed.inject(AuthSessionStore).setUser(superusuario);
    store.clubesDisponibles.set([
      { clubId: 1, clubNombre: 'Club A', logoUrl: null, rol: 'ADMINISTRADOR', actividadIds: [] },
      { clubId: 2, clubNombre: 'Club B', logoUrl: null, rol: 'ADMINISTRADOR', actividadIds: [] },
    ]);
    store.clubActivoId.set(1);
  });

  afterEach(() => http.verify());

  function abrir(usuarios: UsuarioApp[] = [superusuario, profe]) {
    const fixture = TestBed.createComponent(UsuariosPage);
    fixture.detectChanges();
    http.expectOne('/api/usuarios').flush(usuarios);
    return { fixture, page: fixture.componentInstance as any, html: fixture.nativeElement as HTMLElement };
  }

  it('lista los usuarios al abrir, sin pedir los talleres de cada club', () => {
    const { fixture, html } = abrir();
    fixture.detectChanges();
    expect(html.querySelectorAll('tbody tr').length).toBe(2);
    expect(html.textContent).toContain('Club B · PROFESOR');
    http.expectNone((req) => req.url.includes('/grupos'));
  });

  it('permite desactivar otro superusuario, protege al actual y oculta inactivos', () => {
    const otro = usuario(3, { rol: 'SUPERUSUARIO' });
    const inactivo = usuario(4, { estado: 'INACTIVO' });
    const { fixture, page, html } = abrir([superusuario, otro, inactivo]);
    fixture.detectChanges();
    const filas = () => Array.from(html.querySelectorAll('tbody tr'));
    expect(filas().length).toBe(2);
    expect(filas()[0].textContent).not.toContain('Desactivar');
    expect(filas()[1].textContent).toContain('Desactivar');
    (filas()[1].querySelector('.danger') as HTMLButtonElement).click();
    http.expectOne({ method: 'DELETE', url: '/api/usuarios/3' }).flush({ ...otro, estado: 'INACTIVO' });
    fixture.detectChanges();
    expect(filas().length).toBe(1);
    expect(filas()[0].textContent).toContain(superusuario.nombre);
    page.mostrarInactivos.set(true);
    fixture.detectChanges();
    expect(filas().length).toBe(3);
    expect(filas()[1].textContent).toContain('Activar');
  });

  it('un administrador local no obtiene el botón para desactivar superusuarios', () => {
    TestBed.inject(AuthSessionStore).setUser(usuario(9, { rol: 'ADMINISTRADOR' }));
    const { fixture, html } = abrir([superusuario]);
    fixture.detectChanges();
    expect(html.querySelector('tbody .danger')).toBeNull();
  });

  it('crea un usuario con el club activo y el rol de club que corresponde', () => {
    const { fixture, page } = abrir();
    store.clubActivoId.set(2);
    fixture.detectChanges();
    page.nuevoUsuario.dni = '40111222';
    page.cambiarRolNuevo('OPERADOR');
    page.crear();
    const req = http.expectOne({ method: 'POST', url: '/api/usuarios' });
    expect(req.request.body.rol).toBe('OPERADOR');
    expect(req.request.body.asignaciones).toEqual([{ clubId: 2, rolClub: 'OPERADOR', actividadIds: [] }]);
    req.flush(usuario(3));
    http.expectOne('/api/usuarios').flush([]);
    expect(page.nuevoUsuario.dni).toBe('');

    page.cambiarRolNuevo('CONSULTOR_GLOBAL');
    page.crear();
    const consultor = http.expectOne({ method: 'POST', url: '/api/usuarios' });
    expect(consultor.request.body.asignaciones).toEqual([]);
    consultor.flush({}, { status: 400, statusText: 'Bad Request' });
    expect(page.error()).toBe('No se pudo crear el usuario. Revisá los datos y permisos.');
  });

  it('los talleres de un club que no es el activo también se cargan para asignar', () => {
    const { page } = abrir();
    page.editarAsignaciones(profe);
    store.clubActivoId.set(1); // el club de la asignación (2) no es el activo
    http.expectOne('/api/clubes/2/grupos').flush([{ id: 7, nombre: 'Yoga' }, { id: 8, nombre: 'Tango' }]);
    expect(page.actividadesDeAsignacion(2).map((grupo: { nombre: string }) => grupo.nombre)).toEqual(['Yoga', 'Tango']);

    page.toggleActividadAsignacion(0, 8, true);
    page.toggleActividadAsignacion(0, 7, false);
    page.agregarAsignacion();
    expect(page.asignacionesForm[1]).toEqual({ clubId: 1, rolClub: 'PROFESOR', actividadIds: [] });
    http.expectOne('/api/clubes/1/grupos').flush([]);
    page.cambiarClubAsignacion(1, 2); // ya pedido: no se repite
    http.expectNone('/api/clubes/2/grupos');

    page.guardarAsignaciones();
    const req = http.expectOne({ method: 'PUT', url: '/api/usuarios/2/asignaciones' });
    expect(req.request.body.asignaciones).toEqual([
      { clubId: 2, rolClub: 'PROFESOR', actividadIds: [8] },
      { clubId: 2, rolClub: 'PROFESOR', actividadIds: [] },
    ]);
    req.flush({ ...profe, nombre: 'Actualizado' });
    expect(page.editandoAsignaciones()).toBeNull();
    expect(page.usuarios()[1].nombre).toBe('Actualizado');
  });

  it('activar y desactivar reemplazan al usuario en la lista o muestran el error', () => {
    const { page } = abrir();
    page.desactivar(2);
    http.expectOne({ method: 'DELETE', url: '/api/usuarios/2' }).flush({ ...profe, estado: 'INACTIVO' });
    expect(page.usuarios()[1].estado).toBe('INACTIVO');
    page.activar(2);
    http.expectOne({ method: 'PUT', url: '/api/usuarios/2/activar' }).flush({}, { status: 500, statusText: 'Error' });
    expect(page.error()).toBe('No se pudo activar el usuario.');
  });
});
