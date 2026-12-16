package com.redclubes.backend.usuarios;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class DesactivarSuperusuarioIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired UsuarioRepository usuarios;
    @Autowired SesionUsuarioRepository sesiones;
    @Autowired SessionTokenService tokens;
    @Autowired UsuarioService service;
    Usuario principal, secundario;
    String tokenPrincipal, tokenSecundario;

    @BeforeEach void preparar() {
        principal=crear("99000001",RolUsuario.SUPERUSUARIO);
        secundario=crear("99000002",RolUsuario.SUPERUSUARIO);
        tokenPrincipal=sesion(principal);
        tokenSecundario=sesion(secundario);
    }

    @Test void desactivaAlOtroSuperusuarioConservaAlActualYRevocaSusSesiones() throws Exception {
        mvc.perform(delete("/api/usuarios/"+secundario.getId()).header("Authorization","Bearer "+tokenPrincipal))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("INACTIVO"));
        assertEquals(EstadoUsuario.ACTIVO,usuarios.findById(principal.getId()).orElseThrow().getEstado());
        assertTrue(sesiones.findByTokenHash(tokens.hash(tokenSecundario)).isEmpty());
        mvc.perform(get("/api/auth/me").header("Authorization","Bearer "+tokenSecundario))
                .andExpect(status().isUnauthorized());
        mvc.perform(get("/api/usuarios").header("Authorization","Bearer "+tokenPrincipal))
                .andExpect(status().isOk());
    }

    @Test void noPuedeDesactivarSuPropiaCuentaAunqueSeaElUltimoSuperusuario() throws Exception {
        secundario.setEstado(EstadoUsuario.INACTIVO);
        usuarios.saveAndFlush(secundario);
        mvc.perform(delete("/api/usuarios/"+principal.getId()).header("Authorization","Bearer "+tokenPrincipal))
                .andExpect(status().isBadRequest());
        assertEquals(EstadoUsuario.ACTIVO,principal.getEstado());
        assertTrue(sesiones.findByTokenHash(tokens.hash(tokenPrincipal)).isPresent());
    }

    @Test void administradorLocalNoPuedeDesactivarSuperusuarios() throws Exception {
        var local=crear("99000003",RolUsuario.ADMINISTRADOR);
        mvc.perform(delete("/api/usuarios/"+secundario.getId()).header("Authorization","Bearer "+sesion(local)))
                .andExpect(status().isForbidden());
        assertEquals(EstadoUsuario.ACTIVO,secundario.getEstado());
    }

    @Test void peticionDeUnSuperusuarioYaDesactivadoNoPuedeDesactivarAlRestante() {
        secundario.setEstado(EstadoUsuario.INACTIVO);
        usuarios.saveAndFlush(secundario);
        var actorAnterior=new Usuario("99000002","Nombre","Prueba",RolUsuario.SUPERUSUARIO,EstadoUsuario.ACTIVO,"hash",false);
        actorAnterior.setId(secundario.getId());
        assertThrows(AccesoDenegadoException.class,()->service.desactivarUsuario(principal.getId(),actorAnterior));
        assertEquals(EstadoUsuario.ACTIVO,principal.getEstado());
    }

    @Test void puedeReactivarLaCuentaSinRestaurarLasSesionesRevocadas() throws Exception {
        mvc.perform(delete("/api/usuarios/"+secundario.getId()).header("Authorization","Bearer "+tokenPrincipal))
                .andExpect(status().isOk());
        mvc.perform(put("/api/usuarios/"+secundario.getId()+"/activar").header("Authorization","Bearer "+tokenPrincipal))
                .andExpect(status().isOk()).andExpect(jsonPath("$.estado").value("ACTIVO"));
        mvc.perform(get("/api/auth/me").header("Authorization","Bearer "+tokenSecundario))
                .andExpect(status().isUnauthorized());
    }

    private Usuario crear(String dni,RolUsuario rol) {
        return usuarios.saveAndFlush(new Usuario(dni,"Nombre","Prueba",rol,EstadoUsuario.ACTIVO,"hash",false));
    }
    private String sesion(Usuario usuario) {
        String token=tokens.generarToken();
        sesiones.saveAndFlush(new SesionUsuario(tokens.hash(token),LocalDateTime.now().plusHours(1),usuario));
        return token;
    }
}
