-- Los identificadores nuevos no alteran DNI, contraseña, permisos ni sesiones.
ALTER TABLE usuario ADD COLUMN username VARCHAR(50) NULL;
ALTER TABLE usuario ADD COLUMN email VARCHAR(254) NULL;
UPDATE usuario SET username = CONCAT('usuario-', id);
-- El primer superusuario activo conserva la cuenta y pasa a ingresar como admin.
-- La subconsulta agregada evita actualizar y leer la misma tabla directamente en MySQL.
UPDATE usuario SET username = 'admin'
WHERE id = (SELECT candidato.id FROM
    (SELECT MIN(id) AS id FROM usuario WHERE rol = 'SUPERUSUARIO' AND estado = 'ACTIVO') candidato);
ALTER TABLE usuario ADD CONSTRAINT uk_usuario_username UNIQUE (username);
ALTER TABLE usuario ADD CONSTRAINT uk_usuario_email UNIQUE (email);
