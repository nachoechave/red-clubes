import { describe, expect, it } from 'vitest';
import { agregarBarras, isoATexto, textoAIso } from './fecha';

describe('fechas DD/MM/AAAA', () => {
  it('muestra ISO como día/mes/año', () => {
    expect(isoATexto('2026-12-23')).toBe('23/12/2026');
    expect(isoATexto('')).toBe('');
    expect(isoATexto(null)).toBe('');
  });

  it('lee lo que se tipea con barra, guion o punto', () => {
    expect(textoAIso('23/12/2026')).toBe('2026-12-23');
    expect(textoAIso('3-1-2026')).toBe('2026-01-03');
    expect(textoAIso('05.06.84')).toBe('1984-06-05');
    expect(textoAIso('05/06/24')).toBe('2024-06-05');
  });

  it('rechaza fechas que no existen o el orden mes/día', () => {
    expect(textoAIso('31/02/2026')).toBeNull();
    expect(textoAIso('12/23/2026')).toBeNull();
    expect(textoAIso('2026-12-23')).toBeNull();
    expect(textoAIso('hola')).toBeNull();
  });

  it('agrega las barras mientras se tipean números', () => {
    expect(agregarBarras('23')).toBe('23');
    expect(agregarBarras('2312')).toBe('23/12');
    expect(agregarBarras('23122026')).toBe('23/12/2026');
    expect(agregarBarras('231220269')).toBe('23/12/2026');
  });
});
