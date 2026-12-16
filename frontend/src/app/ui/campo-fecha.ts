import { Component, ElementRef, Input, forwardRef, signal, viewChild } from '@angular/core';
import { ControlValueAccessor, NG_VALUE_ACCESSOR } from '@angular/forms';
import { agregarBarras, isoATexto, textoAIso } from './fecha';

/**
 * Campo de fecha que siempre se ve y se tipea DD/MM/AAAA, sin importar el idioma del navegador.
 * El valor del modelo es ISO (AAAA-MM-DD) o '' si está vacío. El botón abre el calendario del sistema.
 */
@Component({
  selector: 'rc-fecha',
  standalone: true,
  providers: [{ provide: NG_VALUE_ACCESSOR, useExisting: forwardRef(() => CampoFecha), multi: true }],
  template: `
    <input #texto class="rc-fecha-texto" type="text" inputmode="numeric" autocomplete="off" maxlength="10"
      placeholder="DD/MM/AAAA" [value]="visible()" [disabled]="deshabilitado()"
      [attr.aria-invalid]="invalida() ? 'true' : null" [attr.title]="invalida() ? 'Fecha inválida: usá DD/MM/AAAA' : null"
      (input)="tipeo(texto)" (blur)="salir()" />
    <button type="button" class="rc-fecha-boton" aria-label="Elegir en el calendario" [disabled]="deshabilitado()"
      (click)="abrirCalendario()">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2"
        stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/></svg>
    </button>
    <input #nativo class="rc-fecha-nativo" type="date" tabindex="-1" aria-hidden="true"
      [value]="valor" [attr.min]="min" [attr.max]="max" (change)="elegido(nativo.value)" />
  `,
  styles: `
    :host { position: relative; display: block; min-width: 0; }
    .rc-fecha-texto { width: 100%; padding-right: 40px; font-variant-numeric: tabular-nums; }
    .rc-fecha-texto[aria-invalid='true'] { border-color: var(--color-danger, #c0392b); }
    .rc-fecha-boton {
      position: absolute; right: 4px; bottom: 4px; display: grid; place-items: center;
      width: 34px; height: 34px; padding: 0; border: 0; border-radius: 8px;
      background: transparent; color: inherit; opacity: 0.75;
    }
    .rc-fecha-boton:hover { opacity: 1; }
    .rc-fecha-nativo {
      position: absolute; right: 0; bottom: 0; width: 1px; height: 1px; min-height: 0;
      margin: 0; padding: 0; border: 0; opacity: 0; pointer-events: none;
    }
  `,
})
export class CampoFecha implements ControlValueAccessor {
  @Input() min: string | null = null;
  @Input() max: string | null = null;

  protected valor = '';
  protected readonly visible = signal('');
  protected readonly invalida = signal(false);
  protected readonly deshabilitado = signal(false);
  private readonly nativo = viewChild.required<ElementRef<HTMLInputElement>>('nativo');
  private alCambiar: (valor: string) => void = () => {};
  private alTocar: () => void = () => {};

  writeValue(valor: string | null): void {
    this.valor = valor ?? '';
    this.visible.set(isoATexto(this.valor));
    this.invalida.set(false);
  }

  registerOnChange(fn: (valor: string) => void): void { this.alCambiar = fn; }
  registerOnTouched(fn: () => void): void { this.alTocar = fn; }
  setDisabledState(deshabilitado: boolean): void { this.deshabilitado.set(deshabilitado); }

  protected tipeo(campo: HTMLInputElement): void {
    const anterior = this.visible();
    // Solo se agregan barras al avanzar, para que borrar no pelee con el usuario.
    const texto = campo.value.length > anterior.length
      ? agregarBarras(campo.value.replace(/\//g, '')) : campo.value;
    if (texto !== campo.value) campo.value = texto;
    this.visible.set(texto);
    const iso = textoAIso(texto);
    if (iso) this.fijar(iso);
    else if (texto.trim() === '') this.fijar('');
  }

  protected salir(): void {
    const texto = this.visible().trim();
    const iso = textoAIso(texto);
    if (iso) this.visible.set(isoATexto(iso));
    this.invalida.set(texto !== '' && iso === null);
    this.alTocar();
  }

  protected elegido(iso: string): void {
    this.visible.set(isoATexto(iso));
    this.invalida.set(false);
    this.fijar(iso);
  }

  protected abrirCalendario(): void {
    const nativo = this.nativo().nativeElement;
    try {
      nativo.showPicker();
    } catch {
      nativo.focus();
      nativo.click();
    }
  }

  private fijar(iso: string): void {
    if (iso === this.valor) return;
    this.valor = iso;
    this.alCambiar(iso);
  }
}
