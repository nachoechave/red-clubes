import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { RecuperacionComponent } from './recuperacion.component';

describe('Recuperación por correo',()=>{
  beforeEach(async()=>{
    window.history.replaceState(null,'','/login');
    await TestBed.configureTestingModule({imports:[RecuperacionComponent],providers:[provideHttpClient(),provideHttpClientTesting()]}).compileComponents();
  });
  afterEach(()=>{TestBed.inject(HttpTestingController).verify(); window.history.replaceState(null,'','/');});
  it('solicita un enlace sin guardar una sesión ni revelar el destinatario',async()=>{
    const fixture=TestBed.createComponent(RecuperacionComponent); await fixture.whenStable();
    const page=fixture.componentInstance as any;
    page.solicitudForm.setValue({identificador:'admin'}); page.solicitar();
    const req=TestBed.inject(HttpTestingController).expectOne('/api/auth/recuperacion');
    expect(req.request.body).toEqual({identificador:'admin'});
    req.flush({mensaje:'Si la cuenta tiene un correo asociado, recibirás un enlace.'});
    expect(page.mensaje()).toContain('Si la cuenta'); expect(page.cargando()).toBe(false);
  });
  it('exige contraseñas iguales y envía el token recibido',async()=>{
    const token='a'.repeat(43);
    const fixture=TestBed.createComponent(RecuperacionComponent); fixture.componentRef.setInput('token',token); await fixture.whenStable();
    const page=fixture.componentInstance as any;
    page.passwordForm.setValue({password:'segura-nueva-123',confirmacion:'distinta'}); page.restablecer();
    expect(page.error()).toContain('no coinciden');
    page.passwordForm.setValue({password:'segura-nueva-123',confirmacion:'segura-nueva-123'}); page.restablecer();
    const req=TestBed.inject(HttpTestingController).expectOne('/api/auth/recuperacion/restablecer');
    expect(req.request.body).toEqual({token,password:'segura-nueva-123'}); req.flush({});
    expect(page.completado()).toBe(true);
    expect(page.passwordForm.getRawValue()).toEqual({password:'',confirmacion:''});
  });
  it('permite volver a solicitar si el enlace ya venció',async()=>{
    const fixture=TestBed.createComponent(RecuperacionComponent); fixture.componentRef.setInput('token','a'.repeat(43)); await fixture.whenStable();
    const page=fixture.componentInstance as any;
    page.passwordForm.setValue({password:'segura-nueva-123',confirmacion:'segura-nueva-123'}); page.restablecer();
    TestBed.inject(HttpTestingController).expectOne('/api/auth/recuperacion/restablecer').flush({}, {status:400,statusText:'Bad Request'});
    expect(page.error()).toContain('venció'); expect(page.cargando()).toBe(false);
  });
});
