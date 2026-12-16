import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { AuthSessionStore } from '../../core/auth/auth-session.store';
import { UsuarioApp } from '../../core/auth/auth.models';
import { ClubContextStore, RecargaClub } from '../../core/club/club-context.store';
import { ActividadVista, AsistenciaVista, ClubVista } from '../../core/models/gestion.models';
import { GruposStore } from '../actividades/grupos.store';
import { esFechaDeClase, fechaActualIso } from '../actividades/horario';
import { InscripcionesPage } from '../inscripciones/inscripciones-page';
import { SociosStore } from '../socios/socios.store';
import { AsistenciasPage } from './asistencias-page';

const club: ClubVista = { id: 1, nombre: 'Centro', direccion: '', estado: 'ACTIVO', tipoInstitucion: 'CLUB',
  modulos: ['PARTICIPANTES', 'ACTIVIDADES', 'ASISTENCIAS'] };
const grupo = (id: number, dias: string, datos: Partial<ActividadVista> = {}): ActividadVista => ({
  id, clubId: 1, clubNombre: 'Centro', nombre: `Grupo ${id}`, profesor: '', dias, categoria: 'Bienestar', icono: 'check',
  cupo: 10, inscriptos: 0, estado: 'ACTIVA', tipo: 'ACTIVIDAD', asistenciaHabilitada: true, ...datos,
});
const fila = (socioId: number, estado: AsistenciaVista['estado'] = 'AUSENTE'): AsistenciaVista => ({
  id: null, actividadId: 1, socioId, socioNombre: `Socio ${socioId}`, socioDni: String(socioId), socioTelefono: '',
  fecha: '2026-12-15', presente: estado === 'PRESENTE', estado,
});
const usuario = (datos: Partial<UsuarioApp>): UsuarioApp => ({
  id: 1, dni: '1', nombre: 'Ana', apellido: 'Paz', rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [], ...datos,
});
const profesor = usuario({ rol: 'PROFESOR', clubes: [{ clubId: 1, clubNombre: 'Centro', rol: 'PROFESOR', actividadIds: [1] }] });
const url = (fecha: string, actividadId = 1, clubId = 1) => `/api/clubes/${clubId}/actividades/${actividadId}/asistencias/${fecha}`;

describe('Asistencias', () => {
  let http: HttpTestingController;
  let store: ClubContextStore;
  let grupos: GruposStore;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AsistenciasPage, InscripcionesPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    store = TestBed.inject(ClubContextStore);
    grupos = TestBed.inject(GruposStore);
    TestBed.inject(AuthSessionStore).setUser(usuario({}));
    store.clubes.set([club]);
    store.clubActivoId.set(1);
  });

  afterEach(() => http.verify());

  function abrir() {
    const fixture = TestBed.createComponent(AsistenciasPage);
    fixture.detectChanges();
    return { fixture, page: fixture.componentInstance as any };
  }

  it('pide la lista al abrir y la vuelve a pedir al cambiar de grupo, de fecha o de club', () => {
    store.actividades.set([grupo(1, ''), grupo(2, '')]);
    grupos.actividadAsistenciaId.set(1);
    grupos.fechaAsistencia.set('2026-12-15');
    const { fixture, page } = abrir();
    http.expectOne(url('2026-12-15')).flush([fila(1), fila(2, 'PRESENTE')]);
    expect(page.presentes()).toBe(1);
    expect(page.porcentaje()).toBe(50);

    page.cambiarActividad('2');
    fixture.detectChanges();
    expect(page.asistencia()).toEqual([]);
    http.expectOne(url('2026-12-15', 2)).flush([fila(3)]);

    // Un pedido que queda viejo se cancela: no puede pisar la lista del día nuevo.
    page.fecha.set('2026-12-16');
    fixture.detectChanges();
    const viejo = http.expectOne(url('2026-12-16', 2));
    page.fecha.set('2026-12-17');
    fixture.detectChanges();
    expect(viejo.cancelled).toBe(true);
    http.expectOne(url('2026-12-17', 2)).flush([fila(4)]);
    expect(page.asistencia().map((item: AsistenciaVista) => item.socioId)).toEqual([4]);

    store.clubActivoId.set(2);
    fixture.detectChanges();
    http.expectOne(url('2026-12-17', 2, 2)).flush([]);
  });

  it('no pide nada si la fecha no es día de clase del grupo', () => {
    store.actividades.set([grupo(1, 'Martes 10:00 hs')]);
    grupos.actividadAsistenciaId.set(1);
    grupos.fechaAsistencia.set('2026-12-16'); // miércoles
    const { page } = abrir();
    http.expectNone(() => true);
    expect(page.puedeEditar()).toBe(false);
    expect(page.aviso()).toContain('no corresponde');
  });

  it('un profesor solo carga el día de hoy; quien opera el club, cualquier día de clase', () => {
    store.actividades.set([grupo(1, '')]);
    grupos.actividadAsistenciaId.set(1);
    grupos.fechaAsistencia.set('2020-01-07');
    TestBed.inject(AuthSessionStore).setUser(profesor);
    const { fixture, page } = abrir();
    http.expectOne(url('2020-01-07')).flush([fila(1)]);
    expect(page.puedeEditar()).toBe(false);
    page.marcarTodosPresentes();
    expect(page.presentes()).toBe(0);

    TestBed.inject(AuthSessionStore).setUser(usuario({}));
    fixture.detectChanges();
    expect(page.puedeEditar()).toBe(true);
  });

  it('guarda lo marcado y pide recargar el dashboard', () => {
    store.actividades.set([grupo(1, '')]);
    grupos.actividadAsistenciaId.set(1);
    grupos.fechaAsistencia.set('2026-12-15');
    const recargas: RecargaClub[] = [];
    store.recargas$.subscribe((recarga) => recargas.push(recarga));
    const { page } = abrir();
    http.expectOne(url('2026-12-15')).flush([fila(1), fila(2)]);
    page.cambiarEstado(page.asistencia()[1], 'JUSTIFICADO');
    page.marcarTodosPresentes();
    page.cambiarEstado(page.asistencia()[0], 'AUSENTE');
    page.guardar();
    const req = http.expectOne({ method: 'POST', url: url('2026-12-15') });
    expect(req.request.body).toEqual([{ socioId: 1, estado: 'AUSENTE' }, { socioId: 2, estado: 'PRESENTE' }]);
    req.flush([fila(1), fila(2, 'PRESENTE')]);
    expect(page.mensaje()).toBe('Asistencia guardada: 1 de 2 presentes.');
    expect(recargas).toEqual([{ tipo: 'dashboard' }]);
  });

  it('cuenta quiénes faltan marcar: lo ya guardado cuenta como marcado', () => {
    store.actividades.set([grupo(1, '')]);
    grupos.actividadAsistenciaId.set(1);
    grupos.fechaAsistencia.set('2026-12-15');
    const { fixture, page } = abrir();
    http.expectOne(url('2026-12-15')).flush([fila(1), fila(2), { ...fila(3, 'PRESENTE'), id: 30 }]);
    expect(page.sinMarcar()).toBe(2);
    expect(page.textoGuardar()).toBe('Guardar (faltan 2 sin marcar)');
    // Sin marcar, ningún botón se ve elegido aunque el backend lo traiga como ausente.
    fixture.detectChanges();
    const elegidos = () => fixture.nativeElement.querySelectorAll('.asi-seg[aria-pressed=true]').length;
    expect(elegidos()).toBe(1);
    page.cambiarEstado(page.asistencia()[0], 'AUSENTE');
    fixture.detectChanges();
    expect(page.textoGuardar()).toBe('Guardar (falta 1 sin marcar)');
    expect(elegidos()).toBe(2);
    page.marcarTodosPresentes();
    expect(page.textoGuardar()).toBe('Guardar asistencia');
  });

  it('sin grupo elegido propone el primero que tiene clase ese día', () => {
    store.actividades.set([grupo(1, 'Martes 10:00 hs'), grupo(2, 'Miércoles 10:00 hs')]);
    grupos.actividadAsistenciaId.set(null);
    grupos.fechaAsistencia.set('2026-12-16'); // miércoles
    const { fixture } = abrir();
    fixture.detectChanges();
    expect(grupos.actividadAsistenciaId()).toBe(2);
    http.expectOne(url('2026-12-16', 2)).flush([]);
  });

  it('"Tomar asistencia" lleva a quien opera el club a la próxima clase; a un profesor no le cambia la fecha', () => {
    const martes = grupo(5, 'Martes 10:00 hs');
    grupos.fechaAsistencia.set('2020-01-08'); // miércoles
    expect(grupos.tomarAsistencia(martes)).toBe(true);
    expect(grupos.actividadAsistenciaId()).toBe(5);
    expect(esFechaDeClase(martes.dias, grupos.fechaAsistencia())).toBe(true);
    expect(grupos.fechaAsistencia() >= fechaActualIso()).toBe(true);

    TestBed.inject(AuthSessionStore).setUser(profesor);
    grupos.fechaAsistencia.set('2020-01-08');
    expect(grupos.tomarAsistencia(grupo(6, 'Martes 10:00 hs'))).toBe(true);
    expect(grupos.fechaAsistencia()).toBe('2020-01-08');

    expect(grupos.tomarAsistencia(grupo(7, '', { asistenciaHabilitada: false }))).toBe(false);
    expect(grupos.actividadAsistenciaId()).toBe(6);
  });

  it('Inscripciones abre la ficha del participante en Socios', () => {
    const navegar = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    const seleccionar = vi.spyOn(TestBed.inject(SociosStore), 'seleccionar').mockImplementation(() => undefined);
    const page = TestBed.createComponent(InscripcionesPage).componentInstance as any;
    const socio = { id: 3, nombre: 'Ana', apellido: 'Paz' } as any;
    page.gestionar(socio);
    expect(seleccionar).toHaveBeenCalledWith(socio);
    expect(navegar).toHaveBeenCalledWith('/socios');
  });
});
