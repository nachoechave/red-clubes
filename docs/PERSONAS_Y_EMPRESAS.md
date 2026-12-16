# Personas y empresas en el padrón

La ficha y el CSV de socios admiten dos tipos:

| Tipo | Identidad | Límites |
| --- | --- | --- |
| `PERSONA` | `nombre` y/o `apellido` | Al menos uno informado. Cada dato conocido tiene entre 2 y 50 caracteres. |
| `EMPRESA` | `razonSocial` en API, `razon_social` en CSV | Razón social obligatoria de 2 a 200 caracteres. No se inventa un apellido. |

El tipo se llama `tipoPersona` en la API y `tipo_persona` en CSV. Si se omite, se interpreta como `PERSONA` para mantener compatibilidad con los clientes y archivos existentes. La razón social solamente se admite para empresas. Al guardar una empresa, se vacían nombre, apellido y fecha de nacimiento; al convertirla en persona, se elimina la razón social. El DNI sigue siendo opcional en el alta y en **Importar socios por CSV**; no debe usarse para cargar un CUIT.

Para padrones incompletos se conserva el dato conocido de una persona, dejando vacío el faltante. No debe clasificarse una persona como empresa solamente por carecer de nombre o apellido.

## Importación

La plantilla descargable incluye las columnas nuevas y ejemplos ficticios de ambos tipos. Mantener las columnas `nombre` y `apellido` en el encabezado, aunque sus celdas estén vacías en empresas. El lector admite UTF-8 con BOM, separadores coma o punto y coma, comillas escapadas y delimitadores dentro de campos entrecomillados. Una fila inválida impide toda la carga.

```csv
tipo_persona;razon_social;nombre;apellido;dni;numero_socio;direccion;estado
PERSONA;;Ana;Perez;;101;Calle de ejemplo 123;ACTIVO
EMPRESA;Empresa de ejemplo S.A.;;;;102;Calle de ejemplo 456;ACTIVO
PERSONA;;;Gomez;;103;;ACTIVO
```

Los números de socio informados se conservan. Un DNI o número ya registrado en la institución bloquea el archivo; esta carga inicial no debe repetirse sobre un padrón ya importado.

La importación **integral de cuotas históricas** admite las mismas identidades, pero mantiene el DNI obligatorio para vincular e identificar las declaraciones históricas. Para un padrón sin DNI debe usarse la importación simple de socios.

## Persistencia y despliegue

Flyway V14 agrega `tipo_persona` (por defecto `PERSONA`) y `razon_social` a los socios existentes, sin reclasificarlos automáticamente. Nombre y apellido siguen siendo cadenas no nulas; en empresas quedan vacíos en la base. `getNombre()` y la respuesta de compatibilidad devuelven la razón social en empresas para que cuotas, reportes, recibos y pantallas previas sigan mostrando una denominación. La razón social se almacena una sola vez.

Desplegar backend con V14 y frontend antes de importar archivos con `EMPRESA`. Validar la migración y el flujo en el entorno previo habitual.

## Verificación local de un padrón privado

Las pruebas usan datos ficticios. Opcionalmente, un archivo fuera del repositorio puede verificarse con `bash ./mvnw test -Dverificar.padron=/ruta/absoluta/padron.csv` desde `backend`. La prueba importa y recarga todas las filas en H2 aislado con Flyway y rollback; no carga datos en producción ni incorpora el padrón a Git.
