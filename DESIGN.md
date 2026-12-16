# Red Clubes · sistema de diseño

La app toma los colores del logo: coral, ámbar, turquesa y azul marino. El azul marino da la estructura, el turquesa marca las acciones y el coral queda para la marca. Las variables viven en `frontend/src/styles.css`: las pantallas usan los nombres, nunca valores sueltos.

Propuesta visual de referencia (mockups): https://claude.ai/artifact/R5KSRzqMDYiEvGDy1L34tF

## Color

| Variable | Valor | Para qué |
| --- | --- | --- |
| `--color-ink` | `#14213d` | Menú lateral, barra inferior del celular, bloques destacados. También el texto principal (`--color-text`). |
| `--color-ink-raised` | `#1d2c4d` | Hover y cajas dentro del menú azul. |
| `--color-ink-line` | `#2b3b5e` | Bordes sobre azul. |
| `--color-ink-text` | `#c9d1e0` | Texto sobre azul. |
| `--color-ink-muted` | `#8e9ab3` | Títulos de grupo y textos secundarios sobre azul. |
| `--color-ink-accent` | `#9fe3e8` | Lo activo sobre azul (por ejemplo, la barra inferior del celular). |
| `--color-primary` | `#0b7480` | Botones principales, links, sección activa del menú. Con texto blanco da 5,5:1. |
| `--color-primary-hover` | `#09646f` | Hover de los botones principales. |
| `--color-primary-dark` | `#075a63` | Texto turquesa sobre fondo claro. |
| `--color-primary-soft` | `#e3f3f4` | Fondos suaves de acciones e íconos. |
| `--color-brand-coral` | `#e5483f` | Solo marca: logo, contadores del menú. Nunca para estados, así no se confunde con un error. |
| `--color-brand-amber` | `#f2a516` | Solo marca e ilustraciones. |
| `--color-background` | `#f5f6f8` | Fondo de la app. |
| `--color-surface` | `#ffffff` | Tarjetas y paneles. |
| `--color-surface-subtle` | `#eef0f3` | Encabezados de tabla, filas resaltadas. |
| `--color-text-muted` | `#5b6474` | Texto secundario. 5,9:1 sobre blanco. |
| `--color-border` | `#e3e6eb` | Bordes y separadores. |

**Estados.** Son más oscuros que los colores de la marca, para leerse como estado y no como decoración. Cada uno tiene su fondo suave (`-soft`), para etiquetas y avisos.

| Estado | Texto | Fondo |
| --- | --- | --- |
| Al día, guardado | `--color-success` `#1e7b4e` | `#e6f4ec` |
| Por vencer, parcial | `--color-warning` `#8a5300` | `#fff4db` |
| Vencido, error, baja | `--color-danger` `#b3261e` | `#fdecea` |
| Información | `--color-info` `#2563a8` | `#e8f0fa` |

Los estados se dicen con palabras ("Vencida hace 5 días", "Pago parcial"), no solo con color.

## Tipografía

- **Outfit** (`--font-display`): títulos, nombres de sección y números grandes. Su forma redondeada acompaña al logo.
- **Inter** (`--font-interface`): todo lo demás. Los números usan cifras de ancho fijo (`tabular-nums`) para que las columnas de montos queden alineadas.
- Ambas se sirven desde la app (`@fontsource-variable/*`), sin pedir nada a servicios externos.

| Uso | Tamaño | Peso |
| --- | --- | --- |
| Título de pantalla | 34 px, interlineado 1,15 | 600 |
| Título de tarjeta | 18 px | 600 |
| Número de indicador | 32 px | 600 |
| Texto | 14–15 px | 400 |
| Texto secundario | 13 px | 400–500 |
| Etiqueta de grupo del menú | 11 px, mayúsculas, espaciado 0,08 em | 600 |

## Espacio y forma

- Escala de 4 px. Separación entre bloques: 20–24 px. Relleno de tarjeta: 22–24 px.
- Radios: 8 px (controles chicos), 10 px (botones y campos), 14 px (tarjetas), 99 px (etiquetas).
- Sombras casi nulas: las tarjetas se separan del fondo con borde, no con sombra.
- Todo lo que se toca mide al menos 44 px de alto.

## Componentes

- **Menú lateral:** fondo `--color-ink`. Los ítems se agrupan por tarea: Hoy, Personas, Actividades, Dinero y Administración. El activo va en turquesa con texto blanco.
- **Botón principal:** fondo `--color-primary`, texto blanco. Uno solo por zona.
- **Botón secundario:** fondo blanco, borde `#d5dae1`, texto `--color-text`.
- **Botón de peligro:** texto `--color-danger` sobre blanco; relleno rojo solo para la acción que se confirma.
- **Etiqueta de estado:** fondo `-soft`, texto del estado, 12 px, peso 600, radio 99 px.
- **Tabla:** encabezado en mayúsculas de 12 px sobre `#fafbfc`, filas de 12 px de relleno vertical, separadores de 1 px. La primera columna junta nombre y dato secundario (DNI, edad) en dos líneas, para no necesitar scroll horizontal.

## Íconos e imágenes

- Íconos de Lucide, de trazo (1,8 px), del color del texto. Nunca emojis.
- Las iniciales de cada persona van en un círculo, con fondos suaves de la marca.

## Qué evitar

- Degradados decorativos, verdes del diseño anterior y tarjetas todas iguales.
- El coral como color de estado.
- Indicadores que no llevan a ninguna acción: cada número importante tiene que tener un "Ver", "Cobrar" o "Revisar" al lado.
