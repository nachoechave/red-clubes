package com.redclubes.backend.usuarios;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

/** Asociación asistida por el operador del servidor; nunca modifica un correo existente. */
@Component
public class CorreoRecuperacionInitializer implements CommandLineRunner {
    private final UsuarioRepository usuarios;
    private final String dni;
    private final String email;
    public CorreoRecuperacionInitializer(UsuarioRepository usuarios,
            @Value("${RECOVERY_ADMIN_DNI:}") String dni, @Value("${RECOVERY_ADMIN_EMAIL:}") String email) {
        this.usuarios=usuarios; this.dni=dni; this.email=email;
    }
    @Override @Transactional
    public void run(String... args) {
        if (dni.isBlank() && email.isBlank()) return;
        if (dni.isBlank() || email.isBlank()) throw new IllegalStateException("Configurá DNI y correo de recuperación juntos");
        Usuario u=usuarios.findByDni(dni).orElseThrow(() -> new IllegalStateException("Cuenta de recuperación inexistente"));
        if (u.getRol()!=RolUsuario.SUPERUSUARIO || u.getEstado()!=EstadoUsuario.ACTIVO || !"admin".equals(u.getUsername()))
            throw new IllegalStateException("La asociación requiere la cuenta admin activa y superusuario");
        String normal=IdentificadorAcceso.email(email);
        if (normal==null || normal.length()>254 || !normal.matches("[^\\s@]+@[^\\s@]+\\.[^\\s@]+"))
            throw new IllegalStateException("Correo de recuperación inválido");
        if (u.getEmail()!=null && !u.getEmail().equals(normal))
            throw new IllegalStateException("La cuenta ya tiene otro correo; modificalo desde su perfil");
        IdentificadorAcceso.exigirDisponibles(usuarios,u.getUsername(),normal,u.getId());
        u.setEmail(normal); usuarios.save(u);
    }
}
