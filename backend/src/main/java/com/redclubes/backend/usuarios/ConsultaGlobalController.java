package com.redclubes.backend.usuarios;

import com.redclubes.backend.clubes.Club;
import com.redclubes.backend.clubes.ClubRepository;
import com.redclubes.backend.socios.Socio;
import com.redclubes.backend.socios.SocioRepository;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Endpoint exclusivamente de lectura para consultas institucionales.
 * No reutiliza permisos de OPERADOR ni abre los endpoints de escritura por club.
 */
@RestController
@RequestMapping("/api/consulta-global")
public class ConsultaGlobalController {
    private final AuthService auth;
    private final ClubRepository clubes;
    private final SocioRepository socios;
    private final JdbcTemplate jdbc;

    public ConsultaGlobalController(AuthService auth, ClubRepository clubes, SocioRepository socios, JdbcTemplate jdbc) {
        this.auth=auth;
        this.clubes=clubes;
        this.socios=socios;
        this.jdbc=jdbc;
    }

    public record ResumenClub(Long id, String nombre, long sociosTotales, long sociosActivos) {}
    public record SocioConsulta(Long id, Long clubId, String nombre, String apellido, String dni,
                                Integer numeroSocio, String estado, String telefono, String email,
                                String direccion, java.time.LocalDate fechaNacimiento, java.time.LocalDate fechaAlta,
                                int mesesPagadosHistoricos, int mesesPendientesHistoricos) {}

    private void autorizar(String authorization) {
        RolUsuario rol=auth.obtenerUsuarioAutenticado(authorization).getRol();
        if (rol != RolUsuario.CONSULTOR_GLOBAL && rol != RolUsuario.SUPERUSUARIO) {
            throw new AccesoDenegadoException();
        }
    }

    @GetMapping("/clubes")
    public List<ResumenClub> resumen(@RequestHeader("Authorization") String authorization) {
        autorizar(authorization);
        Map<Long, long[]> conteos = new HashMap<>();
        for (Object[] fila : socios.contarPorClub()) {
            conteos.put((Long) fila[0], new long[] {numero(fila[1]), numero(fila[2])});
        }
        return clubes.findAll().stream().map(c -> {
            long[] conteo = conteos.getOrDefault(c.getId(), new long[] {0, 0});
            return new ResumenClub(c.getId(), c.getNombre(), conteo[0], conteo[1]);
        }).toList();
    }

    @GetMapping("/socios")
    public List<SocioConsulta> consultarSocios(@RequestHeader("Authorization") String authorization,
                                                @RequestParam(required=false) Long clubId) {
        autorizar(authorization);
        if (clubId != null && !clubes.existsById(clubId)) {
            throw new IllegalArgumentException("Institución inexistente");
        }
        List<Socio> lista=clubId==null? socios.findAll() : socios.findByClubId(clubId);
        if (lista.isEmpty()) {
            return List.of();
        }
        // Resumen de estados históricos declarados; no representa deuda monetaria.
        // Una sola consulta agrupada en lugar de una por socio.
        Map<String, int[]> historial = historialPorSocio(clubId);
        return lista.stream().map(s -> {
            int[] conteo = historial.getOrDefault(clave(s.getClub().getId(), s.getId()), new int[] {0, 0});
            return new SocioConsulta(s.getId(),s.getClub().getId(),s.getNombre(),s.getApellido(),
                    s.getDni(),s.getNumeroSocio(),s.getEstado(),s.getTelefono(),s.getEmail(),
                    s.getDireccion(),s.getFechaNacimiento(),s.getFechaAlta(),conteo[0],conteo[1]);
        }).toList();
    }

    /** Clave club+socio -> [meses pagados, meses pendientes] del historial importado. */
    private Map<String, int[]> historialPorSocio(Long clubId) {
        String sql = "SELECT club_id, socio_id, estado, COUNT(*) cantidad FROM historial_cuota_importada "
                + (clubId == null ? "" : "WHERE club_id=? ")
                + "GROUP BY club_id, socio_id, estado";
        List<Map<String, Object>> filas = clubId == null ? jdbc.queryForList(sql) : jdbc.queryForList(sql, clubId);
        Map<String, int[]> resultado = new HashMap<>();
        for (Map<String, Object> fila : filas) {
            int[] conteo = resultado.computeIfAbsent(
                    clave(numero(fila.get("club_id")), numero(fila.get("socio_id"))), k -> new int[] {0, 0});
            int cantidad = (int) numero(fila.get("cantidad"));
            if ("PAGADO".equals(fila.get("estado"))) conteo[0] += cantidad;
            if ("PENDIENTE".equals(fila.get("estado"))) conteo[1] += cantidad;
        }
        return resultado;
    }

    private static String clave(long clubId, long socioId) {
        return clubId + ":" + socioId;
    }

    private static long numero(Object valor) {
        return valor == null ? 0 : ((Number) valor).longValue();
    }
}
