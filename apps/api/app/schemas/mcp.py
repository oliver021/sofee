import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class McpServerIn(BaseModel):
    name: str = Field(pattern=r"^[a-z0-9_-]{1,40}$")
    url: str = Field(min_length=1, max_length=2000)
    headers: dict[str, str] = Field(default_factory=dict, max_length=10)


class McpServerOut(BaseModel):
    id: uuid.UUID
    name: str
    url: str
    is_active: bool
    created_at: datetime
    has_headers: bool


class McpServerTestOut(BaseModel):
    ok: bool
    message: str
    tools: int


class McpServerPublicOut(BaseModel):
    """Lo que ve la web: sin URL ni cabeceras."""

    id: uuid.UUID
    name: str
    connected: bool


__all__ = ["McpServerIn", "McpServerOut", "McpServerPublicOut", "McpServerTestOut"]
