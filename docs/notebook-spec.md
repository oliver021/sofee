# Spec: Notebook — un cuaderno que sobrevive a los chats

Estado: **propuesta**, sin implementar. Referencia visual de partida: NotebookLM (fuentes a la
izquierda, conversación al centro, "Studio" a la derecha). Esto **no** es una copia: Sofee ya tiene
su propia composición (`docs/ux-foundations.md` §2) y esta spec la conserva por defecto.

## 1. La idea en una frase

Un **Notebook** es un cuaderno de investigación que vive por encima de los chats: reúne fuentes y
notas, se puede abrir desde cualquier chat o sesión, y lleva un **registro (ledger)** de cada aporte:
qué se añadió, quién lo hizo (la persona o el agente), en qué chat y cuándo.

En NotebookLM el cuaderno *es* el contenedor del chat. En Sofee es al revés: los chats son
efímeros y numerosos, y el Notebook es lo que **dura y se transporta** entre ellos.

## 2. Qué hay hoy y qué hueco cubre

| Hoy                                                                                  | Problema                                                         |
| ------------------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Proyectos solo en cliente (`projects` en `apps/web/src/lib/app-state.svelte.ts`)     | No persisten en servidor ni viajan entre dispositivos.           |
| Notas del agente en el store, namespace `(thread_id, "notes")` (`app/agent/backends.py`) | Mueren con el chat; otro chat no las ve.                     |
| Adjuntos por mensaje (`messages.attachment_ids`, `storage_objects`)                   | Una fuente subida en un chat no está disponible en el siguiente. |
| Base de conocimiento global (`kb_documents`)                                          | Es del equipo, la gestiona el admin; no es personal ni por tema. |

El Notebook es la capa intermedia: **personal y por tema**, más duradera que un chat y más
pequeña que la KB.

## 3. Conceptos

| Concepto           | Qué es                                                                                                                                   |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| **Notebook**       | Contenedor con nombre, dueño, fuentes, notas y ledger. Sustituye a los *proyectos* de cliente (ver decisión D1).                          |
| **Fuente**         | Algo que se lee: archivo subido, URL, documento de la KB referenciado, o una respuesta del asistente promovida a fuente.                  |
| **Nota**           | Texto propio, escrito por la persona o por el agente. Tiene revisiones.                                                                   |
| **Aporte**         | Cada cambio en el Notebook. Se registra como una entrada del ledger.                                                                     |
| **Entrada (ledger)** | Fila inmutable: tipo, actor, chat de origen, mensaje/run de origen, fecha, y una instantánea mínima de lo aportado.                    |
| **Selección**      | Qué fuentes del Notebook usa **este** chat (las casillas de la lista). Es por chat, no del Notebook.                                      |

### 3.1 El ledger

Es el corazón del concepto y lo que lo distingue de una carpeta.

- **Solo se añade.** Nada se edita ni se borra en el ledger. Revisar una nota crea una entrada
  `note_revised`; quitar una fuente crea `source_removed` (lápida), y la fuente deja de usarse, pero
  su historia sigue visible.
- **Tipos de entrada:** `notebook_created`, `source_added`, `source_removed`, `source_renamed`,
  `note_created`, `note_revised`, `note_removed`, `promoted_from_chat` (una respuesta o cita
  convertida en fuente o nota), `chat_linked`, `chat_unlinked`, `imported`.
- **Actor:** `user` o `agent`. Si es el agente, la entrada guarda `run_id` y el modelo, para saber
  qué run escribió qué.
- **Origen:** `thread_id` y `message_id` cuando el aporte nació en un chat. Si ese chat se borra, la
  entrada se conserva y muestra *Chat eliminado* con la fecha. El Notebook no depende de sus chats.
- **Vistas:** por fecha (por defecto, agrupado por día), por chat (qué aportó cada conversación) y por
  tipo/actor (por ejemplo, "todo lo que escribió el agente").

### 3.2 Portabilidad y duración

- **Entre chats:** un chat tiene como mucho **un Notebook activo**; un Notebook tiene muchos chats. Se
  puede vincular un chat existente o empezar un chat nuevo *desde* el Notebook.
- **Entre sesiones y dispositivos:** todo vive en servidor; el estado del drawer (abierto, anclado,
  ancho) es preferencia de dispositivo.
- **Fork y sidechat** (ver `docs/turn-actions-plan.md` cuando exista): un fork hereda el Notebook del
  chat original y su selección de fuentes; un sidechat usa el mismo Notebook y sus aportes quedan
  registrados con el `thread_id` del sidechat.
- **Exportar / importar:** un paquete `.zip` con `notebook.json` (metadatos y ledger completo),
  `notes/*.md` (última revisión de cada nota) y `sources/` (archivos propios; las URL y las fuentes de
  la KB van como referencias). Importar crea un Notebook nuevo con una entrada `imported` y conserva
  las fechas originales del ledger como dato, no como fecha de la entrada nueva.
- **Chat temporal:** no puede escribir en un Notebook (sería perder la regla de "nunca se escribe en
  el historial"). Puede leerlo.

## 4. Layout

### 4.1 Principio

Por defecto **la UI se ve exactamente como hoy**: canvas a todo el ancho, clúster de navegación
arriba a la izquierda, clúster de contexto arriba a la derecha (solo en chat), composer Orbit
abajo. El Notebook entra como un **drawer de primera clase** a la izquierda, que la persona abre
cuando lo necesita. La zona derecha queda **reservada y sin definir** (§4.6).

"De primera clase" quiere decir:

- Tiene su propio botón permanente, no vive dentro de un menú.
- Tiene estado propio que se recuerda (cerrado / flotante / anclado, y ancho).
- Tiene atajo de teclado, foco gestionado y versión móvil propia.
- No es un panel de contexto más: no compite con Tool calls, MCP o Adjuntos ni se cierra al abrir
  uno de ellos.

### 4.2 Por defecto: drawer cerrado (la UI actual)

```
┌────────────────────────────────────────────────────────────────────┐
│ ┌────────────┐                                              ┌───┐  │
│ │ ▥ ＋ ▤ ⬓ ⋮ │  ← nuevo botón ▥ Notebook al inicio           │ ⚒ │  │
│ └────────────┘                                              │ ⬡ │  │
│                                                             │ 📎│  │
│                     conversación (columna fija)             │ ⋮ │  │
│                                                             └───┘  │
│                                                                    │
│                   ╭──────────────────────╮                         │
│                   │  composer · 📓 Notebook │  ← chip del Notebook activo
│                   ╰──────────────────────╯                         │
└────────────────────────────────────────────────────────────────────┘
```

Únicos cambios visibles con el drawer cerrado:

1. Un botón **Notebook** (▥) como primer elemento del clúster de navegación.
2. Si el chat tiene Notebook activo, un **chip** discreto en el composer con su nombre y el número de
   fuentes seleccionadas ("Compiladores · 12 fuentes"). Clic → abre el drawer.

### 4.3 Drawer flotante (overlay)

Es el modo por defecto al abrir, y el único posible cuando no cabe anclado.

```
┌────────────────────────────────────────────────────────────────────┐
│╭──────────────────────╮                                     ┌───┐  │
││ Compiladores      ⌄ ⇤│                                     │ ⚒ │  │
││ [+ Fuente] [+ Nota]  │                                     │ ⬡ │  │
││ ⌕ Buscar en notebook │        conversación                 │ 📎│  │
││ Fuentes·Notas·Registro│       (no se mueve)                └───┘  │
││ ☑ C2 The JIT …  🗨 3d │                                            │
││ ☑ Sea of Nodes  🗨 hoy│                                            │
││ ☐ VLIW tech…   🗨 2sem│                                            │
││ …                    │     ╭──────────────────────╮               │
│╰──────────────────────╯     │       composer       │               │
└────────────────────────────────────────────────────────────────────┘
```

- Flota sobre el canvas con la elevación de nivel 2 (`docs/design-system.md` §8). **No empuja** la
  conversación: cumple §2.4 de ux-foundations sin excepción.
- Clic fuera **no** lo cierra (a diferencia de los otros overlays), porque se trabaja con él abierto
  mientras se lee. Se cierra con su botón, con el atajo o con `Esc` si el foco está dentro.
- El clúster de navegación queda tapado mientras está abierto; el botón ⇤ del propio drawer lo
  sustituye.

### 4.4 Drawer anclado (docked)

Se ofrece solo si hay sitio de verdad. La regla que lo hace compatible con "los overlays nunca
empujan":

> **El ancho de la columna de conversación no cambia nunca.** Anclar el drawer solo puede consumir
> margen vacío del canvas. Si no hay margen suficiente, el botón de anclar no aparece y el drawer
> se queda flotante.

Condición: `ancho del viewport ≥ ancho del drawer + ancho máximo de la columna + 2 × gutter`.
Cuando se cumple, la columna se **desplaza** a la derecha pero conserva su ancho, así que las alturas
de los mensajes en caché siguen siendo válidas y la posición de lectura no se pierde (§3 de
ux-foundations). El desplazamiento se anima con la curva común y respeta *reduced motion*.

```
┌──────────────────────┬─────────────────────────────────────────────┐
│ Compiladores    ⌄  ⇤ │ ┌──────────┐                         ┌───┐  │
│ [+ Fuente] [+ Nota]  │ │ ＋ ▤ ⬓ ⋮ │                         │ ⚒ │  │
│ ⌕ Buscar             │ └──────────┘                         │ ⬡ │  │
│ Fuentes·Notas·Registro│                                     │ 📎│  │
│ ▾ Hoy                │        conversación                  └───┘  │
│   ☑ Sea of Nodes 🗨   │        (mismo ancho, desplazada)            │
│   ✎ Nota: Lattices 🤖 │                                            │
│ ▾ 11 nov             │                                            │
│   ☑ C2 The JIT … 🗨   │       ╭──────────────────────╮             │
│                      │       │       composer       │             │
└──────────────────────┴─────────────────────────────────────────────┘
```

- Al anclar, el clúster de navegación se recoloca en la esquina superior izquierda **del canvas**,
  junto al borde del drawer.
- Si el viewport se estrecha por debajo de la condición, el drawer pasa a flotante sin cerrarse, y
  vuelve a anclarse solo si la persona lo había anclado.
- Ancho redimensionable con un asa: mínimo 280 px, máximo 440 px, por defecto 320 px. El asa
  también funciona con teclado (flechas) y anuncia el ancho.

### 4.5 Móvil (< 900 px)

- El drawer es una **hoja a pantalla completa** que entra desde la izquierda, con su propio botón de
  volver. No hay modo anclado.
- El chip del composer sigue siendo el acceso rápido.
- Gesto opcional: deslizar desde el borde izquierdo lo abre (sin bloquear el gesto de "atrás" del
  sistema; si hay conflicto, gana el sistema).

### 4.6 Zona derecha: reservada, sin definir

La equivalente a "Studio" de NotebookLM **no se define en esta spec**. Lo único que se fija es el
contrato para no cerrarle la puerta:

- El clúster de contexto actual sigue donde está y como está.
- El canvas debe poder alojar en el futuro un segundo drawer, simétrico, a la derecha, con las
  mismas reglas de §4.4 (la columna no cambia de ancho; solo se ancla si sobra margen).
- La regla de ancho debe calcularse sobre "drawers anclados" en plural, no sobre "el drawer
  izquierdo", para que añadir el derecho no exija reescribirla.

## 5. Contenido del drawer

Cabecera:

- Nombre del Notebook con selector (⌄) para cambiar de Notebook o crear uno.
- Acciones: **Añadir fuente** (archivo, URL, documento de la KB) y **Nueva nota**.
- Búsqueda dentro del Notebook (título y texto de fuentes y notas).
- Botones de anclar/desanclar y cerrar.

Tres pestañas:

| Pestaña      | Qué muestra                                                                                                                   |
| ------------ | ----------------------------------------------------------------------------------------------------------------------------- |
| **Fuentes**  | Lista con casilla de selección **para este chat**, icono por tipo, título, y origen (chip del chat + fecha relativa). "Seleccionar todo". Fuentes que fallaron al procesarse, marcadas con estado de error y acción de reintentar. |
| **Notas**    | Notas con autor (persona / agente), última revisión y chat de origen. Abrir una nota la muestra en el propio drawer, editable; cada guardado es una revisión. |
| **Registro** | El ledger. Agrupado por día; filtros por chat, por tipo y por actor. Cada entrada enlaza a su chat y mensaje de origen. |

Cada fila tiene menú propio: abrir, renombrar, quitar (crea lápida), ir al chat de origen y, en
fuentes, "usar solo esta" para este chat.

## 6. Cómo entra y sale información desde el chat

- **Guardar en el Notebook** como acción de turno (encaja con las acciones de turno de la fase 2:
  copy, unwind, fork, sidechat): una respuesta del asistente se guarda como nota o como fuente; una
  cita, como fuente. Crea `promoted_from_chat` con el mensaje de origen.
- **Soltar archivos** sobre el drawer los añade como fuentes del Notebook, no como adjuntos del
  mensaje. Sobre el composer siguen siendo adjuntos, con la opción "guardar también en el Notebook".
- **Citas:** si una cita apunta a una fuente del Notebook, al abrirla se muestra en el drawer, no en el
  panel de Adjuntos (§4.5 de ux-foundations se amplía con este caso).
- **El agente:** ve las fuentes seleccionadas y las notas del Notebook activo (§7.2). Si escribe una
  nota, el drawer la muestra en vivo y el ledger registra el aporte con actor `agent`.

## 7. Backend

### 7.1 Modelo de datos (una migración, lineal desde la cabeza vigente)

| Tabla                    | Campos clave                                                                                                   |
| ------------------------ | -------------------------------------------------------------------------------------------------------------- |
| `notebooks`              | `id`, `owner_id`, `name`, `created_at`, `updated_at`, `archived_at`                                            |
| `notebook_sources`       | `id`, `notebook_id`, `kind` (`file`/`url`/`kb`/`message`), `title`, `storage_object_id` o `url` o `kb_document_id` o `message_id`, `status`, `removed_at` |
| `notebook_notes`         | `id`, `notebook_id`, `title`, `current_revision_id`, `removed_at`                                              |
| `notebook_note_revisions` | `id`, `note_id`, `text`, `author` (`user`/`agent`), `run_id`, `created_at`                                    |
| `notebook_ledger`        | `id`, `notebook_id`, `seq` (orden total por notebook), `kind`, `actor`, `thread_id` (nullable, `SET NULL`), `message_id`, `run_id`, `subject_id`, `snapshot` (JSON pequeño: título, tipo), `created_at` |
| `threads.notebook_id`    | FK nullable al Notebook activo del chat                                                                         |
| `thread_source_selection` | `thread_id`, `source_id`, `selected` — la selección por chat                                                  |

- El ledger se escribe **en la misma transacción** que el cambio que registra; nunca hay cambio sin
  entrada ni entrada sin cambio.
- `UPDATE` y `DELETE` sobre `notebook_ledger` se prohíben a nivel de servicio (y, si se quiere
  blindar, con un trigger).
- Los Proyectos de cliente actuales se migran a Notebooks vacíos en el primer arranque con sesión
  (ver D1).

### 7.2 El agente

- Nuevo prefijo en el `CompositeBackend` (`app/agent/backends.py`):
  - `/notebook/sources/`: solo lectura, con las fuentes **seleccionadas** del chat.
  - `/notebook/notes/`: lectura y escritura; escribir pasa por el servicio del Notebook para que haya
    revisión y entrada de ledger con `actor=agent` y `run_id`.
- `/notes/` por hilo se conserva para borradores del agente que no deben ir al Notebook. Una nota
  del hilo se puede promover al Notebook.
- Las firmas de `StoreBackend`/`CompositeBackend` se comprueban en `.venv` y se anotan en
  `docs/deep-agent-api-notes.md`.

### 7.3 API

Todo bajo `/api/v1/notebooks`, con recursos de otro usuario respondiendo 404 y `X-CSRF-Token` en
toda mutación:

- `GET/POST /notebooks`, `GET/PATCH/DELETE /notebooks/{id}` (borrar = archivar).
- `POST /notebooks/{id}/sources`, `PATCH/DELETE /notebooks/{id}/sources/{sid}`.
- `POST /notebooks/{id}/notes`, `PUT /notebooks/{id}/notes/{nid}` (nueva revisión), `DELETE`.
- `GET /notebooks/{id}/ledger?thread_id=&kind=&actor=&before=` (paginado por `seq`).
- `PUT /threads/{tid}/notebook` (vincular/desvincular) y `PUT /threads/{tid}/sources` (selección).
- `POST /notebooks/{id}/export` y `POST /notebooks/import`.

### 7.4 Tiempo real

Un evento SSE nuevo, `notebook_entry`, cuando el agente aporta durante un run: se añade a la vez en
`app/agent/events.py` (`EVENT_TYPES`), en `packages/core/src/agent` y en `applyRunEvent`, y se
persiste en `agent_run_events` antes de difundirse, como el resto.

## 8. Frontend

- Lógica pura en `packages/core`: el reductor del ledger (agrupar por día/chat, aplicar
  `notebook_entry`), el view model del drawer y la **regla de anclaje** (una función pura
  `canDock(viewport, drawers, columnMax, gutter)` con tests).
- Componentes en `packages/ui`: `NotebookDrawer`, `SourceRow`, `NoteEditor`, `LedgerList`,
  `NotebookChip`. Solo tokens de `packages/tokens`; todo el texto por i18n, en `en.ts` y `es.ts`.
- El drawer se carga en diferido (no entra en el JS inicial) para respetar el límite de 120 kB gzip.
- Terminología (§7.3 de ux-foundations): en inglés *Notebook*, *Source*, *Note*, *Log*; en español
  *Cuaderno*, *Fuente*, *Nota*, *Registro*. Pendiente de confirmar (D2).
- Accesibilidad: el drawer es un `region` con nombre cuando está anclado y un diálogo no modal cuando
  flota; foco al abrir en la cabecera; atajo para abrir/cerrar y otro para alternar el foco entre
  drawer y composer.

## 9. Fases

| Fase   | Entregable                                                                                     |
| ------ | ---------------------------------------------------------------------------------------------- |
| **N1** | Modelo de datos, migración, servicio con ledger transaccional, API y tests.                    |
| **N2** | Drawer flotante y móvil: pestañas Fuentes y Notas, selección por chat, chip del composer.      |
| **N3** | Pestaña Registro, "Guardar en el Notebook" desde el chat, citas que abren en el drawer.        |
| **N4** | Agente: `/notebook/` en el backend virtual, evento `notebook_entry`, aportes en vivo.          |
| **N5** | Modo anclado con la regla de ancho fijo y asa de redimensionado.                               |
| **N6** | Exportar / importar.                                                                           |
| —      | Zona derecha: fuera de esta spec (§4.6).                                                       |

## 10. Decisiones abiertas

- **D1. ¿Notebook sustituye a Proyectos?** Propuesta: sí; el botón *Projects* pasa a ser la lista de
  Notebooks y desaparece el concepto duplicado. Alternativa: convivir (Proyecto agrupa chats,
  Notebook agrupa conocimiento), a costa de dos conceptos parecidos.
- **D2. Nombre en español:** *Cuaderno* o mantener *Notebook*.
- **D3. ¿Un chat puede usar varios Notebooks a la vez?** Propuesta: no (uno activo), por claridad de
  qué ve el agente y de dónde sale cada cita.
- **D4. Fuentes de la KB en un Notebook:** ¿referencia viva (cambia si el admin la edita) o copia
  congelada? Propuesta: referencia viva, con una entrada en el ledger si la KB la deshabilita.
- **D5. Lo que define el layout** (pendiente de la frase cortada del pedido: "Fundamental, que los
  layout…").
