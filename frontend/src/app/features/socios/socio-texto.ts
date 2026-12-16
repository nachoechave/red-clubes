import { SocioVista } from '../../core/models/gestion.models';

/** Textos y cálculos de presentación de un participante. Funciones puras, sin estado. */

export function fechaNacimientoSocio(socio: SocioVista): Date | null {
  if (!socio.fechaNacimiento) {
    return null;
  }
  const fecha = new Date(`${socio.fechaNacimiento}T12:00:00`);
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

export function nombreMes(fecha: Date): string {
  return new Intl.DateTimeFormat('es-AR', { month: 'long' }).format(fecha);
}

export function socioEdad(socio: SocioVista, hoy = new Date()): number | null {
  if (socio.tipoPersona === 'EMPRESA') return null;
  const nacimiento = fechaNacimientoSocio(socio);
  if (!nacimiento) {
    return null;
  }
  let edad = hoy.getFullYear() - nacimiento.getFullYear();
  const yaCumplio = hoy.getMonth() > nacimiento.getMonth()
    || (hoy.getMonth() === nacimiento.getMonth() && hoy.getDate() >= nacimiento.getDate());
  if (!yaCumplio) {
    edad--;
  }
  return edad;
}

export function socioEdadTexto(socio: SocioVista): string {
  const edad = socioEdad(socio);
  return edad === null ? '-' : String(edad);
}

export function socioNacimientoTexto(socio: SocioVista): string {
  const nacimiento = fechaNacimientoSocio(socio);
  if (!nacimiento) {
    return 'Sin fecha cargada';
  }
  const edad = socioEdad(socio);
  return `${nacimiento.getDate()} de ${nombreMes(nacimiento)} de ${nacimiento.getFullYear()}${edad === null ? '' : ` (${edad} años)`}`;
}

export function socioNumero(socio: SocioVista): string {
  return String(socio.numeroSocio ?? socio.id);
}

export function socioAltaTexto(socio: SocioVista): string {
  if (!socio.fechaAlta) {
    return 'Sin fecha de alta';
  }
  const fecha = new Date(`${socio.fechaAlta}T12:00:00`);
  return Number.isNaN(fecha.getTime()) ? 'Sin fecha de alta' : `${nombreMes(fecha)} de ${fecha.getFullYear()}`;
}

export function socioNombre(socio: SocioVista): string {
  return socio.tipoPersona === 'EMPRESA' ? (socio.razonSocial ?? socio.nombre)
    : `${socio.nombre} ${socio.apellido}`.trim();
}

export function errorIdentidad(form: SocioVista): string {
  const tipo = form.tipoPersona ?? 'PERSONA';
  if (tipo !== 'PERSONA' && tipo !== 'EMPRESA') return 'Elegí persona o empresa.';
  if (tipo === 'EMPRESA') {
    const razon = (form.razonSocial ?? '').trim();
    return razon.length < 2 || razon.length > 200 ? 'Completá la razón social (2 a 200 caracteres).' : '';
  }
  const nombre = form.nombre.trim(), apellido = form.apellido.trim();
  if (!nombre && !apellido) return 'Completá al menos nombre o apellido.';
  return [nombre, apellido].some(v => v && (v.length < 2 || v.length > 50))
    ? 'Nombre y apellido deben tener entre 2 y 50 caracteres cuando se informan.' : '';
}

export function socioIniciales(socio: SocioVista): string {
  if (socio.tipoPersona === 'EMPRESA') return socioNombre(socio).split(/\s+/).slice(0, 2).map(p => p.charAt(0)).join('').toUpperCase();
  return `${socio.nombre.charAt(0)}${socio.apellido.charAt(0)}`.toUpperCase();
}

export type RangoEdad = 'TODOS' | 'MENORES' | '18_59' | '60_69' | '70_79' | '80_MAS';

export function coincideRangoEdad(edad: number | null, rango: string): boolean {
  if (edad === null) return false;
  switch (rango) {
    case 'MENORES': return edad < 18;
    case '18_59': return edad >= 18 && edad < 60;
    case '60_69': return edad >= 60 && edad <= 69;
    case '70_79': return edad >= 70 && edad <= 79;
    case '80_MAS': return edad >= 80;
    default: return true;
  }
}

/** Acepta AAAA-MM-DD o DD/MM/AAAA; cualquier otra cosa se guarda como "sin fecha". */
export function normalizarFechaFormulario(fecha: string | null | undefined): string | null {
  if (!fecha) {
    return null;
  }
  const valor = fecha.trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(valor)) {
    return valor;
  }
  const partes = valor.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  return partes ? `${partes[3]}-${partes[2].padStart(2, '0')}-${partes[1].padStart(2, '0')}` : null;
}

export function crearSocioVacio(clubId: number | null): SocioVista {
  return {
    id: 0, clubId: clubId ?? 0, tipoPersona: 'PERSONA', razonSocial: '', nombre: '', apellido: '', dni: '', email: '',
    fechaNacimiento: null, fechaAlta: null, numeroSocio: null, telefono: '', direccion: '',
    emergenciaNombre: '', emergenciaTelefono: '', emergenciaRelacion: '', estado: 'ACTIVO',
  };
}

/** Datos que se envían al backend al crear o editar un participante. */
export function payloadSocio(form: SocioVista): Partial<SocioVista> {
  return {
    tipoPersona: form.tipoPersona ?? 'PERSONA',
    razonSocial: form.tipoPersona === 'EMPRESA' ? (form.razonSocial ?? '').trim() : null,
    nombre: form.tipoPersona === 'EMPRESA' ? '' : form.nombre.trim(),
    apellido: form.tipoPersona === 'EMPRESA' ? '' : form.apellido.trim(),
    dni: (form.dni ?? '').trim() || null,
    email: (form.email ?? '').trim(),
    fechaNacimiento: form.tipoPersona === 'EMPRESA' ? null : normalizarFechaFormulario(form.fechaNacimiento),
    telefono: (form.telefono ?? '').trim(),
    direccion: (form.direccion ?? '').trim(),
    emergenciaNombre: (form.emergenciaNombre ?? '').trim(),
    emergenciaTelefono: (form.emergenciaTelefono ?? '').trim(),
    emergenciaRelacion: (form.emergenciaRelacion ?? '').trim(),
    estado: form.estado,
  };
}
