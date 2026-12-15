import { RolClub, RolUsuario } from './auth.models';

/** Nombre del rol global para mostrar en pantalla. */
export function rolVisible(rol: RolUsuario): string {
  return {
    SUPERUSUARIO: 'Superusuario',
    ADMINISTRADOR: 'Administrador',
    OPERADOR: 'Operador',
    PROFESOR: 'Profesor',
    CONSULTOR_GLOBAL: 'Consultor institucional',
  }[rol];
}

/** Rol que corresponde en cada club según el rol global del usuario. */
export function rolClubEsperado(rol: RolUsuario): RolClub {
  return rol === 'ADMINISTRADOR' ? 'ADMINISTRADOR' : rol === 'OPERADOR' ? 'OPERADOR' : 'PROFESOR';
}
