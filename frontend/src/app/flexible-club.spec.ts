import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter, Router } from '@angular/router';
import { App } from './app';
import { AuthSessionStore } from './core/auth/auth-session.store';
import { ClubVista } from './core/models/gestion.models';
import { etiquetaParticipantes, seccionHabilitada } from './core/models/club-config';
import { ActividadService } from './features/actividades/actividad.service';
import { InscripcionService } from './features/inscripciones/inscripcion.service';
import { ActividadesPage } from './features/actividades/actividades-page';
import { GruposStore } from './features/actividades/grupos.store';
import { ClubContextStore } from './core/club/club-context.store';

const futbol: ClubVista = { id: 1, nombre: 'Club barrial', direccion: 'Calle 1', estado: 'ACTIVO', tipoInstitucion: 'CLUB',
  modulos: ['PARTICIPANTES', 'CATEGORIAS'], nombreParticipantes: 'JUGADORES' };

describe('Configuración flexible', () => {
  it('oculta módulos deshabilitados incluso para rutas directas', () => {
    for (const ruta of ['cuotas', 'asistencias', 'talleres']) expect(seccionHabilitada(futbol, ruta)).toBe(false);
    for (const ruta of ['socios', 'socios/123', 'actividades', 'categorias', 'inscripciones']) expect(seccionHabilitada(futbol, ruta)).toBe(true);
  });
  it('conserva módulos históricos cuando falta configuración', () => {
    expect(seccionHabilitada(undefined, 'cuotas')).toBe(true);
    expect(etiquetaParticipantes(undefined)).toBe('Socios');
  });
  it('permite un club vacío sin reactivar módulos por defecto', () => {
    expect(seccionHabilitada({ ...futbol, modulos: [] }, 'socios')).toBe(false);
    expect(seccionHabilitada({ ...futbol, modulos: [] }, 'actividades')).toBe(false);
  });
  it('usa nombres contextuales sin tipos rígidos de club', () => {
    expect(etiquetaParticipantes(futbol)).toBe('Jugadores');
    expect(etiquetaParticipantes({ ...futbol, nombreParticipantes: 'ALUMNOS' })).toBe('Alumnos');
    expect(etiquetaParticipantes({ ...futbol, nombreParticipantes: 'PARTICIPANTES' })).toBe('Participantes');
  });
});

describe('Pantallas de grupos', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({ imports: [App, ActividadesPage],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()] }).compileComponents();
  });
  function preparar(club: ClubVista = futbol) {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    TestBed.inject(AuthSessionStore).setUser({ id: 1, dni: '12345678', nombre: 'Admin', apellido: 'Prueba',
      rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [] });
    const store = TestBed.inject(ClubContextStore);
    store.clubes.set([club]); store.clubActivoId.set(1);
    const fixture = TestBed.createComponent(ActividadesPage);
    fixture.detectChanges();
    // Superusuario: la pantalla pide la lista de usuarios para elegir responsables.
    TestBed.inject(HttpTestingController).match('/api/usuarios').forEach((req) => req.flush([]));
    // Acceso al estado del componente para verificar el formulario real.
    const page = fixture.componentInstance as any;
    return { fixture, page, store, html: fixture.nativeElement as HTMLElement };
  }
  it('categoría no muestra profesor, días, icono ni cupo obligatorios', () => {
    const { page, html } = preparar();
    expect(page.nuevaActividad.tipo).toBe('CATEGORIA_DEPORTIVA');
    expect(page.nuevaActividad.asistenciaHabilitada).toBe(false);
    for (const name of ['actividadProfesor', 'actividadDia', 'actividadHora', 'actividadIcono', 'actividadCupo', 'actividadAsistencia']) {
      expect(html.querySelector(`[name="${name}"]`)).toBeNull();
    }
    expect(html.querySelector('[name="actividadDisciplina"]')).not.toBeNull();
    expect(html.querySelector('[name="actividadAnio"]')).not.toBeNull();
  });
  it('menú muestra Jugadores y Categorías y oculta asistencia y cuotas', () => {
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(App);
    const app = fixture.componentInstance as any;
    app.clubes.set([futbol]); app.clubActivoId.set(1);
    TestBed.inject(AuthSessionStore).setUser({ id: 1, dni: '12345678', nombre: 'Admin', apellido: 'Prueba',
      rol: 'SUPERUSUARIO', estado: 'ACTIVO', debeCambiarPassword: false, clubes: [] });
    const items = app.navItems();
    expect(items.find((item: any) => item.id === 'socios').label).toBe('Jugadores');
    expect(items.find((item: any) => item.id === 'actividades').label).toBe('Categorías');
    expect(items.some((item: any) => ['asistencias', 'cuotas'].includes(item.id))).toBe(false);
    const spy = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    app.goTo('cuotas');
    expect(spy).toHaveBeenCalledWith('/configuracion');
  });
  it('envía categoría sin profesor ni cupo a la API genérica y muestra el error en la pantalla', () => {
    const { page, fixture, html } = preparar();
    page.nuevaActividad.nombre = 'Categoría 2014';
    page.crearActividad();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/clubes/1/grupos');
    expect(req.request.body.tipo).toBe('CATEGORIA_DEPORTIVA');
    expect(req.request.body.profesorUsuarioId).toBeNull();
    expect(req.request.body.cupo).toBeNull();
    expect(req.request.body.dias).toBe('');
    expect(req.request.body.asistenciaHabilitada).toBe(false);
    req.flush({ message: 'prueba' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();
    expect(html.querySelector('.panel-error')?.textContent).toContain('prueba');
  });
  it('al crear o editar un grupo elige ese grupo para asistencia y pide recargar el club', () => {
    const { page, store } = preparar({ ...futbol, modulos: ['PARTICIPANTES', 'ACTIVIDADES', 'ASISTENCIAS'] });
    const recargas: unknown[] = [];
    store.recargas$.subscribe((recarga) => recargas.push(recarga));
    const http = TestBed.inject(HttpTestingController);
    page.nuevaActividad.nombre = 'Yoga';
    page.nuevaActividadDia = 'Jueves';
    page.nuevaActividadHora = '18:30';
    page.crearActividad();
    const alta = http.expectOne('/api/clubes/1/grupos');
    expect(alta.request.body.dias).toBe('Jueves 18:30 hs');
    alta.flush({ id: 9 });
    expect(TestBed.inject(GruposStore).actividadAsistenciaId()).toBe(9);
    expect(page.nuevaActividad.nombre).toBe('');

    page.editarActividad({ id: 9, nombre: 'Yoga', tipo: 'ACTIVIDAD', dias: 'Jueves 18:30 hs', profesor: '', estado: 'ACTIVA',
      categoria: 'Bienestar', icono: 'check', cupo: 10, inscriptos: 0 });
    expect(page.actividadFormDia).toBe('Jueves');
    expect(page.actividadFormHora).toBe('18:30');
    page.actividadForm.nombre = 'Yoga suave';
    page.guardarActividadEditada();
    const edicion = http.expectOne({ method: 'PUT', url: '/api/clubes/1/grupos/9' });
    expect(edicion.request.body.nombre).toBe('Yoga suave');
    edicion.flush({ id: 9 });
    expect(page.actividadEditando()).toBeNull();
    expect(recargas).toEqual([{ tipo: 'todo' }, { tipo: 'todo' }]);
  });
  it('un club mixto ofrece los tres tipos y formularios de taller', async () => {
    const { fixture, page, store, html } = preparar();
    store.clubes.set([{ ...futbol, modulos: ['PARTICIPANTES','CATEGORIAS','ACTIVIDADES','TALLERES','PROFESORES','ASISTENCIAS'] }]);
    fixture.detectChanges();
    await fixture.whenStable(); // ngModel se registra en el formulario de forma asíncrona.
    const tipo = html.querySelector<HTMLSelectElement>('[name="actividadTipo"]')!;
    tipo.selectedIndex = [...tipo.options].findIndex((opcion) => opcion.textContent?.includes('Taller'));
    tipo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(page.nuevaActividad.tipo).toBe('TALLER');
    expect(page.nuevaActividad.asistenciaHabilitada).toBe(true);
    expect(page.tiposGrupo()).toHaveLength(3);
    expect(page.titulo()).toBe('Grupos');
    expect(html.querySelector('[name="actividadProfesor"]')).not.toBeNull();
    expect(html.querySelector('[name="actividadDia"]')).not.toBeNull();
    expect(html.querySelector('[name="actividadAsistencia"]')).not.toBeNull();
    expect(html.querySelector('[name="actividadDisciplina"]')).toBeNull();
  });
  it('filtra grupos y nunca habilita asistencia por error en categorías', () => {
    const { page, store } = preparar();
    const categoria = { id: 1, tipo: 'CATEGORIA_DEPORTIVA', asistenciaHabilitada: false } as any;
    store.actividades.set([categoria, { id: 2, tipo: 'ACTIVIDAD', asistenciaHabilitada: true } as any]);
    expect(page.gruposVisibles()).toEqual([categoria]);
    expect(page.asistenciaDisponible(categoria)).toBe(false);
  });
});

describe('API de grupos', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());
  it('lista todos los tipos por club', () => {
    TestBed.inject(ActividadService).listarGrupos(7).subscribe();
    TestBed.inject(HttpTestingController).expectOne('/api/clubes/7/grupos').flush([]);
  });
  it('reemplaza inscripciones de todos los tipos en una sola operación', () => {
    TestBed.inject(InscripcionService).actualizarGrupos(7, 4, [1, 2, 3]).subscribe();
    const req = TestBed.inject(HttpTestingController).expectOne('/api/clubes/7/socios/4/grupos');
    expect(req.request.body.grupoIds).toEqual([1, 2, 3]); req.flush([]);
  });
});
