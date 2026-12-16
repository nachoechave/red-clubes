package com.redclubes.backend.health;

import com.redclubes.backend.usuarios.UsuarioRepository;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.CommandLineRunner;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Bean;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;

import java.util.ArrayList;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Regresion: el healthcheck de Compose no debe reportar UP mientras corren los
 * CommandLineRunner (por ejemplo el bootstrap del superusuario), porque el smoke
 * autenticado intentaria loguearse antes de que exista el usuario.
 */
@SpringBootTest(properties = {
        "redclubes.bootstrap.superuser.enabled=true",
        "BOOTSTRAP_SUPERUSER_DNI=9900000000",
        "BOOTSTRAP_SUPERUSER_PASSWORD=password-ficticia-de-prueba"
})
@AutoConfigureMockMvc
@ActiveProfiles("test")
class HealthReadinessIntegrationTests {

    static final List<Integer> ESTADOS_DURANTE_RUNNERS = new ArrayList<>();

    @TestConfiguration
    static class RunnerQueConsultaHealth {
        @Bean
        CommandLineRunner registrarHealthDuranteArranque(HealthController healthController) {
            return args -> ESTADOS_DURANTE_RUNNERS.add(healthController.health().getStatusCode().value());
        }
    }

    @Autowired private MockMvc mockMvc;
    @Autowired private UsuarioRepository usuarioRepository;

    @Test
    void healthNoEstaUpHastaQueTerminanLosRunners() throws Exception {
        assertEquals(List.of(503), ESTADOS_DURANTE_RUNNERS);

        mockMvc.perform(get("/api/health"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.status").value("UP"));
        assertTrue(usuarioRepository.existsByDni("9900000000"));
    }
}
