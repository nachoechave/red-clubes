import { Component, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { finalize } from 'rxjs';
import { API_BASE_URL } from '../config/api.config';

@Component({
  selector: 'app-recuperacion',
  styles: [':host { display: grid; gap: 1rem; }'],
  imports: [ReactiveFormsModule],
  template: `
    <h1>{{ completado() ? 'Contraseña actualizada' : token() ? 'Elegí una nueva contraseña' : 'Recuperar contraseña' }}</h1>
    @if (completado()) {
      <p role="status">Contraseña actualizada. Ingresá con tu nueva contraseña.</p>
    } @else if (token()) {
      <form class="login-form" [formGroup]="passwordForm" (ngSubmit)="restablecer()">
        <label><span>Nueva contraseña</span><input type="password" autocomplete="new-password" formControlName="password" minlength="8" maxlength="80" required /></label>
        <label><span>Repetí la contraseña</span><input type="password" autocomplete="new-password" formControlName="confirmacion" minlength="8" maxlength="80" required /></label>
        <p>Usá entre 8 y 80 caracteres.</p>
        <button class="primary-action" type="submit" [disabled]="cargando()">Guardar contraseña</button>
      </form>
    } @else {
      <p>Ingresá tu usuario o correo. Te enviaremos un enlace al correo asociado a tu cuenta.</p>
      <form class="login-form" [formGroup]="solicitudForm" (ngSubmit)="solicitar()">
        <label><span>Usuario o correo electrónico</span><input type="text" autocomplete="username" formControlName="identificador" maxlength="254" required /></label>
        <button class="primary-action" type="submit" [disabled]="cargando()">Enviar enlace</button>
      </form>
    }
    @if (mensaje() && !token()) { <p role="status">{{ mensaje() }}</p> }
    @if (error()) { <p class="form-error" role="alert">{{ error() }}</p> }
    <button type="button" class="secondary-action" (click)="cerrar.emit()">Volver al ingreso</button>
  `,
})
export class RecuperacionComponent {
  private readonly http=inject(HttpClient);
  private readonly fb=inject(FormBuilder);
  readonly cerrar=output<void>();
  readonly token=input('');
  protected cargando=signal(false);
  protected completado=signal(false);
  protected mensaje=signal('');
  protected error=signal('');
  protected solicitudForm=this.fb.nonNullable.group({identificador:['',[Validators.required,Validators.maxLength(254)]]});
  protected passwordForm=this.fb.nonNullable.group({
    password:['',[Validators.required,Validators.minLength(8),Validators.maxLength(80)]],
    confirmacion:['',[Validators.required]],
  });
  protected solicitar(): void {
    if(this.cargando()) return;
    this.error.set(''); this.mensaje.set('');
    if(this.solicitudForm.invalid) { this.error.set('Ingresá tu usuario o correo.'); return; }
    this.cargando.set(true);
    this.http.post<{mensaje:string}>(`${API_BASE_URL}/auth/recuperacion`,this.solicitudForm.getRawValue())
      .pipe(finalize(()=>this.cargando.set(false))).subscribe({
        next: response=>this.mensaje.set(response.mensaje),
        error: ()=>this.error.set('No se pudo enviar la solicitud. Volvé a intentar en unos momentos.'),
      });
  }
  protected restablecer(): void {
    if(this.cargando()) return;
    this.error.set('');
    const {password,confirmacion}=this.passwordForm.getRawValue();
    if(this.passwordForm.invalid) { this.error.set('La contraseña debe tener entre 8 y 80 caracteres.'); return; }
    if(password!==confirmacion) { this.error.set('Las contraseñas no coinciden.'); return; }
    this.cargando.set(true);
    this.http.post(`${API_BASE_URL}/auth/recuperacion/restablecer`,{token:this.token(),password})
      .pipe(finalize(()=>this.cargando.set(false))).subscribe({
        next: ()=>{ this.passwordForm.reset(); this.completado.set(true); },
        error: err=>this.error.set(err.status===400 ? 'El enlace es inválido o venció. Solicitá uno nuevo desde Olvidé mi contraseña.' : 'No se pudo actualizar la contraseña. Volvé a intentar.'),
      });
  }
}
