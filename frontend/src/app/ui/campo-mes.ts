import { Component, computed, forwardRef, signal } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { MESES } from './fecha';

/** Mes y año en castellano, sin depender del idioma del navegador. El valor del modelo es "AAAA-MM". */
@Component({
  selector: 'rc-mes',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoMes), multi: true }],
  template: `
    <select class="rc-mes-mes" [value]="mes()" [disabled]="deshabilitado()" (change)="cambiar(anio(), $any($event.target).value)">
      @for (nombre of meses; track nombre; let i = $index) {
        <option [value]="dosDigitos(i + 1)" [selected]="mes() === dosDigitos(i + 1)">{{ nombre }}</option>
      }
    </select>
    <select class="rc-mes-anio" aria-label="Año" [value]="anio()" [disabled]="deshabilitado()"
      (change)="cambiar($any($event.target).value, mes())">
      @for (opcion of anios(); track opcion) {
        <option [value]="opcion" [selected]="anio() === opcion">{{ opcion }}</option>
      }
    </select>
  `,
  styles: `
    :host { display: flex; gap: 8px; min-width: 0; }
    .rc-mes-mes { flex: 1 1 auto; min-width: 0; }
    .rc-mes-anio { flex: 0 0 96px; }
  `,
})
export class CampoMes implements ControlValueAccessor {
  protected readonly meses = MESES;
  protected readonly mes = signal(dosDigitos(new Date().getMonth() + 1));
  protected readonly anio = signal(String(new Date().getFullYear()));
  protected readonly deshabilitado = signal(false);
  protected readonly anios = computed(() => {
    const actual = new Date().getFullYear();
    const lista = new Set<string>();
    for (let a = actual - 2; a <= actual + 2; a++) lista.add(String(a));
    lista.add(this.anio());
    return [...lista].sort();
  });
  protected readonly dosDigitos = dosDigitos;
  private alCambiar: (valor: string) => void = () => {};
  private alTocar: () => void = () => {};

  writeValue(valor: string | null): void {
    const m = /^(\d{4})-(\d{2})$/.exec(valor ?? '');
    if (m) {
      this.anio.set(m[1]);
      this.mes.set(m[2]);
    }
  }

  registerOnChange(fn: (valor: string) => void): void { this.alCambiar = fn; }
  registerOnTouched(fn: () => void): void { this.alTocar = fn; }
  setDisabledState(deshabilitado: boolean): void { this.deshabilitado.set(deshabilitado); }

  protected cambiar(anio: string, mes: string): void {
    this.anio.set(anio);
    this.mes.set(mes);
    this.alCambiar(`${anio}-${mes}`);
    this.alTocar();
  }
}

function dosDigitos(n: number): string {
  return String(n).padStart(2, '0');
}
