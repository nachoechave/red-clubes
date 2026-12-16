package com.redclubes.backend.usuarios;

import org.springframework.data.jpa.repository.JpaRepository;
import java.time.Instant;
import java.util.Optional;

public interface RecuperacionPasswordRepository extends JpaRepository<RecuperacionPassword, Long> {
    Optional<RecuperacionPassword> findByTokenHash(String hash);
    long deleteByUsuarioId(Long usuarioId);
    long deleteByVenceBefore(Instant now);
}
