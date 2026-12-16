package com.redclubes.backend.usuarios;

import org.flywaydb.core.Flyway;
import org.junit.jupiter.api.Test;
import java.sql.DriverManager;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class AccesoUsuarioCorreoMigrationTests {
    @Test void v15AsignaAdminSinCambiarContrasenaEstadoNiDni() throws Exception {
        String url="jdbc:h2:mem:migracion_acceso;MODE=MySQL;DB_CLOSE_DELAY=-1;DATABASE_TO_LOWER=TRUE";
        Flyway.configure().dataSource(url,"sa", "").placeholders(Map.of("logo_type","CLOB"))
                .target("14").load().migrate();
        try(var cn=DriverManager.getConnection(url,"sa", "");var sql=cn.createStatement()) {
            for(int i=1;i<=3;i++) sql.execute("INSERT INTO usuario(id,dni,nombre,apellido,rol,estado,password_hash,debe_cambiar_password) VALUES("
                    +i+",'9900000"+i+"','Administrador','Prueba','SUPERUSUARIO','"+(i==1?"INACTIVO":"ACTIVO")+"','hash-preservado',FALSE)");
        }
        Flyway.configure().dataSource(url,"sa", "").placeholders(Map.of("logo_type","CLOB")).load().migrate();
        try(var cn=DriverManager.getConnection(url,"sa", "");var sql=cn.createStatement();
            var rows=sql.executeQuery("SELECT id,dni,username,email,password_hash,estado FROM usuario ORDER BY id")) {
            for(int i=1;i<=3;i++) {
                assertTrue(rows.next());
                assertEquals("9900000"+i,rows.getString("dni"));
                assertEquals(i==2?"admin":"usuario-"+i,rows.getString("username"));
                assertNull(rows.getString("email"));
                assertEquals("hash-preservado",rows.getString("password_hash"));
                assertEquals(i==1?"INACTIVO":"ACTIVO",rows.getString("estado"));
            }
        }
    }
}
