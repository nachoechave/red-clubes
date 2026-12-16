# Recuperar acceso desde la página

El ingreso ofrece **Olvidé mi contraseña**. Admite usuario o correo; envía un enlace al correo registrado en `usuario.email`. El correo del padrón de socios es independiente. No se ofrece SMS: requiere contratar/configurar un proveedor y verificar teléfonos de las cuentas administrativas.

## Activar en Easypanel

1. Integrar esta versión y desplegar backend y frontend. Flyway aplica V16 automáticamente.
2. En el backend configurar `RECOVERY_PUBLIC_URL=https://clubesensenada.com.ar` (URL pública del frontend, sin `/login`), `RECOVERY_MAIL_FROM` con un remitente autorizado y las variables SMTP existentes: `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_AUTH`, `SMTP_STARTTLS`, `SMTP_STARTTLS_REQUIRED`. Para SMTP con STARTTLS usar el puerto indicado por el proveedor (habitualmente 587) y las tres opciones de autenticación/TLS en `true`. Cargar las credenciales únicamente en Easypanel.
3. Si admin todavía no tiene correo y no puede ingresar, configurar **juntas** `RECOVERY_ADMIN_DNI` (DNI real de la cuenta existente) y `RECOVERY_ADMIN_EMAIL` (correo controlado por su titular). Reiniciar backend: se asocia únicamente a admin superusuario activo y no se sobrescribe un correo distinto. No se crea una cuenta ni se cambia su contraseña. Quitar ambas variables después de la asociación. Para una cuenta nueva, completar primero el bootstrap inicial y después realizar esta asociación.
4. Desde la página elegir **Olvidé mi contraseña**, ingresar `admin`, abrir el correo y elegir una contraseña nueva entre 8 y 80 caracteres. Ingresar normalmente con `admin` y esa contraseña.

`BOOTSTRAP_SUPERUSER_PASSWORD` no restablece cuentas existentes. Después del alta inicial mantener `BOOTSTRAP_SUPERUSER_ENABLED=false` y quitar su contraseña del entorno. El usuario no necesita compartir su nueva contraseña ni el enlace con soporte.

## Comportamiento y límites

- Enlaces aleatorios de 256 bits, válidos 15 minutos y de un solo uso; en base de datos se guarda solo su hash. Una nueva solicitud invalida la anterior. Cambiar el correo o la contraseña también invalida los enlaces pendientes.
- El enlace usa un fragmento que el frontend retira del historial antes de navegar. La URL se construye con configuración del servidor y no con Host o cabeceras de la solicitud. No habilitar logs de cuerpos HTTP ni capturar enlaces en analítica.
- La respuesta de solicitud es la misma para cuentas inexistentes, inactivas, sin correo o limitadas. Máximo 3 solicitudes por cuenta y 20 por IP en 15 minutos; confirmaciones limitadas por IP. Estos contadores son locales a cada instancia y se reinician con el proceso. Para varias réplicas agregar límites compartidos en el proxy/servicio.
- La contraseña solo cambia al confirmar. Se revocan todas las sesiones de esa cuenta y se registra auditoría sin credenciales. El bloqueo de usuario serializa confirmaciones y creación de sesiones.
- Sin `RECOVERY_PUBLIC_URL` no se envía correo. Un error SMTP no revela datos al visitante y queda un aviso sin secretos en el log. Si no llega el correo, revisar SMTP, remitente autorizado y spam. No se cambia la contraseña ante una falla de entrega.
- En el perfil autenticado cada titular puede mantener su correo. Un correo de perfil solo se puede modificar autenticado; no se aceptan destinos de recuperación suministrados por visitantes anónimos.

## Verificación

Las pruebas usan cuentas ficticias y un emisor simulado, sin enviar correo real. Cubren uso único concurrente, vencimiento, invalidación por cambios de credenciales, revocación de sesiones, login posterior, respuestas genéricas, límites y formulario. Validar la entrega SMTP con una solicitud del titular una vez desplegado.
