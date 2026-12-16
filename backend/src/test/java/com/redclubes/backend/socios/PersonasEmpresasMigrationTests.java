package com.redclubes.backend.socios;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class PersonasEmpresasMigrationTests {
    @Test void v14ConservaDatosDeSociosExistentes() throws Exception {
        String url = "jdbc:h2:mem:migracion_personas;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE";
        Flyway.configure().dataSource(url,"sa", "").placeholders(Map.of("logo_type","CLOB"))
                .target("13").load().migrate();
        try(var cn=DriverManager.getConnection(url,"sa", "");var sql=cn.createStatement()) {
            sql.execute("INSERT INTO club(id,nombre,direccion,estado) VALUES(1,'Club de prueba','Calle 1','ACTIVO')");
            sql.execute("INSERT INTO socio(id,nombre,apellido,dni,estado,club_id,numero_socio) VALUES(1,'Ana','Perez',NULL,'ACTIVO',1,24)");
        }
        Flyway.configure().dataSource(url,"sa", "").placeholders(Map.of("logo_type","CLOB")).load().migrate();
        try(var cn=DriverManager.getConnection(url,"sa", "");var sql=cn.createStatement();
            var r=sql.executeQuery("SELECT nombre,apellido,dni,numero_socio,tipo_persona,razon_social FROM socio WHERE id=1")) {
            assertTrue(r.next());
            assertEquals("Ana",r.getString(1));
            assertEquals("Perez",r.getString(2));
            assertNull(r.getString(3));
            assertEquals(24,r.getInt(4));
            assertEquals("PERSONA",r.getString(5));
            assertNull(r.getString(6));
        }
    }
}
