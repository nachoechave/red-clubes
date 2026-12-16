package com.redclubes.backend.usuarios;

import com.redclubes.backend.clubes.ClubRepository;
import com.redclubes.backend.socios.SocioRepository;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;

class ConsultaGlobalControllerTests {
    private final AuthService auth=mock(AuthService.class);
    private final ClubRepository clubes=mock(ClubRepository.class);
    private final SocioRepository socios=mock(SocioRepository.class);
    private final JdbcTemplate jdbc=mock(JdbcTemplate.class);
    private final ConsultaGlobalController controller=new ConsultaGlobalController(auth,clubes,socios,jdbc);

    private void rol(RolUsuario rol) {
        Usuario actor=new Usuario();
        actor.setRol(rol);
        when(auth.obtenerUsuarioAutenticado("Bearer synthetic")).thenReturn(actor);
    }

    @Test void operadorNoAccedeADirectorioGlobal() {
        rol(RolUsuario.OPERADOR);
        assertThrows(AccesoDenegadoException.class,()->controller.consultarSocios("Bearer synthetic",null));
        verifyNoInteractions(socios,jdbc,clubes);
    }

    @Test void profesorNoPuedeConsultarResumenGlobal() {
        rol(RolUsuario.PROFESOR);
        assertThrows(AccesoDenegadoException.class,()->controller.resumen("Bearer synthetic"));
        verifyNoInteractions(clubes,socios,jdbc);
    }

    @Test void consultorPuedeConsultarSinModificarRegistros() {
        rol(RolUsuario.CONSULTOR_GLOBAL);
        when(clubes.findAll()).thenReturn(List.of());
        when(socios.findAll()).thenReturn(List.of());
        assertTrue(controller.resumen("Bearer synthetic").isEmpty());
        assertTrue(controller.consultarSocios("Bearer synthetic",null).isEmpty());
        verify(socios,never()).save(any());
        verify(clubes,never()).save(any());
    }

    private static com.redclubes.backend.clubes.Club club() {
        var club=new com.redclubes.backend.clubes.Club("Club","Calle",com.redclubes.backend.clubes.EstadoClub.ACTIVO);
        club.setId(7L);
        return club;
    }

    private static com.redclubes.backend.socios.Socio socio(long id) {
        var socio=new com.redclubes.backend.socios.Socio(id,"Nombre","Apellido",String.valueOf(id),"ACTIVO");
        socio.setClub(club());
        return socio;
    }

    @Test void historialDeSociosSeResuelveEnUnaSolaConsulta() {
        rol(RolUsuario.CONSULTOR_GLOBAL);
        when(socios.findAll()).thenReturn(List.of(socio(1L),socio(2L)));
        when(jdbc.queryForList(anyString())).thenReturn(List.of(
                java.util.Map.<String,Object>of("club_id",7L,"socio_id",1L,"estado","PAGADO","cantidad",3L),
                java.util.Map.<String,Object>of("club_id",7L,"socio_id",1L,"estado","PENDIENTE","cantidad",2L),
                java.util.Map.<String,Object>of("club_id",7L,"socio_id",2L,"estado","PENDIENTE","cantidad",4L)));

        var resultado=controller.consultarSocios("Bearer synthetic",null);

        assertEquals(3,resultado.get(0).mesesPagadosHistoricos());
        assertEquals(2,resultado.get(0).mesesPendientesHistoricos());
        assertEquals(0,resultado.get(1).mesesPagadosHistoricos());
        assertEquals(4,resultado.get(1).mesesPendientesHistoricos());
        verify(jdbc,times(1)).queryForList(anyString());
    }

    @Test void resumenCuentaSociosPorClubSinCargarlos() {
        rol(RolUsuario.CONSULTOR_GLOBAL);
        when(clubes.findAll()).thenReturn(List.of(club()));
        java.util.List<Object[]> conteos=new java.util.ArrayList<>();
        conteos.add(new Object[] {7L,5L,3L});
        when(socios.contarPorClub()).thenReturn(conteos);

        var resumen=controller.resumen("Bearer synthetic");

        assertEquals(5,resumen.get(0).sociosTotales());
        assertEquals(3,resumen.get(0).sociosActivos());
        verify(socios,never()).findAll();
    }
}
