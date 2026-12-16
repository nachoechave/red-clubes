package com.redclubes.backend.usuarios;

import com.redclubes.backend.auditoria.AuditoriaRepository;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.mockito.ArgumentCaptor;
import java.time.*;
import java.util.concurrent.*;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;
import static org.springframework.http.MediaType.APPLICATION_JSON;

@SpringBootTest(properties={"spring.datasource.url=jdbc:h2:mem:recovery;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE",
        "redclubes.recovery.public-url=https://club.example.test"})
@AutoConfigureMockMvc @ActiveProfiles("test")
class RecuperacionIntegrationTests {
    @Autowired MockMvc http;
    @Autowired UsuarioRepository usuarios;
    @Autowired SesionUsuarioRepository sesiones;
    @Autowired RecuperacionPasswordRepository solicitudes;
    @Autowired AuditoriaRepository auditoria;
    @Autowired RecuperacionService service;
    @Autowired PasswordService passwords;
    @Autowired SessionTokenService tokens;
    @Autowired AuthService auth;
    @MockitoBean RecuperacionMailService mail;
    Usuario usuario;
    String original;
    @BeforeEach void preparar() {
        solicitudes.deleteAll(); sesiones.deleteAll(); auditoria.deleteAll(); usuarios.deleteAll();
        original=passwords.generarHash("anterior-segura");
        usuario=new Usuario("12345678","Cuenta","Prueba",RolUsuario.SUPERUSUARIO,EstadoUsuario.ACTIVO,original,true);
        usuario.setUsername("admin"); usuario.setEmail("admin@example.test"); usuario=usuarios.save(usuario);
    }
    String solicitar() throws Exception {
        http.perform(post("/api/auth/recuperacion").contentType(APPLICATION_JSON)
            .content("{\"identificador\":\"admin\"}"))
            .andExpect(status().isOk()).andExpect(jsonPath("$.mensaje").exists());
        var enlace=ArgumentCaptor.forClass(String.class);
        verify(mail).enviar(eq("admin@example.test"),enlace.capture());
        return enlace.getValue().split("#recuperar=")[1];
    }
    @Test void enlaceUnicoRevocaSesionesSinAlterarCuenta() throws Exception {
        sesiones.save(new SesionUsuario(tokens.hash("sesion-vieja"),LocalDateTime.now().plusHours(1),usuario));
        String token=solicitar();
        assertEquals(43,token.length());
        assertNotEquals(token,solicitudes.findAll().getFirst().tokenHash);
        assertEquals(original,usuarios.findById(usuario.getId()).orElseThrow().getPasswordHash());
        http.perform(post("/api/auth/recuperacion/restablecer").contentType(APPLICATION_JSON)
            .content("{\"token\":\""+token+"\",\"password\":\"nueva-segura-123\"}"))
            .andExpect(status().isOk());
        Usuario actualizado=usuarios.findById(usuario.getId()).orElseThrow();
        assertTrue(passwords.coincide("nueva-segura-123",actualizado.getPasswordHash()));
        assertEquals("admin",actualizado.getUsername()); assertEquals(1,usuarios.count());
        assertFalse(actualizado.isDebeCambiarPassword()); assertEquals(0,sesiones.count());
        assertEquals(0,solicitudes.count()); assertEquals(1,auditoria.count());
        assertThrows(IllegalArgumentException.class,()->service.restablecer(token,"otra-segura-123","second"));
        assertThrows(CredencialesInvalidasException.class,()->auth.login(new LoginRequest("admin","anterior-segura"),"test"));
        assertNotNull(auth.login(new LoginRequest("admin","nueva-segura-123"),"test"));
    }
    @Test void desconocidoInactivoYSinCorreoNoRevelanCuenta() throws Exception {
        String respuesta=http.perform(post("/api/auth/recuperacion").contentType(APPLICATION_JSON)
            .content("{\"identificador\":\"inexistente\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString();
        usuario.setEstado(EstadoUsuario.INACTIVO); usuarios.save(usuario);
        assertEquals(respuesta,http.perform(post("/api/auth/recuperacion").contentType(APPLICATION_JSON)
            .content("{\"identificador\":\"admin\"}")).andExpect(status().isOk()).andReturn().getResponse().getContentAsString());
        usuario.setEstado(EstadoUsuario.ACTIVO); usuario.setEmail(null); usuarios.save(usuario);
        service.solicitar("admin","otro-ip");
        verifyNoInteractions(mail); assertEquals(0,solicitudes.count());
    }
    @Test void vencidoCambioDeCorreoOCambioDePasswordInvalidanEnlace() throws Exception {
        String token=solicitar();
        var solicitud=solicitudes.findAll().getFirst(); solicitud.vence=Instant.now().minusSeconds(1); solicitudes.save(solicitud);
        assertThrows(IllegalArgumentException.class,()->service.restablecer(token,"nueva-segura-123","one"));
        solicitud.vence=Instant.now().plusSeconds(900); solicitudes.save(solicitud);
        usuario.setEmail("otro@example.test"); usuarios.save(usuario);
        assertThrows(IllegalArgumentException.class,()->service.restablecer(token,"nueva-segura-123","two"));
        usuario.setEmail("admin@example.test"); usuario.setPasswordHash(passwords.generarHash("otro-password")); usuarios.save(usuario);
        assertThrows(IllegalArgumentException.class,()->service.restablecer(token,"nueva-segura-123","three"));
        assertEquals(0,auditoria.count());
    }
    @Test void nuevaSolicitudInvalidaAnteriorYLimitaAliasDeCuenta() throws Exception {
        String token=solicitar();
        service.solicitar("ADMIN@example.test","alias-ip");
        assertThrows(IllegalArgumentException.class,()->service.restablecer(token,"nueva-segura-123","invalid"));
        service.solicitar("admin","third-ip"); service.solicitar("admin@example.test","fourth-ip");
        verify(mail,times(3)).enviar(anyString(),anyString()); assertEquals(1,solicitudes.count());
    }
    @Test void dosConfirmacionesConcurrentesSoloUnaTieneExito() throws Exception {
        String token=solicitar();
        try(var executor=Executors.newFixedThreadPool(2)) {
            var inicio=new CountDownLatch(1);
            Callable<Boolean> accion=()->{inicio.await(); try {service.restablecer(token,"nueva-segura-123","parallel"); return true;}
                catch(IllegalArgumentException e) {return false;}};
            var a=executor.submit(accion); var b=executor.submit(accion); inicio.countDown();
            assertNotEquals(a.get(20,TimeUnit.SECONDS),b.get(20,TimeUnit.SECONDS));
        }
        assertEquals(1,auditoria.count());
    }
    @Test void recuperacionPermiteIngresarAunqueLaClaveAnteriorEsteBloqueada() throws Exception {
        for(int i=0;i<5;i++) assertThrows(CredencialesInvalidasException.class,
            ()->auth.login(new LoginRequest("admin","incorrecta"),"bloqueada"));
        assertThrows(CredencialesInvalidasException.class,
            ()->auth.login(new LoginRequest("admin","anterior-segura"),"bloqueada"));
        String token=solicitar();
        service.restablecer(token,"nueva-segura-123","recuperar");
        assertNotNull(auth.login(new LoginRequest("admin","nueva-segura-123"),"bloqueada"));
    }
    @Test void validacionPublicaYLimiteDeIp() throws Exception {
        http.perform(post("/api/auth/recuperacion/restablecer").contentType(APPLICATION_JSON)
            .content("{\"token\":\"abc\",\"password\":\"123\"}")).andExpect(status().isBadRequest());
        for(int i=0;i<20;i++) service.solicitar("desconocido"+i,"limite-ip");
        service.solicitar("admin","limite-ip"); verifyNoInteractions(mail);
        http.perform(get("/api/auth/recuperacion")).andExpect(status().isUnauthorized());
    }
}
