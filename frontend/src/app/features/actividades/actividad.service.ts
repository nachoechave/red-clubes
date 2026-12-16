import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../../core/config/api.config';
import { ActividadVista } from '../../core/models/gestion.models';

/** Grupos activos de un socio, tal como los devuelve /grupos-por-socio. */
export interface GruposDeSocio {
  socioId: number;
  grupos: ActividadVista[];
}

@Injectable({ providedIn: 'root' })
export class ActividadService {
  private readonly http = inject(HttpClient);
  listarGrupos(clubId: number) { return this.http.get<ActividadVista[]>(`${API_BASE_URL}/clubes/${clubId}/grupos`); }
  /** Un solo pedido con los grupos de todos los socios del club que tienen alguno. */
  gruposPorSocio(clubId: number) { return this.http.get<GruposDeSocio[]>(`${API_BASE_URL}/clubes/${clubId}/grupos-por-socio`); }
  gruposDeSocio(clubId: number, socioId: number) { return this.http.get<ActividadVista[]>(`${API_BASE_URL}/clubes/${clubId}/socios/${socioId}/grupos`); }
  crearGrupo(clubId: number, payload: object) { return this.http.post<ActividadVista>(`${API_BASE_URL}/clubes/${clubId}/grupos`, payload); }
  actualizarGrupo(clubId: number, id: number, payload: object) { return this.http.put<ActividadVista>(`${API_BASE_URL}/clubes/${clubId}/grupos/${id}`, payload); }
  listar(clubId: number) { return this.http.get<ActividadVista[]>(`${API_BASE_URL}/clubes/${clubId}/actividades`); }
  listarDeSocio(clubId: number, socioId: number) { return this.http.get<ActividadVista[]>(`${API_BASE_URL}/clubes/${clubId}/socios/${socioId}/actividades`); }
  crear(clubId: number, payload: object) { return this.http.post<ActividadVista>(`${API_BASE_URL}/clubes/${clubId}/actividades`, payload); }
  actualizar(clubId: number, id: number, payload: object) { return this.http.put<ActividadVista>(`${API_BASE_URL}/clubes/${clubId}/actividades/${id}`, payload); }
}
