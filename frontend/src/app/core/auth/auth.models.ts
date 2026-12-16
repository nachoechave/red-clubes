export type RolUsuario = 'SUPERUSUARIO' | 'ADMINISTRADOR' | 'OPERADOR' | 'PROFESOR' | 'CONSULTOR_GLOBAL';
export type EstadoUsuario = 'ACTIVO' | 'INACTIVO';
export type RolClub = 'ADMINISTRADOR' | 'OPERADOR' | 'PROFESOR';

export interface ClubAsignado {
  clubId: number;
  clubNombre: string;
  logoUrl?: string | null;
  rol: RolClub;
  actividadIds: number[];
}

export interface UsuarioApp {
  username?: string | null;
  email?: string | null;
  id: number;
  dni: string;
  nombre: string;
  apellido: string;
  rol: RolUsuario;
  estado: EstadoUsuario;
  debeCambiarPassword: boolean;
  clubes: ClubAsignado[];
}

export interface LoginRequest {
  identificador: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  usuario: UsuarioApp;
}
