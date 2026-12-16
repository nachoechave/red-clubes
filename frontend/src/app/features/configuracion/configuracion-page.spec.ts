import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { ClubVista } from '../../core/models/gestion.models';
import { ConfiguracionPage } from './configuracion-page';

const clubA: ClubVista = { id: 1, nombre: 'Club A', direccion: '', estado: 'ACTIVO', tipoInstitucion: 'CLUB',
  modulos: ['PARTICIPANTES', 'ACTIVIDADES'], nombreParticipantes: 'SOCIOS' };
const clubB: ClubVista = { ...clubA, id: 2, nombre: 'Club B', modulos: ['PARTICIPANTES', 'CATEGORIAS'], nombreParticipantes: 'JUGADORES' };
const usuario = (datos: Partial<UsuarioApp> = {}): UsuarioApp => ({
  id: 1, dni: '30111222', username: 'admin', email: 'admin@example.test', nombre: 'Ana', apellido: 'Paz', rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [], ...datos,
});

describe('Configuración', () => {
  let http: HttpTestingController;
  let store: ClubContextStore;
  let sesion: AuthSessionStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ConfiguracionPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ClubContextStore);
    sesion = TestBed.inject(AuthSessionStore);
    sesion.setUser(usuario());
    store.clubes.set([clubA, clubB]);
    store.clubActivoId.set(1);
  });

  afterEach(() => http.verify());

  function abrir() {
    const fixture = TestBed.createComponent(ConfiguracionPage);
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance as any, html: fixture.nativeElement as HTMLElement };
  }

  it('muestra los módulos del club activo y los vuelve a leer al cambiar de club', () => {
    const { fixture, page } = abrir();
    expect(page.modulos).toEqual(['PARTICIPANTES', 'ACTIVIDADES']);
    page.alternarModulo('CUOTAS', true);
    store.clubActivoId.set(2);
    fixture.detectChanges();
    expect(page.modulos).toEqual(['PARTICIPANTES', 'CATEGORIAS']);
    expect(page.participantes).toBe('JUGADORES');
  });

  it('guarda los módulos, actualiza el club y pide recargar todo', () => {
    const { fixture, page, html } = abrir();
    const recargas: RecargaClub[] = [];
    store.recargas$.subscribe((recarga) => recargas.push(recarga));
    page.alternarModulo('CUOTAS', true);
    page.alternarModulo('ACTIVIDADES', false);
    page.guardarClub();
    const req = http.expectOne({ method: 'PUT', url: '/api/clubes/1/configuracion' });
    expect(req.request.body).toEqual({ modulos: ['PARTICIPANTES', 'CUOTAS'], nombreParticipantes: 'SOCIOS' });
    req.flush({ ...clubA, modulos: ['PARTICIPANTES', 'CUOTAS'] });
    expect(store.clubActual()?.modulos).toEqual(['PARTICIPANTES', 'CUOTAS']);
    expect(recargas).toEqual([{ tipo: 'todo' }]);
    fixture.detectChanges();
    expect(html.textContent).toContain('Configuración del club guardada.');
  });

  it('solo un administrador del club ve los módulos', () => {
    sesion.setUser(usuario({ rol: 'OPERADOR', clubes: [{ clubId: 1, clubNombre: 'Club A', rol: 'OPERADOR', actividadIds: [] }] }));
    const { html } = abrir();
    expect(html.textContent).not.toContain('Módulos de');
    expect(html.querySelector('[name=perfilNombre]')).not.toBeNull();
  });

  it('guarda nombre y apellido en la sesión', () => {
    const { page } = abrir();
    expect(page.perfilNombre).toBe('Ana');
    page.perfilNombre = 'Ana María';
    page.guardarPerfil();
    const req = http.expectOne({ method: 'PUT', url: '/api/auth/me' });
    expect(req.request.body).toMatchObject({ username: 'admin', email: 'admin@example.test' });
    req.flush(usuario({ nombre: 'Ana María' }));
    expect(sesion.usuario()?.nombre).toBe('Ana María');
    expect(page.perfilMensaje()).toBe('Datos actualizados correctamente.');
  });

  it('guarda el usuario y correo de acceso y muestra los conflictos devueltos', () => {
    const { page, html } = abrir();
    expect(html.querySelector('[name=perfilUsername]')).not.toBeNull();
    expect(html.querySelector('[name=perfilEmail]')).not.toBeNull();
    page.perfilUsername = 'nuevo.admin'; page.perfilEmail = 'nuevo@example.test';
    page.guardarPerfil();
    const req = http.expectOne({ method: 'PUT', url: '/api/auth/me' });
    expect(req.request.body).toMatchObject({ username: 'nuevo.admin', email: 'nuevo@example.test' });
    req.flush({ message: 'El correo electrónico ya está en uso' }, { status: 400, statusText: 'Bad Request' });
    expect(page.perfilError()).toBe('El correo electrónico ya está en uso');
    expect(sesion.usuario()?.username).toBe('admin');
  });

  it('cambia la contraseña: valida la confirmación, limpia el formulario y no pisa el perfil en edición', () => {
    const { fixture, page } = abrir();
    page.perfilNombre = 'Sin guardar';
    page.passwordActual = 'vieja12345';
    page.nuevaPassword = 'nueva12345';
    page.confirmarPassword = 'otra12345';
    page.cambiarPassword();
    expect(page.passwordError()).toBe('Las contraseñas nuevas no coinciden.');

    page.confirmarPassword = 'nueva12345';
    page.cambiarPassword();
    const req = http.expectOne({ method: 'POST', url: '/api/auth/cambiar-password' });
    expect(req.request.body).toEqual({ passwordActual: 'vieja12345', nuevaPassword: 'nueva12345' });
    req.flush(usuario());
    fixture.detectChanges();
    expect(page.passwordMensaje()).toBe('Contraseña actualizada correctamente.');
    expect([page.passwordActual, page.nuevaPassword, page.confirmarPassword]).toEqual(['', '', '']);
    expect(page.perfilNombre).toBe('Sin guardar');
  });
});
