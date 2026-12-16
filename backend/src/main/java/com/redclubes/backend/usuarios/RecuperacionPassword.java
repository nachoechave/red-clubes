package com.redclubes.backend.usuarios;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
public class RecuperacionPassword {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) Long id;
    @Column(nullable=false) Long usuarioId;
    @Column(nullable=false, unique=true, length=64) String tokenHash;
    @Column(nullable=false, length=254) String email;
    @Column(nullable=false, length=512) String passwordHash;
    @Column(nullable=false) Instant vence;
}
