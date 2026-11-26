"""Servidores MCP remotos (streamable HTTP): registro, cifrado de cabeceras y carga de sus tools.

Las sesiones MCP se abren por llamada (no hay conexión persistente), así que no hay nada que cerrar.
Un servidor que falla se omite y se loguea su nombre y el tipo de error, nunca sus cabeceras.
"""

import asyncio
import ipaddress
import json
import logging
import socket
import uuid
from typing import Any
from urllib.parse import urlparse

from langchain_core.tools import BaseTool
from langchain_mcp_adapters.client import MultiServerMCPClient
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..core.crypto import decrypt_secret, encrypt_secret
from ..models.mcp import McpServer

logger = logging.getLogger(__name__)

CONNECT_TIMEOUT_SECONDS = 15.0


def validate_url(url: str) -> None:
    parsed = urlparse(url)
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("La URL tiene que ser http:// o https:// con un host.")


async def ensure_public_host(url: str) -> None:
    """Rechaza URLs cuyo host resuelva a una IP no pública (loopback, privada, link-local, reservada).

    Se llama al crear y otra vez al conectar, para cubrir un DNS que cambie después.
    shortcut: la resolución y la conexión son dos pasos, así que un rebinding entre ambos no se
    cubre; mejorarlo si los servidores dejan de ser de confianza del admin.
    """
    host = urlparse(url).hostname or ""
    try:
        infos = await asyncio.to_thread(socket.getaddrinfo, host, None)
    except socket.gaierror as exc:
        raise ValueError("No se pudo resolver el host de la URL.") from exc
    for info in infos:
        ip = ipaddress.ip_address(info[4][0].split("%")[0])
        if not ip.is_global:
            raise ValueError("La URL apunta a una dirección interna o no pública.")


async def server_named(db: AsyncSession, name: str) -> McpServer | None:
    return (await db.execute(select(McpServer).where(McpServer.name == name))).scalar_one_or_none()


async def list_servers(db: AsyncSession) -> list[McpServer]:
    return list((await db.execute(select(McpServer).order_by(McpServer.created_at))).scalars().all())


async def create_server(
    db: AsyncSession,
    *,
    name: str,
    url: str,
    headers: dict[str, str],
    actor_id: uuid.UUID,
) -> McpServer:
    """Crea el servidor activo. No commitea."""
    server = McpServer(
        name=name,
        url=url,
        headers_ciphertext=encrypt_secret(json.dumps(headers)) if headers else None,
        is_active=True,
        created_by=actor_id,
    )
    db.add(server)
    await db.flush()
    return server


async def delete_server(db: AsyncSession, server: McpServer) -> None:
    """Borra el servidor. No commitea."""
    await db.delete(server)


def _connection(server: McpServer) -> dict[str, Any]:
    connection: dict[str, Any] = {
        "transport": "streamable_http",
        "url": server.url,
        "timeout": CONNECT_TIMEOUT_SECONDS,
        # Sin esto, un servidor que no responde esperaría el timeout de lectura por defecto (300 s).
        "sse_read_timeout": CONNECT_TIMEOUT_SECONDS,
    }
    if server.headers_ciphertext is not None:
        connection["headers"] = json.loads(decrypt_secret(server.headers_ciphertext))
    return connection


async def load_mcp_tools(db: AsyncSession, names: list[str]) -> list[BaseTool]:
    """Tools de los servidores activos cuyo nombre esté en `names`. Prefijo `<servidor>_` en cada una."""
    if not names:
        return []
    servers = (
        await db.execute(
            select(McpServer).where(McpServer.is_active.is_(True), McpServer.name.in_(names))
        )
    ).scalars().all()
    tools: list[BaseTool] = []
    for server in servers:
        try:
            await ensure_public_host(server.url)
            client = MultiServerMCPClient({server.name: _connection(server)}, tool_name_prefix=True)
            tools.extend(await client.get_tools(server_name=server.name))
        except Exception as exc:  # noqa: BLE001 - un servidor caído no rompe el run
            logger.warning("Servidor MCP %s omitido: %s", server.name, type(exc).__name__)
    return tools


async def test_server(server: McpServer) -> tuple[bool, str, int]:
    """Conecta y lista las tools. Devuelve (ok, mensaje, número de tools). Nunca incluye cabeceras."""
    try:
        await ensure_public_host(server.url)
        tools = await MultiServerMCPClient({server.name: _connection(server)}).get_tools(
            server_name=server.name
        )
    except Exception as exc:  # noqa: BLE001 - el resultado de la prueba es el error
        return False, f"No se pudo conectar ({type(exc).__name__}).", 0
    return True, f"Conexión correcta ({len(tools)} herramienta(s)).", len(tools)


__all__ = [
    "create_server",
    "delete_server",
    "ensure_public_host",
    "list_servers",
    "load_mcp_tools",
    "server_named",
    "test_server",
    "validate_url",
]
