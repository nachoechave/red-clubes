package com.redclubes.backend.socios;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

public interface SocioRepository extends JpaRepository<Socio, Long> {
    java.util.List<Socio> findByClubId(Long clubId);

    /** Por club: [clubId, socios totales, socios activos]. Evita cargar todos los socios en memoria. */
    @Query("select s.club.id, count(s), sum(case when s.estado = 'ACTIVO' then 1 else 0 end) "
            + "from Socio s where s.club is not null group by s.club.id")
    java.util.List<Object[]> contarPorClub();

    java.util.List<Socio> findByClubIdOrderByIdAsc(Long clubId);

    java.util.Optional<Socio> findByIdAndClubId(Long id, Long clubId);

    java.util.Optional<Socio> findByClubIdAndDni(Long clubId, String dni);

    boolean existsByClubIdAndDni(Long clubId, String dni);

    boolean existsByClubIdAndDniAndIdNot(Long clubId, String dni, Long id);

    @Query("select coalesce(max(s.numeroSocio), 0) from Socio s where s.club.id = :clubId")
    int maxNumeroSocioPorClub(Long clubId);

    boolean existsByDni(String dni);

    java.util.Optional<Socio> findByDni(String dni);
}
