package com.redclubes.backend.usuarios;

import org.junit.jupiter.api.Test;
import java.util.Optional;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class CorreoRecuperacionInitializerTests {
    UsuarioRepository usuarios=mock(UsuarioRepository.class);
    Usuario admin() {
        var u=new Usuario("12345678","Admin","Prueba",RolUsuario.SUPERUSUARIO,EstadoUsuario.ACTIVO,"hash-original",false);
        u.setId(1L); u.setUsername("admin");
        when(usuarios.findByDni("12345678")).thenReturn(Optional.of(u));
        return u;
    }
    @Test void asociaSoloCorreoConservandoPassword() {
        var u=admin();
        new CorreoRecuperacionInitializer(usuarios,"12345678","Admin@Example.test").run();
        assertEquals("admin@example.test",u.getEmail()); assertEquals("hash-original",u.getPasswordHash());
        verify(usuarios).save(u);
    }
    @Test void noSobrescribeCorreoPrevioNiAceptaOtrosRoles() {
        var u=admin(); u.setEmail("otro@example.test");
        assertThrows(IllegalStateException.class,()->new CorreoRecuperacionInitializer(usuarios,"12345678","admin@example.test").run());
        u.setEmail(null); u.setRol(RolUsuario.PROFESOR);
        assertThrows(IllegalStateException.class,()->new CorreoRecuperacionInitializer(usuarios,"12345678","admin@example.test").run());
        verify(usuarios,never()).save(any());
    }
    @Test void desactivadoNoConsultaDatosYRechazaConfiguracionParcial() {
        new CorreoRecuperacionInitializer(usuarios,"","").run(); verifyNoInteractions(usuarios);
        assertThrows(IllegalStateException.class,()->new CorreoRecuperacionInitializer(usuarios,"12345678","").run());
    }
}
