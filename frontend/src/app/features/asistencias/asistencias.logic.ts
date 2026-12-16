/** Textos de la pantalla de asistencia. Funciones puras. */

/** "2026-12-15" → "Martes 15/12". */
export function fechaDeClase(fechaIso: string): string {
  const [anio, mes, dia] = fechaIso.split('-').map(Number);
  if (!anio || !mes || !dia) {
    return fechaIso;
  }
  const nombre = new Intl.DateTimeFormat('es-AR', { weekday: 'long' }).format(new Date(anio, mes - 1, dia));
  return `${nombre.charAt(0).toUpperCase()}${nombre.slice(1)} ${String(dia).padStart(2, '0')}/${String(mes).padStart(2, '0')}`;
}

export function textoGuardar(sinMarcar: number): string {
  if (sinMarcar === 0) {
    return 'Guardar asistencia';
  }
  return sinMarcar === 1 ? 'Guardar (falta 1 sin marcar)' : `Guardar (faltan ${sinMarcar} sin marcar)`;
}
