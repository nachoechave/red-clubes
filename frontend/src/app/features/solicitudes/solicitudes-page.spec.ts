import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { ClubVista } from '../../core/models/gestion.models';
import { NoEncontradoPage } from '../../core/routing/no-encontrado-page';
import { SolicitudesComponent } from './solicitudes';
import { SolicitudesPage } from './solicitudes-page';

const club: ClubVista = { id: 1, nombre: 'Centro', direccion: '', estado: 'ACTIVO', tipoInstitucion: 'CLUB', modulos: ['PARTICIPANTES'] };
const usuario = (rol: UsuarioApp['rol'], rolClub: 'ADMINISTRADOR' | 'OPERADOR' = 'ADMINISTRADOR'): UsuarioApp => ({
  id: 1, dni: '1', nombre: 'Ana', apellido: 'Paz', rol, estado: 'ACTIVO', debeCambiarPassword: false,
  clubes: [{ clubId: 1, clubNombre: 'Centro', rol: rolClub, actividadIds: [] }],
});

describe('Pantallas de Solicitudes y página no encontrada', () => {
  let http: HttpTestingController;
  let store: ClubContextStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SolicitudesPage, NoEncontradoPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ClubContextStore);
    store.clubes.set([club]);
    store.clubActivoId.set(1);
  });

  it('un administrador ve las solicitudes del club activo y, al aprobar una, se recargan los socios', () => {
    TestBed.inject(AuthSessionStore).setUser(usuario('ADMINISTRADOR'));
    const recargas: RecargaClub[] = [];
    store.recargas$.subscribe((recarga) => recargas.push(recarga));
    const fixture = TestBed.createComponent(SolicitudesPage);
    fixture.detectChanges();
    http.match(() => true);

    const hijo = fixture.debugElement.query((el) => el.componentInstance instanceof SolicitudesComponent);
    expect(hijo.componentInstance.clubId()).toBe(1);
    hijo.componentInstance.aprobada.emit();
    expect(recargas).toEqual([{ tipo: 'socios' }]);
  });

  it('un operador no puede revisar solicitudes', () => {
    TestBed.inject(AuthSessionStore).setUser(usuario('OPERADOR', 'OPERADOR'));
    const fixture = TestBed.createComponent(SolicitudesPage);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No tenés permiso');
    http.expectNone(() => true);
  });

  it('"Volver al inicio" lleva al dashboard, o a la consulta para el consultor global', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const sesion = TestBed.inject(AuthSessionStore);
    sesion.setUser(usuario('ADMINISTRADOR'));
    const fixture = TestBed.createComponent(NoEncontradoPage);
    fixture.detectChanges();
    const boton: HTMLButtonElement = fixture.nativeElement.querySelector('button');
    boton.click();
    expect(navegar).toHaveBeenLastCalledWith('/dashboard');
    sesion.setUser(usuario('CONSULTOR_GLOBAL'));
    boton.click();
    expect(navegar).toHaveBeenLastCalledWith('/consulta-global');
  });
});
