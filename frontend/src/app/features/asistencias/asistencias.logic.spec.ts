import { fechaDeClase, textoGuardar } from './asistencias.logic';

describe('Asistencias: textos', () => {
  it('escribe la fecha de la clase con el día', () => {
    expect(fechaDeClase('2026-12-15')).toBe('Martes 15/12');
    expect(fechaDeClase('2027-01-04')).toBe('Lunes 04/01');
    expect(fechaDeClase('cualquier cosa')).toBe('cualquier cosa');
  });

  it('el botón dice cuántos faltan marcar', () => {
    expect(textoGuardar(0)).toBe('Guardar asistencia');
    expect(textoGuardar(1)).toBe('Guardar (falta 1 sin marcar)');
    expect(textoGuardar(3)).toBe('Guardar (faltan 3 sin marcar)');
  });
});
