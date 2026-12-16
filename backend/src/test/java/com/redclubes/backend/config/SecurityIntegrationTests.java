package com.redclubes.backend.config;

import com.redclubes.backend.usuarios.EstadoUsuario;
import com.redclubes.backend.usuarios.RolUsuario;
import com.redclubes.backend.usuarios.SesionUsuario;
import com.redclubes.backend.usuarios.SesionUsuarioRepository;
import com.redclubes.backend.usuarios.SessionTokenService;
import com.redclubes.backend.usuarios.Usuario;
import com.redclubes.backend.usuarios.UsuarioRepository;
import com.redclubes.backend.usuarios.PasswordService;
import tools.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationContext;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.security.core.userdetails.UserDetailsService;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import javax.crypto.SecretKeyFactory;
import javax.crypto.spec.PBEKeySpec;
import java.time.LocalDateTime;
import java.util.Base64;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.junit.jupiter.api.Assertions.assertNotEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

@SpringBootTest
@AutoConfigureMockMvc
@ActiveProfiles("test")
class SecurityIntegrationTests {

    @Autowired private MockMvc mockMvc;
    @Autowired private UsuarioRepository usuarioRepository;
    @Autowired private SesionUsuarioRepository sesionUsuarioRepository;
    @Autowired private SessionTokenService sessionTokenService;
    @Autowired private PasswordService passwordService;
    @Autowired private ObjectMapper objectMapper;
    @Autowired private ApplicationContext context;

    @BeforeEach
    void limpiarDatos() {
        sesionUsuarioRepository.deleteAll();
        usuarioRepository.deleteAll();
    }

    @Test
    void healthEsPublico() throws Exception {
        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk());
    }

    @Test
    void endpointPrivadoSinSesionDevuelve401() throws Exception {
        mockMvc.perform(get("/api/clubes"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("AUTHENTICATION_REQUIRED"))
                .andExpect(jsonPath("$.timestamp").isString())
                .andExpect(jsonPath("$.path").value("/api/clubes"));
    }

    @Test
    void bootNoGeneraUsuarioDeSeguridadPorDefecto() {
        assertTrue(context.getBeansOfType(UserDetailsService.class).isEmpty());
    }

    @Test
    void sesionValidaPermiteAcceso() throws Exception {
        Usuario usuario = usuarioRepository.save(new Usuario(
                "12345678", "Super", "Prueba", RolUsuario.SUPERUSUARIO,
                EstadoUsuario.ACTIVO, "hash-no-utilizado", false
        ));
        sesionUsuarioRepository.save(new SesionUsuario(
                sessionTokenService.hash("token-seguro-de-prueba"), LocalDateTime.now().plusHours(1), usuario
        ));

        mockMvc.perform(get("/api/clubes")
                        .header("Authorization", "Bearer token-seguro-de-prueba"))
                .andExpect(status().isOk());
    }

    @Test
    void loginDevuelveBearerPeroSoloPersisteSuHash() throws Exception {
        usuarioRepository.save(new Usuario(
                "87654321", "Ada", "Lovelace", RolUsuario.SUPERUSUARIO,
                EstadoUsuario.ACTIVO, passwordService.generarHash("contrasena-segura"), false
        ));

        String response = mockMvc.perform(post("/api/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"dni\":\"87654321\",\"password\":\"contrasena-segura\"}"))
                .andExpect(status().isOk())
                .andReturn().getResponse().getContentAsString();
        String bearer = objectMapper.readTree(response).get("token").asText();

        SesionUsuario stored = sesionUsuarioRepository.findByTokenHash(sessionTokenService.hash(bearer)).orElseThrow();
        assertNotEquals(bearer, stored.getTokenHash());
        assertTrue(stored.getTokenHash().matches("[0-9a-f]{64}"));
    }

    @Test
    void loginValidoActualizaUnHashPbkdf2Anterior() throws Exception {
        usuarioRepository.save(new Usuario(
                "99887766", "Katherine", "Johnson", RolUsuario.SUPERUSUARIO,
                EstadoUsuario.ACTIVO, generarHashAnterior("contrasena-segura"), false
        ));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"dni\":\"99887766\",\"password\":\"contrasena-segura\"}"))
                .andExpect(status().isOk());

        String hashActualizado = usuarioRepository.findByDni("99887766").orElseThrow().getPasswordHash();
        assertTrue(hashActualizado.startsWith("600000:"));
    }

    @Test
    void profesorAutenticadoRecibe403EnAdministracionDeUsuarios() throws Exception {
        Usuario profesor = usuarioRepository.save(new Usuario(
                "11223344", "Grace", "Hopper", RolUsuario.PROFESOR,
                EstadoUsuario.ACTIVO, "hash-no-utilizado", false
        ));
        sesionUsuarioRepository.save(new SesionUsuario(
                sessionTokenService.hash("token-profesor"), LocalDateTime.now().plusHours(1), profesor
        ));

        mockMvc.perform(get("/api/usuarios").header("Authorization", "Bearer token-profesor"))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.error").value("ACCESS_DENIED"));
    }

    @Test
    void validacionDeLoginDevuelveContratoUniforme() throws Exception {
        mockMvc.perform(post("/api/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"dni\":\"\",\"password\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.error").value("VALIDATION_ERROR"))
                .andExpect(jsonPath("$.fieldErrors.identificador").exists())
                .andExpect(jsonPath("$.fieldErrors.password").exists());
    }

    @Test
    void cambiarPasswordCierraLasOtrasSesionesYConservaLaActual() throws Exception {
        Usuario usuario = usuarioRepository.save(new Usuario(
                "12345679", "Super", "Prueba", RolUsuario.SUPERUSUARIO,
                EstadoUsuario.ACTIVO, passwordService.generarHash("clave-actual-1"), false
        ));
        sesionUsuarioRepository.save(new SesionUsuario(
                sessionTokenService.hash("token-actual"), LocalDateTime.now().plusHours(1), usuario));
        sesionUsuarioRepository.save(new SesionUsuario(
                sessionTokenService.hash("token-otro-dispositivo"), LocalDateTime.now().plusHours(1), usuario));

        mockMvc.perform(post("/api/auth/cambiar-password")
                        .header("Authorization", "Bearer token-actual")
                        .contentType(APPLICATION_JSON)
                        .content("{\"passwordActual\":\"clave-actual-1\",\"nuevaPassword\":\"clave-nueva-2\"}"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer token-actual"))
                .andExpect(status().isOk());
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer token-otro-dispositivo"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void logoutTodasCierraTodasLasSesionesDelUsuario() throws Exception {
        Usuario usuario = usuarioRepository.save(new Usuario(
                "12345680", "Super", "Prueba", RolUsuario.SUPERUSUARIO,
                EstadoUsuario.ACTIVO, "hash-no-utilizado", false
        ));
        sesionUsuarioRepository.save(new SesionUsuario(
                sessionTokenService.hash("token-a"), LocalDateTime.now().plusHours(1), usuario));
        sesionUsuarioRepository.save(new SesionUsuario(
                sessionTokenService.hash("token-b"), LocalDateTime.now().plusHours(1), usuario));

        mockMvc.perform(post("/api/auth/logout-todas").header("Authorization", "Bearer token-a"))
                .andExpect(status().isOk());

        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer token-a"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(get("/api/auth/me").header("Authorization", "Bearer token-b"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    void loginConDniInexistenteYPasswordIncorrectoResponden401Uniforme() throws Exception {
        usuarioRepository.save(new Usuario(
                "12345681", "Super", "Prueba", RolUsuario.SUPERUSUARIO,
                EstadoUsuario.ACTIVO, passwordService.generarHash("clave-correcta-1"), false
        ));

        mockMvc.perform(post("/api/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"dni\":\"99999999\",\"password\":\"cualquiera-123\"}"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/auth/login")
                        .contentType(APPLICATION_JSON)
                        .content("{\"dni\":\"12345681\",\"password\":\"cualquiera-123\"}"))
                .andExpect(status().isUnauthorized());
    }

    private String generarHashAnterior(String password) throws Exception {
        byte[] salt = new byte[16];
        for (int indice = 0; indice < salt.length; indice++) {
            salt[indice] = (byte) (indice + 1);
        }
        PBEKeySpec spec = new PBEKeySpec(password.toCharArray(), salt, 120_000, 256);
        try {
            byte[] hash = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
                    .generateSecret(spec)
                    .getEncoded();
            return "120000:" + Base64.getEncoder().encodeToString(salt)
                    + ":" + Base64.getEncoder().encodeToString(hash);
        } finally {
            spec.clearPassword();
        }
    }
}
