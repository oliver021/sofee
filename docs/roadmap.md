# Sofee — Roadmap

Trabajo anotado y todavía sin empezar, en orden de prioridad. Cada punto se marca solo cuando está
implementado, testeado y revisado en el navegador.

## 1. Identidad visual y acabado profesional (primero)

Mantener las seis paletas seleccionables (`nocturne`, `overprint`, `tidepool`, `coffee`, `terminal`,
`navy`) y subir el nivel de todo lo que hay alrededor.

- [ ] **Identidad que no dependa del color.** Una firma fija que se vea igual en todas las paletas:
      un mismo motivo gráfico, el orbe del cuadro de escritura convertido en marca y un punteado de
      fondo que reaccione cuando Sofee está pensando.
- [ ] **Tipografía con carácter.** Una display propia para títulos y encabezados de las respuestas, y
      una escala más contrastada (titulares grandes, cuerpo sobrio). Hoy todo se ve del mismo peso.
- [ ] **Respuestas como documento, no como burbuja.** Componentes propios para fuentes, citas, pasos
      y comparaciones: tarjetas de fuente, callouts y tablas con estilo editorial.
- [ ] **Tokens semánticos por paleta.** Añadir a `packages/tokens` superficie elevada, acento
      secundario, glow y textura, para que cada paleta tenga profundidad (capas, bordes con luz) y
      no solo un cambio de tono.
- [ ] **Movimiento con intención.** Un único lenguaje de transiciones (entrada de paneles, streaming
      de texto, estados de carga) con una curva común. Hoy cada componente anima a su manera.
- [ ] **Estados con personalidad.** Errores, vacíos y carga con ilustración o motivo propio, en vez de
      una caja roja genérica.
- [ ] **Calibrar las paletas actuales.** Revisar los seis juegos de color hacia una selección más
      elegante: contraste AA verificado, acentos menos saturados y neutros con temperatura coherente.
- [ ] **Paleta nueva: Coffee with soft purple.** Base cálida de café con acento lila suave. Es una
      séptima paleta, distinta de `coffee`: hay que añadirla a `PaletteId`
      (`packages/tokens/src/types.ts`), a `palettes.ts`, al selector de Settings y a las claves i18n
      en `en.ts` y `es.ts`.

## 2. Adaptador nativo de Anthropic

`ProviderKind` (`apps/api/app/models/provider.py`) tiene ya `anthropic`, además de `vercel_gateway`,
`deepinfra`, `nvidia_nim` y `openai_compatible`.

- [x] Añadir el kind `anthropic` con su modelo de chat (comprobar la firma de la integración
      LangChain/deepagents en el `.venv` y anotarla en `docs/deep-agent-api-notes.md`), la
      migración del enum y el alta en el admin. (Hecho: kind, `ChatAnthropic`, adaptador
      `GET /v1/models`, prueba de herramientas, migración `8a1d5f3e7b92`, admin y tests sin red.)
- [x] Enlazar los modelos Claude al catálogo de dev. (Hecho en la BD de dev: la entrada `pro`, la que
      usa la web por defecto, apunta a `claude-sonnet-5-5`; `pro-haiku` apunta a `claude-haiku-5-5`.)
- [x] La clave de la plataforma ya está disponible en local, fuera del repo. Se carga desde el admin
      y se guarda cifrada con Fernet; nunca va en código, logs ni respuestas. (Hecho: provider
      "Anthropic (dev)"; los dos modelos pasan la prueba real de herramientas y la web responde.)
- [ ] El modelo de subagentes (`subagent_model` en `profiles.py`) aún no se resuelve desde el
      catálogo, así que Haiku no se usa como modelo barato de los workers.

## 3. Notebook: cuaderno persistente entre chats

Spec completa en [`docs/notebook-spec.md`](./notebook-spec.md): Notebook con fuentes, notas y un
ledger de aportes por chat y fecha; drawer izquierdo de primera clase (flotante, anclado sin cambiar
el ancho de la columna, hoja en móvil); la UI por defecto queda como hoy y la zona derecha, sin
definir.

- [ ] Cerrar las decisiones abiertas D1–D5 de la spec.
- [ ] Fases N1–N6 de la spec.
