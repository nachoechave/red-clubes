package com.redclubes.backend.socios;

import com.redclubes.backend.auditoria.AuditoriaService;
import com.redclubes.backend.clubes.*;
import jakarta.persistence.EntityManager;
import jakarta.validation.Validator;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfSystemProperty;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.transaction.annotation.Transactional;
import java.nio.file.Files;
import java.nio.file.Path;
import static org.junit.jupiter.api.Assertions.*;

@SpringBootTest
@ActiveProfiles("test")
@Transactional
class PersonasEmpresasIntegrationTests {
    @Autowired SocioService service;
    @Autowired ImportacionIntegralService integral;
    @Autowired SocioRepository socios;
    @Autowired ClubRepository clubes;
    @Autowired Validator validator;
    @Autowired EntityManager em;
    @MockitoBean AuditoriaService auditoria;

    private Club club() {
        return clubes.saveAndFlush(new Club("Institución de prueba", "Calle de prueba", EstadoClub.ACTIVO));
    }

    @Test void importaEmpresasPersonasParcialesYComillasSinPerderCampos() {
        Club c = club();
        String csv = "tipo_persona,razon_social,nombre,apellido,dni,numero_socio,direccion\n"
                + "EMPRESA,\"Ejemplo, Servicios \"\"Norte\"\" S.A.\",,,,101,\"Calle 1, 234\"\n"
                + "PERSONA,,Ana,,,102,Otra dirección\n"
                + "PERSONA,,,Perez,,103,\n";
        var r = service.importarSocios(c.getId(), csv, null);
        assertTrue(r.valida(), () -> r.errores().toString());
        assertEquals(3, r.importados());
        em.flush(); em.clear();
        var lista = socios.findByClubIdOrderByIdAsc(c.getId());
        var empresa = lista.getFirst();
        assertEquals("EMPRESA", empresa.getTipoPersona());
        assertEquals("Ejemplo, Servicios \"Norte\" S.A.", empresa.getRazonSocial());
        assertEquals(empresa.getRazonSocial(), empresa.getNombre());
        assertEquals("", empresa.getApellido());
        assertEquals("Calle 1, 234", empresa.getDireccion());
        assertNull(empresa.getDni());
        assertEquals("PERSONA", lista.get(1).getTipoPersona());
        assertEquals("", lista.get(1).getApellido());
        assertEquals("", lista.get(2).getNombre());
    }

    @Test void unaEmpresaSinRazonSocialBloqueaTodoElArchivo() {
        Club c = club();
        var r = service.importarSocios(c.getId(),
                "nombre;apellido;tipo_persona;razon_social\nAna;Perez;PERSONA;\n;;EMPRESA;\n", null);
        assertFalse(r.valida());
        assertEquals(0, r.importados());
        assertEquals(0, socios.findByClubId(c.getId()).size());
    }

    @Test void altaEdicionYConversionConservanIdentidadYNumero() {
        Club c = club();
        String razon = "Empresa de prueba ".repeat(7).trim(); // Mayor a 50 caracteres.
        var request = new CrearSocioRequest(null,null,null,"ACTIVO",null,null,null,null,null,null,null,"EMPRESA",razon);
        assertTrue(validator.validate(request).isEmpty());
        var creada = service.crearSocioEnClub(c.getId(), request, null);
        assertEquals(razon, creada.razonSocial());
        var cambio = new ActualizarSocioRequest("Ana","Perez",null,"ACTIVO",null,null,null,null,null,null,null,"PERSONA",null);
        var persona = service.actualizarSocioEnClub(c.getId(), creada.id(), cambio, null);
        assertEquals("PERSONA", persona.tipoPersona());
        assertNull(persona.razonSocial());
        assertEquals(creada.numeroSocio(), persona.numeroSocio());
        em.flush(); em.clear();
        assertEquals("Ana", socios.findById(creada.id()).orElseThrow().getNombre());
    }

    @Test void rechazaTipoDesconocidoEIdentidadVaciaEnApi() {
        for (String tipo : new String[]{"OTRO", "EMPRESA", "PERSONA"}) {
            var r = new CrearSocioRequest(null,null,null,"ACTIVO",null,null,null,null,null,null,null,tipo,null);
            assertFalse(validator.validate(r).isEmpty());
        }
    }

    @Test void csvAnteriorSigueFuncionandoYNoPuedeRepetirMatricula() {
        Club c = club();
        assertTrue(service.importarSocios(c.getId(), "nombre;apellido;numero_socio\nAna;Perez;50\n",null).valida());
        var r = service.importarSocios(c.getId(), "nombre;apellido;numero_socio\nLuis;Paz;50\n",null);
        assertFalse(r.valida());
        assertEquals(1, socios.findByClubId(c.getId()).size());
    }

    @Test void integralImportaRazonSocialYDetectaConflictosDeTipo() {
        Club c = club();
        String header = "nombre;apellido;dni;tipo_persona;razon_social;enero\n";
        var r = integral.procesar(c.getId(), header + ";;12345678;EMPRESA;Empresa sintética;Pagó\n",2026,true,null);
        assertTrue(r.valida(), () -> r.errores().toString());
        em.flush(); em.clear();
        assertEquals("Empresa sintética", socios.findByClubId(c.getId()).getFirst().getRazonSocial());
        assertEquals("Empresa sintética ", integral.listarHistorial(c.getId()).getFirst().socio());
        assertFalse(integral.procesar(c.getId(),header+"Ana;Perez;12345678;PERSONA;;Pagó\n",2026,false,null).valida());
    }

    /** Verificación local optativa. El padrón real nunca forma parte del repositorio. */
    @Test
    @EnabledIfSystemProperty(named = "verificar.padron", matches = ".+")
    void importaPadronLocalCompletoEnBaseAislada() throws Exception {
        Club c = club();
        String csv = Files.readString(Path.of(System.getProperty("verificar.padron")));
        var r = service.importarSocios(c.getId(),csv,null);
        assertTrue(r.valida(), () -> "Errores de validación: " + r.errores().size());
        int esperados = ImportacionIntegralService.parsear(csv).size() - 1;
        assertEquals(esperados,r.importados());
        em.flush(); em.clear();
        assertEquals(esperados,socios.findByClubId(c.getId()).size());
    }
}
