# Acceso con usuario o correo

Redclubes permite ingresar con **usuario o correo electrónico y la contraseña actual**. No requiere ingresar el DNI en la pantalla de acceso.

## Cuentas existentes

Flyway V15 asigna `admin` al primer superusuario activo (menor ID). Las otras cuentas reciben `usuario-<id>`. No modifica contraseñas, DNI, estados, roles, clubes o sesiones. El correo queda vacío hasta que su titular lo configure. En una instalación nueva, el bootstrap también usa `admin` y la contraseña configurada para el alta.

La pantalla Usuarios y roles muestra los identificadores asignados. Desde **Configuración → Datos personales** cada usuario puede modificar su usuario y correo de acceso. Al crear cuentas también se pueden especificar ambos. Los clientes anteriores que no informan usuario reciben uno generado automáticamente.

## Reglas

- El nombre de usuario tiene 3 a 50 caracteres, comienza con una letra y admite letras sin acentos, números, punto, guion y guion bajo.
- El correo es opcional, válido y único en toda la plataforma. Un correo vacío se conserva como NULL, por lo que puede haber varias cuentas sin correo.
- Ambos identificadores se guardan sin espacios exteriores y en minúsculas; el acceso no distingue mayúsculas. No se permite usar `@` en nombres de usuario, evitando confundirlos con correos de otra cuenta.
- Usuario y correo permanecen reservados aunque la cuenta esté inactiva. Una cuenta inactiva sigue sin poder acceder.
- Usuario, correo y DNI compatibles de una cuenta comparten el contador de intentos de acceso por dirección de cliente. Se conservan PBKDF2, errores genéricos, tokens con hash y vencimiento de sesión.

## API y despliegue

`POST /api/auth/login` recibe `identificador` y `password`. Por compatibilidad, el campo anterior `dni` sigue aceptándose como alias; los clientes existentes y los scripts operativos siguen funcionando.

`UsuarioResponse` agrega `username` y `email`. `POST /api/usuarios` permite informarlos; `PUT /api/auth/me` permite modificarlos sin cambiar la contraseña. Los clientes de perfil anteriores que omiten ambos campos conservan sus valores.

Desplegar backend con V15 y frontend juntos. La base de producción ejecuta V15 una sola vez; volver a desplegar no reasigna nombres que sus titulares hayan cambiado. El portal público de cuotas conserva su flujo propio de código por correo.
