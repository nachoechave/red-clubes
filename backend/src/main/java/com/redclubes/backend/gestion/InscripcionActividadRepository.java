package com.redclubes.backend.gestion;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface InscripcionActividadRepository extends JpaRepository<InscripcionActividad, Long> {
    /** Todas las inscripciones de un club en una sola consulta, con socio y grupo ya cargados. */
    @Query("select i from InscripcionActividad i join fetch i.socio join fetch i.actividad a join fetch a.club "
            + "where i.club.id = :clubId and i.estado = :estado")
    List<InscripcionActividad> findConSocioYGrupoByClubIdAndEstado(@Param("clubId") Long clubId,
            @Param("estado") EstadoInscripcion estado);

    List<InscripcionActividad> findByClubIdAndSocioIdAndEstado(Long clubId, Long socioId, EstadoInscripcion estado);

    List<InscripcionActividad> findByClubIdAndActividadIdAndEstado(Long clubId, Long actividadId, EstadoInscripcion estado);

    Optional<InscripcionActividad> findByClubIdAndSocioIdAndActividadId(Long clubId, Long socioId, Long actividadId);

    long countByClubIdAndActividadIdAndEstado(Long clubId, Long actividadId, EstadoInscripcion estado);
}
