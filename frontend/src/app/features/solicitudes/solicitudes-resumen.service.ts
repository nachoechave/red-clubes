import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { API_BASE_URL } from '../../core/config/api.config';

@Injectable({ providedIn: 'root' })
export class SolicitudesResumenService {
  private readonly http = inject(HttpClient);

  /** Solo pide la primera página: el total de solicitudes pendientes viene en la respuesta. */
  pendientes(clubId: number) {
    return this.http.get<{ total: number }>(`${API_BASE_URL}/clubes/${clubId}/solicitudes`, {
      params: { estado: 'PENDIENTE', pagina: 0 },
    });
  }
}
