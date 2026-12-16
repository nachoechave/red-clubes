/** Formatea un importe en pesos. El espacio no separable evita que "$" quede en una línea y el monto en otra. */
export function formatearImporte(importe: number): string {
  return `$ ${new Intl.NumberFormat('es-AR').format(importe)}`;
}
