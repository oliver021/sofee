"""Lista de servidores MCP para la web: nombre y si están conectados. Sin URL ni cabeceras."""

from fastapi import APIRouter, Depends
from sqlalchemy.ext.asyncio import AsyncSession

from ...db import get_session
from ...models.user import User
from ...schemas.mcp import McpServerPublicOut
from ...services.mcp import list_servers
from ..deps import require_user

router = APIRouter(prefix="/mcp", tags=["mcp"])


@router.get("/servers", response_model=list[McpServerPublicOut])
async def list_mcp_servers(
    _user: User = Depends(require_user),
    db: AsyncSession = Depends(get_session),
) -> list[McpServerPublicOut]:
    return [
        McpServerPublicOut(id=server.id, name=server.name, connected=server.is_active)
        for server in await list_servers(db)
    ]


__all__ = ["router"]
