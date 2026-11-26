"""Servidores MCP remotos en el admin: crear, listar, probar y borrar. Las cabeceras nunca salen."""

import uuid

from fastapi import APIRouter, Depends, HTTPException, Request, Response, status
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...models.mcp import McpServer
from ...schemas.mcp import McpServerIn, McpServerOut, McpServerTestOut
from ...services.audit import write_audit
from ...services.mcp import (
    create_server,
    delete_server,
    ensure_public_host,
    list_servers,
    server_named,
    test_server,
    validate_url,
)
from ..deps import AuthContext, check_csrf, client_ip, get_current_auth, require_admin

router = APIRouter(
    prefix="/admin/mcp/servers",
    tags=["mcp-admin"],
    dependencies=[Depends(require_admin)],
)


def _out(server: McpServer) -> McpServerOut:
    return McpServerOut(
        id=server.id,
        name=server.name,
        url=server.url,
        is_active=server.is_active,
        created_at=server.created_at,
        has_headers=server.headers_ciphertext is not None,
    )


async def _load(db: AsyncSession, server_id: uuid.UUID) -> McpServer:
    server = await db.get(McpServer, server_id)
    if server is None:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="MCP server not found")
    return server


@router.get("", response_model=list[McpServerOut])
async def list_mcp_servers(db: AsyncSession = Depends(get_session)) -> list[McpServerOut]:
    return [_out(server) for server in await list_servers(db)]


@router.post("", response_model=McpServerOut, status_code=status.HTTP_201_CREATED)
async def create_mcp_server(
    payload: McpServerIn,
    request: Request,
    auth: AuthContext = Depends(get_current_auth),
    _csrf=Depends(check_csrf),
    db: AsyncSession = Depends(get_session),
) -> McpServerOut:
    try:
        validate_url(payload.url)
        await ensure_public_host(payload.url)
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc))
    if await server_named(db, payload.name) is not None:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Ya existe un servidor con ese nombre")
    server = await create_server(
        db, name=payload.name, url=payload.url, headers=payload.headers, actor_id=auth.user.id
    )
    await write_audit(
        db,
        action="mcp.server_created",
        actor_id=auth.user.id,
        resource_type="mcp_server",
        resource_id=str(server.id),
        data={"name": server.name, "url": server.url},
        ip_address=client_ip(request),
    )
    await db.commit()
    await db.refresh(server)
    return _out(server)


@router.delete("/{server_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_mcp_server(
    server_id: uuid.UUID,
    request: Request,
    auth: AuthContext = Depends(get_current_auth),
    _csrf=Depends(check_csrf),
    db: AsyncSession = Depends(get_session),
) -> Response:
    server = await _load(db, server_id)
    name, url = server.name, server.url
    await delete_server(db, server)
    await write_audit(
        db,
        action="mcp.server_deleted",
        actor_id=auth.user.id,
        resource_type="mcp_server",
        resource_id=str(server_id),
        data={"name": name, "url": url},
        ip_address=client_ip(request),
    )
    await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{server_id}/test", response_model=McpServerTestOut)
async def test_mcp_server(
    server_id: uuid.UUID,
    request: Request,
    auth: AuthContext = Depends(get_current_auth),
    _csrf=Depends(check_csrf),
    db: AsyncSession = Depends(get_session),
) -> McpServerTestOut:
    server = await _load(db, server_id)
    ok, message, tools = await test_server(server)
    await write_audit(
        db,
        action="mcp.server_tested",
        actor_id=auth.user.id,
        resource_type="mcp_server",
        resource_id=str(server_id),
        data={"name": server.name, "url": server.url, "ok": ok},
        ip_address=client_ip(request),
    )
    await db.commit()
    return McpServerTestOut(ok=ok, message=message, tools=tools)


__all__ = ["router"]
