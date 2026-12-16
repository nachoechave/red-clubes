import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { App } from './app';
import { routes } from './app.routes';
import { AuthSessionStore } from './core/auth/auth-session.store';

describe('Ingreso por usuario o correo', () => {
  beforeEach(async () => {
    sessionStorage.clear();
    await TestBed.configureTestingModule({ imports: [App], providers: [provideRouter(routes),provideHttpClient(),provideHttpClientTesting()] }).compileComponents();
  });

  afterEach(() => TestBed.inject(HttpTestingController).verify());

  it('acepta admin y correos y los envía como identificador sin pedir DNI', async () => {
    const fixture=TestBed.createComponent(App);
    await fixture.whenStable();
    const page=fixture.componentInstance as any;
    const html=fixture.nativeElement as HTMLElement;
    expect(html.querySelector('[formControlName=identificador]')).not.toBeNull();
    expect(html.textContent).toContain('Usuario o correo electrónico');
    expect(html.querySelector('[inputmode=numeric]')).toBeNull();
    page.loginForm.setValue({ identificador: 'admin', password: '123456' });
    expect(page.loginForm.valid).toBe(true); // Admite contraseñas históricas; el servidor siempre las verifica.
    for(const identificador of ['admin','admin@example.test']) {
      page.loginForm.setValue({ identificador, password: 'contraseña-segura' });
      expect(page.loginForm.valid).toBe(true);
      page.login();
      const req=TestBed.inject(HttpTestingController).expectOne('/api/auth/login');
      expect(req.request.body).toEqual({ identificador, password: 'contraseña-segura' });
      req.flush({error:'INVALID_CREDENTIALS'}, {status:401,statusText:'Unauthorized'});
      expect(page.loginError()).toContain('Usuario, correo o contraseña incorrectos');
    }
    expect(TestBed.inject(AuthSessionStore).usuario()).toBeNull();
  });
});
