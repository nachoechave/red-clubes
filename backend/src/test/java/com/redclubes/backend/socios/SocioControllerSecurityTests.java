package com.redclubes.backend.socios;

import com.redclubes.backend.config.GlobalExceptionHandler;
import com.redclubes.backend.config.SecurityErrorWriter;
import com.redclubes.backend.usuarios.AuthService;
import com.redclubes.backend.usuarios.AutenticacionRequeridaException;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.WebMvcTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.context.annotation.Import;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.verify;
import static org.mockito.ArgumentMatchers.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.http.MediaType.APPLICATION_JSON;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(SocioController.class)
@Import(GlobalExceptionHandler.class)
@AutoConfigureMockMvc(addFilters = false)
class SocioControllerSecurityTests {

    @Autowired
    private MockMvc mockMvc;

    @MockitoBean
    private SocioService socioService;

    @MockitoBean
    private AuthService authService;

    @MockitoBean
    private SecurityErrorWriter securityErrorWriter;

    @Test
    void usuarioSinSesionNoPuedeConsultarSocios() throws Exception {
        doThrow(new AutenticacionRequeridaException())
                .when(authService).exigirOperadorDeClub(null, 1L);

        mockMvc.perform(get("/api/clubes/1/socios"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.status").value(401))
                .andExpect(jsonPath("$.error").value("AUTHENTICATION_REQUIRED"));
    }

    @Test void apiAceptaEmpresaConRazonSocialYSinNombres() throws Exception {
        mockMvc.perform(post("/api/clubes/1/socios").contentType(APPLICATION_JSON)
                .content("{\"tipoPersona\":\"EMPRESA\",\"razonSocial\":\"Empresa de prueba S.A.\",\"estado\":\"ACTIVO\"}"))
                .andExpect(status().isOk());
        verify(socioService).crearSocioEnClub(eq(1L),argThat(r -> "EMPRESA".equals(r.tipoPersona())
                && "Empresa de prueba S.A.".equals(r.razonSocial())),isNull());
    }

    @Test void apiRechazaEmpresaSinRazonSocial() throws Exception {
        mockMvc.perform(post("/api/clubes/1/socios").contentType(APPLICATION_JSON)
                .content("{\"tipoPersona\":\"EMPRESA\",\"nombre\":\"Empresa\",\"estado\":\"ACTIVO\"}"))
                .andExpect(status().isBadRequest());
    }
}
