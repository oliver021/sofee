import uuid
from datetime import datetime

from sqlalchemy import Boolean, DateTime, ForeignKey, LargeBinary, Text, Uuid, func
from sqlalchemy import text as sa_text
from sqlalchemy.orm import Mapped, mapped_column

from .base import Base


class McpServer(Base):
    """Servidor MCP remoto (streamable HTTP). Las cabeceras de autenticación van cifradas con Fernet."""

    __tablename__ = "mcp_servers"

    id: Mapped[uuid.UUID] = mapped_column(
        Uuid, primary_key=True, default=uuid.uuid4, server_default=sa_text("gen_random_uuid()")
    )
    name: Mapped[str] = mapped_column(Text, unique=True)
    url: Mapped[str] = mapped_column(Text)
    # JSON {cabecera: valor} cifrado. Nulo si el servidor no necesita cabeceras.
    headers_ciphertext: Mapped[bytes | None] = mapped_column(LargeBinary, nullable=True)
    is_active: Mapped[bool] = mapped_column(Boolean, server_default=sa_text("true"))
    created_by: Mapped[uuid.UUID | None] = mapped_column(
        Uuid, ForeignKey("users.id", ondelete="SET NULL"), nullable=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
