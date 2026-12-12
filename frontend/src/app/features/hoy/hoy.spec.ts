import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HoyComponent } from './hoy';
import { GrupoHoy, PendienteHoy } from './hoy.logic';

const pendiente = (id: string, numero: number): PendienteHoy => ({
  id, numero, titulo: `Pendiente ${id}`, detalle: 'Detalle', accion: `Abrir ${id}`, seccion: id,
});
const grupo = (id: number, estado: GrupoHoy['estado']): GrupoHoy => ({
  id, hora: `${10 + id}:00`, nombre: `Grupo ${id}`, detalle: 'Con alguien · 10 inscriptos', estado,
  accion: estado === 'ahora' ? 'Tomar asistencia' : 'Ver grupo', tipoAccion: estado === 'ahora' ? 'asistencia' : 'ver',
});

describe('HoyComponent', () => {
  let fixture: ComponentFixture<HoyComponent>;
  const raiz = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HoyComponent] }).compileComponents();
    fixture = TestBed.createComponent(HoyComponent);
    fixture.componentRef.setInput('clubNombre', 'Club Atlético Ensenada');
  });

  async function actualizar(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
  }

  it('muestra las iniciales cuando el club no tiene logo', async () => {
    await actualizar();
    expect(raiz().querySelector('.hoy-escudo')?.textContent?.trim()).toBe('CAE');
    expect(raiz().querySelector('h2')?.textContent).toContain('Club Atlético Ensenada');
  });

  it('muestra el logo del club cuando existe', async () => {
    fixture.componentRef.setInput('logoUrl', '/logos/club.png');
    await actualizar();
    const imagen = raiz().querySelector('.hoy-escudo img') as HTMLImageElement;
    expect(imagen.getAttribute('src')).toBe('/logos/club.png');
    expect(imagen.alt).toContain('Club Atlético Ensenada');
  });

  it('muestra el estado vacío cuando no hay pendientes', async () => {
    await actualizar();
    expect(raiz().textContent).toContain('Hoy no tenés nada pendiente');
  });

  it('muestra el estado de carga con aria-busy', async () => {
    fixture.componentRef.setInput('cargando', true);
    await actualizar();
    expect(raiz().querySelector('[role="status"][aria-busy="true"]')).not.toBeNull();
    expect(raiz().querySelector('#hoy-programa-titulo')).toBeNull();
  });

  it('muestra el error y permite reintentar', async () => {
    fixture.componentRef.setInput('error', 'No se pudo cargar el dashboard.');
    await actualizar();
    const alerta = raiz().querySelector('[role="alert"]');
    expect(alerta?.textContent).toContain('No pudimos cargar los pendientes');
    let reintentos = 0;
    fixture.componentInstance.reintentar.subscribe(() => reintentos++);
    (alerta?.querySelector('button') as HTMLButtonElement).click();
    expect(reintentos).toBe(1);
  });

  it('lista los pendientes y navega a su sección con el botón', async () => {
    fixture.componentRef.setInput('pendientes', [pendiente('solicitudes', 3), pendiente('cuotas', 12)]);
    await actualizar();
    const botones = Array.from(raiz().querySelectorAll('[aria-labelledby="hoy-pendientes-titulo"] .hoy-tarjeta .hoy-boton')) as HTMLButtonElement[];
    expect(botones.map((boton) => boton.textContent?.trim())).toEqual(['Abrir solicitudes', 'Abrir cuotas']);
    expect(botones[0].classList.contains('hoy-boton-lleno')).toBe(true);
    expect(botones[1].classList.contains('hoy-boton-lleno')).toBe(false);
    const destinos: string[] = [];
    fixture.componentInstance.navegar.subscribe((seccion) => destinos.push(seccion));
    botones[1].click();
    expect(destinos).toEqual(['cuotas']);
  });

  it('resalta el grupo que está en curso y emite el grupo elegido', async () => {
    fixture.componentRef.setInput('grupos', [grupo(1, 'pasado'), grupo(2, 'ahora'), grupo(3, 'despues')]);
    await actualizar();
    const tarjetas = Array.from(raiz().querySelectorAll('.hoy-grilla-programa .hoy-tarjeta'));
    expect(tarjetas.map((tarjeta) => tarjeta.querySelector('.hoy-etiqueta')?.textContent?.trim())).toEqual(['Terminó', 'Ahora', 'Después']);
    expect(tarjetas[1].classList.contains('hoy-ahora')).toBe(true);
    const elegidos: number[] = [];
    fixture.componentInstance.abrirGrupo.subscribe((item) => elegidos.push(item.id));
    (tarjetas[1].querySelector('button') as HTMLButtonElement).click();
    expect(elegidos).toEqual([2]);
  });

  it('muestra el programa vacío y oculta la sección si el módulo no está disponible', async () => {
    await actualizar();
    expect(raiz().textContent).toContain('Hoy no hay grupos en el programa');
    fixture.componentRef.setInput('mostrarPrograma', false);
    await actualizar();
    expect(raiz().querySelector('#hoy-programa-titulo')).toBeNull();
  });

  it('emite lo escrito al buscar y navega con los atajos', async () => {
    fixture.componentRef.setInput('atajos', [{ texto: 'Registrar un pago', seccion: 'cuotas' }]);
    await actualizar();
    const buscados: string[] = [];
    const destinos: string[] = [];
    fixture.componentInstance.buscar.subscribe((texto) => buscados.push(texto));
    fixture.componentInstance.navegar.subscribe((seccion) => destinos.push(seccion));
    const campo = raiz().querySelector('#hoy-consulta') as HTMLInputElement;
    campo.value = ' Martina Gómez ';
    campo.dispatchEvent(new Event('input'));
    (raiz().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    (raiz().querySelector('.hoy-atajos button') as HTMLButtonElement).click();
    expect(buscados).toEqual(['Martina Gómez']);
    expect(destinos).toEqual(['cuotas']);
  });

  it('no emite búsquedas vacías', async () => {
    await actualizar();
    const buscados: string[] = [];
    fixture.componentInstance.buscar.subscribe((texto) => buscados.push(texto));
    (raiz().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(buscados).toEqual([]);
  });
});
