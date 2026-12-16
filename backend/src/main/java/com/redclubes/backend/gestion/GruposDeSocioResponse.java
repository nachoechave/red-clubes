package com.redclubes.backend.gestion;

import java.util.List;

/** Grupos activos de un participante; el listado agrupado evita un pedido por socio. */
public record GruposDeSocioResponse(Long socioId, List<ActividadResponse> grupos) {
}
