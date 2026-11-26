# Plan: servidores MCP remotos

Objetivo: el admin registra servidores MCP remotos (HTTP) y los perfiles del agente pueden usar
sus herramientas. Hoy el panel MCP de la web es un dato fijo (`docs-index` en
`apps/web/src/lib/app-state.svelte.ts`) y el backend no sabe nada de MCP.

## Decisiones (ya tomadas, no reabrir)

- Solo transporte HTTP remoto (streamable HTTP). **Sin stdio**: no se lanzan procesos.
- Los gestiona el admin, globales. Sin allowlist de tools por servidor: entran todas las que
  anuncie el servidor.
- Las cabeceras de autenticación (por ejemplo `Authorization`) se guardan cifradas con Fernet,
  igual que `IntegrationCredential`. Nunca salen en respuestas, logs ni auditoría.
- Un servidor caído o que falla al listar tools se **omite** en el run (log sin secretos); no
  rompe el run.
- Sin evento SSE nuevo. Las llamadas a tools MCP deben salir por el mismo camino que las demás.
- Alcance fuera de este plan: UI del admin (apps/admin) y editar servidores (solo crear, listar,
  probar y borrar).

## Pasos

1. **Dependencia**. Añadir `langchain-mcp-adapters` a `apps/api/pyproject.toml` con versión
   acotada (`>=x,<y`) y `uv lock`. Leer su API en el `.venv` instalado (no de memoria) y anotar
   en `docs/deep-agent-api-notes.md` las firmas que uses: `MultiServerMCPClient`, formato de
   conexión `streamable_http`, `get_tools`, prefijo de nombres si existe.
2. **Modelo + migración**. `apps/api/app/models/mcp.py`, clase `McpServer`: `id` (uuid),
   `name` (texto único, solo `[a-z0-9_-]`, 1–40), `url` (texto), `headers_ciphertext`
   (LargeBinary nullable; JSON `{cabecera: valor}` cifrado), `is_active` (bool, default true),
   `created_by` (FK users, SET NULL), `created_at`. Registrarlo donde se registran los demás
   modelos. Una migración Alembic lineal desde la cabeza actual `d3a8f1c5e920`;
   `uv run alembic heads` debe dar una sola.
3. **Servicio**. `apps/api/app/services/mcp.py`, reutilizando el cifrado de
   `services/integrations.py`:
   - `validate_url(url)`: solo `http`/`https` con host; si no, `ValueError`.
   - `create_server`, `list_servers`, `delete_server`.
   - `load_mcp_tools(db, names) -> list[BaseTool]`: para los servidores activos cuyo `name` esté
     en `names`, abre `MultiServerMCPClient` y devuelve sus tools. Prefija cada tool con
     `<servidor>_` si hace falta para que no choquen entre servidores ni con las propias
     (`web_search`, `search_team_docs`, ...). Cada servidor que falle se omite y se loguea
     `name` y tipo de error, nunca cabeceras.
   - `test_server(server) -> (ok, mensaje, n_tools)`.
4. **Rutas admin**. `apps/api/app/api/routes/mcp_admin.py`, prefijo `/admin/mcp/servers`,
   `dependencies=[Depends(require_admin)]`, copiando el patrón de `integrations_admin.py`:
   `GET` (lista: id, name, url, is_active, created_at, `has_headers`), `POST` (crea),
   `DELETE /{id}`, `POST /{id}/test`. Cada mutación pide `check_csrf` y escribe `write_audit`
   (`mcp.server_created`, `mcp.server_deleted`, `mcp.server_tested`); en `data` van name, url e
   ok, **nunca** las cabeceras. Esquemas en `app/schemas/mcp.py`. Registrar el router en
   `app/main.py`.
5. **Ruta pública** para la web: `GET /mcp/servers` (usuario autenticado) devuelve
   `[{id, name, connected}]` con `connected = is_active`. Sin url ni cabeceras.
6. **Perfiles**. Campo opcional `mcp_servers: list[str]` en `config` (por defecto `[]` en los tres
   modos de `DEFAULT_PROFILES`). Comprobar que el esquema de validación de perfiles del admin
   acepta la clave nueva y rechaza que no sea lista de textos.
7. **Executor**. En `apps/api/app/agent/executor.py`, antes de `build_agent`, si
   `profile.config.get("mcp_servers")` no está vacío, llamar a `load_mcp_tools(db, nombres)`. Pasar el
   resultado a `build_agent(..., mcp_tools=...)`. En `profiles.py`, `build_agent` añade
   `mcp_tools` a las tools del agente **principal** (no a los subagentes). Sin `mcp_servers`, el
   comportamiento no cambia.
8. **Web**. Quitar el `docs-index` fijo de `app-state.svelte.ts`: el panel lee `GET /mcp/servers`
   (patrón de `apps/web/src/lib/api.ts`). Si falla, lista vacía. Tipos en `packages/core` si hace
   falta. Respetar `no-raw-text` (textos por i18n, en `en.ts` y `es.ts`) y mantener
   `VITE_ASSISTANT=mock` funcionando (en mock, lista vacía o un servidor de muestra en el mock).
9. **Comprobaciones** (las tuyas, sin pytest): `npm run typecheck`, `npm run lint`,
   `npm test -w @sofee/web`, `uv run alembic heads`, `uv run ruff check` si el repo lo usa.

## Reglas para quien implemente

- Sigue `CLAUDE.md` del repo. Sin commit ni push.
- **No escribas tests** y **no ejecutes `pytest`**: los escribe y los corre quien te revisa (nunca
  dos pytest a la vez sobre `sofee_test`).
- No inventes firmas de `langchain-mcp-adapters`: léelas en `.venv`.
- El cambio más pequeño que cumpla cada paso; sin abstracciones ni opciones que el plan no pide.
- Al terminar, informa: archivos tocados, qué comprobaste de verdad, qué no pudiste probar y
  cualquier desvío del plan.
