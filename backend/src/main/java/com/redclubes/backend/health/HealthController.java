package com.redclubes.backend.health;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.availability.ApplicationAvailability;
import org.springframework.boot.availability.ReadinessState;
import org.springframework.dao.DataAccessException;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.Map;

@RestController
public class HealthController {
    private static final Logger LOGGER = LoggerFactory.getLogger(HealthController.class);
    private final JdbcTemplate jdbcTemplate;
    private final ApplicationAvailability applicationAvailability;

    public HealthController(JdbcTemplate jdbcTemplate, ApplicationAvailability applicationAvailability) {
        this.jdbcTemplate = jdbcTemplate;
        this.applicationAvailability = applicationAvailability;
    }

    @GetMapping("/api/health")
    public ResponseEntity<Map<String, String>> health() {
        // Tomcat acepta conexiones antes de que corran los CommandLineRunner (bootstrap del
        // superusuario, datos demo). Spring pasa a ACCEPTING_TRAFFIC recien cuando terminaron,
        // y vuelve a REFUSING_TRAFFIC al iniciar el apagado.
        if (applicationAvailability.getReadinessState() != ReadinessState.ACCEPTING_TRAFFIC) {
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("status", "OUT_OF_SERVICE"));
        }
        try {
            Integer databaseCheck = jdbcTemplate.queryForObject("SELECT 1", Integer.class);
            if (!Integer.valueOf(1).equals(databaseCheck)) {
                return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                        .body(Map.of("status", "DOWN"));
            }
            return ResponseEntity.ok(Map.of("status", "UP"));
        } catch (DataAccessException exception) {
            LOGGER.warn("Health check de base de datos no disponible");
            return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                    .body(Map.of("status", "DOWN"));
        }
    }
}
