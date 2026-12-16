package com.redclubes.backend.usuarios;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import tools.jackson.databind.ObjectMapper;
import java.util.Map;
import java.time.LocalDateTime;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest(properties="spring.datasource.url=jdbc:h2:mem:acceso-usuario-correo;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE")
@AutoConfigureMockMvc
@ActiveProfiles("test")
@Transactional
class AccesoUsuarioCorreoIntegrationTests {
    @Autowired MockMvc mvc;
    @Autowired UsuarioRepository usuarios;
    @Autowired SesionUsuarioRepository sesiones;
    @Autowired PasswordService passwords;
    @Autowired SessionTokenService tokens;
    @Autowired ObjectMapper json;
    Usuario admin;
    String header;
    final String clave="contraseña-de-prueba-segura";

    @BeforeEach void preparar() {
        admin=new Usuario("99120001","Administrador","Prueba",RolUsuario.SUPERUSUARIO,EstadoUsuario.ACTIVO,passwords.generarHash(clave),false);
        admin.setUsername("admin"); admin.setEmail("admin@example.test");
        admin=usuarios.saveAndFlush(admin);
        String token=tokens.generarToken();
        sesiones.saveAndFlush(new SesionUsuario(tokens.hash(token),LocalDateTime.now().plusHours(1),admin));
        header="Bearer "+token;
    }

    @Test void ingresaConUsuarioOCorreoSinDniYNormalizaMayusculas() throws Exception {
        String hash=admin.getPasswordHash();
        for(String identificador:new String[]{"admin","  ADMIN  ","Admin@Example.Test"}) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("identificador",identificador,"password",clave))))
                    .andExpect(status().isOk()).andExpect(jsonPath("$.usuario.id").value(admin.getId()))
                    .andExpect(jsonPath("$.usuario.username").value("admin"));
        }
        assertEquals(hash,admin.getPasswordHash());
    }

    @Test void contratoAnteriorPorDniSigueFuncionando() throws Exception {
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("dni",admin.getDni(),"password",clave))))
                .andExpect(status().isOk());
    }

    @Test void actualizarPerfilPermiteElegirUsuarioYCorreoConLaMismaContrasena() throws Exception {
        mvc.perform(put("/api/auth/me").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\":\"Administrador\",\"apellido\":\"Prueba\",\"username\":\"  otro.admin  \",\"email\":\" Otro@Example.Test \"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("otro.admin"))
                .andExpect(jsonPath("$.email").value("otro@example.test"));
        assertTrue(passwords.coincide(clave,admin.getPasswordHash()));
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("identificador","otro@example.test","password",clave))))
                .andExpect(status().isOk());
    }

    @Test void rechazaIdentificadoresDuplicadosSinCambiarElPerfil() throws Exception {
        Usuario otra=new Usuario("99120002","Otra","Persona",RolUsuario.PROFESOR,EstadoUsuario.ACTIVO,"hash",false);
        otra.setUsername("ocupado"); otra.setEmail("ocupado@example.test"); usuarios.saveAndFlush(otra);
        for(Map<String,String> datos:java.util.List.of(Map.of("username","OCUPADO"),Map.of("email","OCUPADO@EXAMPLE.TEST"))) {
            var body=new java.util.HashMap<>(datos);body.put("nombre","Administrador");body.put("apellido","Prueba");
            mvc.perform(put("/api/auth/me").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(body))).andExpect(status().isBadRequest());
            assertEquals("admin",admin.getUsername()); assertEquals("admin@example.test",admin.getEmail());
        }
    }

    @Test void noPermiteUsarCorreoComoNombreDeUsuarioNiDejarloVacio() throws Exception {
        for(String nombre:new String[]{"", "admin@example.test","12usuario","a"}) {
            mvc.perform(put("/api/auth/me").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("nombre","Administrador","apellido","Prueba","username",nombre))))
                    .andExpect(status().isBadRequest());
        }
    }

    @Test void perfilesAnterioresNoBorranElAccesoYCorreoSePuedeQuitar() throws Exception {
        mvc.perform(put("/api/auth/me").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\":\"Administrador\",\"apellido\":\"Prueba\"}"))
                .andExpect(status().isOk()).andExpect(jsonPath("$.username").value("admin"));
        mvc.perform(put("/api/auth/me").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                .content("{\"nombre\":\"Administrador\",\"apellido\":\"Prueba\",\"email\":\"\"}"))
                .andExpect(status().isOk());
        assertNull(admin.getEmail());
    }

    @Test void usuarioCorreoYDniCompartenLimiteDeIntentos() throws Exception {
        for(String identificador:new String[]{"admin","admin@example.test",admin.getDni(),"ADMIN","ADMIN@EXAMPLE.TEST"}) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("identificador",identificador,"password","incorrecta"))))
                    .andExpect(status().isUnauthorized());
        }
        mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(Map.of("identificador","admin","password",clave))))
                .andExpect(status().isUnauthorized());
    }

    @Test void cuentasInactivasNoIngresanPorNingunIdentificador() throws Exception {
        admin.setEstado(EstadoUsuario.INACTIVO); usuarios.saveAndFlush(admin);
        for(String identificador:new String[]{"admin","admin@example.test",admin.getDni()}) {
            mvc.perform(post("/api/auth/login").contentType(MediaType.APPLICATION_JSON)
                    .content(json.writeValueAsString(Map.of("identificador",identificador,"password",clave))))
                    .andExpect(status().isUnauthorized());
        }
    }

    @Test void altaPermiteElegirAccesoYRechazaUsuariosOCorreosRepetidos() throws Exception {
        var datos=new java.util.HashMap<String,Object>();
        datos.put("dni","99120005"); datos.put("nombre","Nueva"); datos.put("apellido","Persona");
        datos.put("rol","CONSULTOR_GLOBAL"); datos.put("passwordInicial",clave);
        datos.put("asignaciones",java.util.List.of()); datos.put("username","  consulta  ");
        datos.put("email","Consulta@Example.Test");
        mvc.perform(post("/api/usuarios").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(datos))).andExpect(status().isOk())
                .andExpect(jsonPath("$.username").value("consulta")).andExpect(jsonPath("$.email").value("consulta@example.test"));
        datos.put("dni","99120006");
        mvc.perform(post("/api/usuarios").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(datos))).andExpect(status().isBadRequest());
        datos.put("username","otro.usuario");
        mvc.perform(post("/api/usuarios").header("Authorization",header).contentType(MediaType.APPLICATION_JSON)
                .content(json.writeValueAsString(datos))).andExpect(status().isBadRequest());
    }
}
