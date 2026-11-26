"""Servidores MCP remotos: admin (RBAC, CSRF, cifrado, auditoría), lista pública, carga de tools.

Sin red: `MultiServerMCPClient` se sustituye por un cliente falso en `app.services.mcp`.
"""

import ipaddress
import json
import socket
import types
import uuid
from copy import deepcopy

import pytest
from langchain_core.tools import tool
from langgraph.checkpoint.memory import InMemorySaver
from langgraph.store.memory import InMemoryStore
from sqlalchemy import select

from app.agent import profiles
from app.agent.backends import make_backend
from app.agent.models import ResolvedModel
from app.agent.profiles import DEFAULT_PROFILES, ProfileSpec, build_agent
from app.agent.tools import get_tools
from app.core.crypto import decrypt_secret
from app.db import async_session_factory
from app.models.audit import AuditLog
from app.models.mcp import McpServer
from app.models.user import UserRole
from app.services import mcp as mcp_service
from app.services.agent_config import validate_profile_config
from tests.agent_fakes import ScriptedChatModel, ai
from tests.conftest import csrf_from_client
from tests.helpers import authed_client, create_user, insert_session

SECRET = "Bearer s3cr3t-token-9876"
URL = "https://mcp.example.com/mcp"
ADMIN = "/api/v1/admin/mcp/servers"


@tool
def lookup(query: str) -> str:
    """Busca algo en el servidor MCP."""
    return query


class FakeClient:
    """Sustituye a `MultiServerMCPClient`: registra las conexiones y devuelve tools fijas."""

    connections: list[dict] = []
    fail_for: set[str] = set()
    tools = [lookup]

    def __init__(self, connections, **_kwargs):
        (self.name,) = connections
        type(self).connections.append(connections[self.name])

    async def get_tools(self, *, server_name):
        if server_name in type(self).fail_for:
            raise RuntimeError(f"boom {SECRET}")
        return list(type(self).tools)


RESOLVES_TO = {"internal.example.com": "10.0.0.5", "localhost": "127.0.0.1"}


def _fake_getaddrinfo(host, _port):
    """DNS falso: IP literal tal cual, nombres de RESOLVES_TO, el resto una IP pública."""
    try:
        ip = str(ipaddress.ip_address(host.strip("[]")))
    except ValueError:
        if host == "nodns.example.com":
            raise socket.gaierror("sin DNS")
        ip = RESOLVES_TO.get(host, "93.184.216.34")
    return [(socket.AF_INET, socket.SOCK_STREAM, 6, "", (ip, 0))]


@pytest.fixture(autouse=True)
def fake_client(monkeypatch):
    # Se sustituye solo el módulo `socket` de mcp.py: parchear el global rompería asyncpg.
    monkeypatch.setattr(
        mcp_service, "socket", types.SimpleNamespace(getaddrinfo=_fake_getaddrinfo, gaierror=socket.gaierror)
    )
    FakeClient.connections = []
    FakeClient.fail_for = set()
    FakeClient.tools = [lookup]
    monkeypatch.setattr(mcp_service, "MultiServerMCPClient", FakeClient)


def _headers(client):
    return {"X-CSRF-Token": csrf_from_client(client)}


async def _create(client, name="docs", url=URL, headers=None):
    return await client.post(
        ADMIN,
        json={"name": name, "url": url, "headers": headers if headers is not None else {"Authorization": SECRET}},
        headers=_headers(client),
    )


async def test_create_encrypts_headers_and_never_returns_or_audits_them(client):
    await authed_client(client)
    resp = await _create(client)
    assert resp.status_code == 201
    body = resp.json()
    assert body["has_headers"] is True
    assert SECRET not in resp.text
    assert SECRET not in (await client.get(ADMIN)).text

    async with async_session_factory() as db:
        server = (await db.execute(select(McpServer))).scalar_one()
        assert SECRET.encode() not in server.headers_ciphertext
        assert json.loads(decrypt_secret(server.headers_ciphertext)) == {"Authorization": SECRET}
        audit = (await db.execute(select(AuditLog).where(AuditLog.action == "mcp.server_created"))).scalars().all()
    assert len(audit) == 1
    assert SECRET not in str(audit[0].data)


async def test_create_rejects_bad_url_bad_name_and_duplicates(client):
    await authed_client(client)
    assert (await _create(client, url="ftp://mcp.example.com")).status_code == 422
    assert (await _create(client, url="https://")).status_code == 422
    assert (await _create(client, name="Con Espacios")).status_code == 422
    assert (await _create(client)).status_code == 201
    assert (await _create(client)).status_code == 409


async def test_admin_routes_are_admin_only_and_mutations_need_csrf(client):
    user = await create_user(email="regular@example.com", role=UserRole.regular)
    session = await insert_session(user.id)
    client.cookies.set("sofee_session", str(session.id))
    assert (await client.get(ADMIN)).status_code == 403
    assert (await _create(client)).status_code == 403

    await authed_client(client)
    no_csrf = await client.post(ADMIN, json={"name": "docs", "url": URL})
    assert no_csrf.status_code == 403
    created = (await _create(client)).json()
    assert (await client.delete(f"{ADMIN}/{created['id']}")).status_code == 403
    assert (await client.post(f"{ADMIN}/{created['id']}/test")).status_code == 403


async def test_delete_removes_the_server_and_audits_it(client):
    await authed_client(client)
    created = (await _create(client)).json()
    assert (await client.delete(f"{ADMIN}/{created['id']}", headers=_headers(client))).status_code == 204
    assert (await client.get(ADMIN)).json() == []
    assert (await client.delete(f"{ADMIN}/{uuid.uuid4()}", headers=_headers(client))).status_code == 404
    async with async_session_factory() as db:
        audit = (await db.execute(select(AuditLog).where(AuditLog.action == "mcp.server_deleted"))).scalars().all()
    assert len(audit) == 1


async def test_test_endpoint_reports_tools_or_the_error_type_without_leaking_it(client):
    await authed_client(client)
    created = (await _create(client)).json()
    ok = await client.post(f"{ADMIN}/{created['id']}/test", headers=_headers(client))
    assert ok.json() == {"ok": True, "message": "Conexión correcta (1 herramienta(s)).", "tools": 1}
    # El cliente recibe las cabeceras descifradas.
    assert FakeClient.connections[-1]["headers"] == {"Authorization": SECRET}

    FakeClient.fail_for = {"docs"}
    failed = await client.post(f"{ADMIN}/{created['id']}/test", headers=_headers(client))
    assert failed.json()["ok"] is False
    assert "RuntimeError" in failed.json()["message"]
    assert SECRET not in failed.text
    async with async_session_factory() as db:
        audit = (await db.execute(select(AuditLog).where(AuditLog.action == "mcp.server_tested"))).scalars().all()
    assert [entry.data["ok"] for entry in audit] == [True, False]


async def test_public_list_hides_url_and_headers_and_needs_a_session(client):
    assert (await client.get("/api/v1/mcp/servers")).status_code == 401
    await authed_client(client)
    await _create(client)
    user = await create_user(email="regular@example.com", role=UserRole.regular)
    session = await insert_session(user.id)
    client.cookies.set("sofee_session", str(session.id))
    resp = await client.get("/api/v1/mcp/servers")
    assert resp.status_code == 200
    (item,) = resp.json()
    assert item["name"] == "docs" and item["connected"] is True
    assert set(item) == {"id", "name", "connected"}
    assert URL not in resp.text and SECRET not in resp.text


async def test_load_mcp_tools_filters_by_name_skips_inactive_and_failing_servers(client):
    admin = await authed_client(client)
    async with async_session_factory() as db:
        for name in ("docs", "broken", "off", "other"):
            await mcp_service.create_server(db, name=name, url=URL, headers={}, actor_id=admin.id)
        off = await mcp_service.server_named(db, "off")
        off.is_active = False
        await db.commit()

    FakeClient.fail_for = {"broken"}
    async with async_session_factory() as db:
        assert await mcp_service.load_mcp_tools(db, []) == []
        tools = await mcp_service.load_mcp_tools(db, ["docs", "broken", "off", "missing"])
    assert [t.name for t in tools] == ["lookup"]
    assert [c.get("headers") for c in FakeClient.connections] == [None, None]
    assert all(c["transport"] == "streamable_http" for c in FakeClient.connections)


def _build(mcp_tools):
    profile = ProfileSpec(
        mode="learn",
        system_prompt="x",
        config=deepcopy(DEFAULT_PROFILES["learn"]["config"]),
    )
    resolved = ResolvedModel(
        chat_model=ScriptedChatModel(script=[ai("hola")]),
        label="m",
        catalog_slug="m",
        provider_model_id=uuid.uuid4(),
        context_window=32_000,
        input_price=None,
        output_price=None,
        fallback_models=(),
    )
    return build_agent(
        profile,
        resolved,
        get_tools("learn", profile.config),
        make_backend(),
        InMemorySaver(),
        InMemoryStore(),
        mcp_tools=mcp_tools,
    )


def test_build_agent_adds_mcp_tools_to_the_main_agent_and_drops_name_clashes(monkeypatch):
    captured = {}
    real = profiles.create_deep_agent

    def spy(**kwargs):
        captured["tools"] = kwargs["tools"]
        return real(**kwargs)

    monkeypatch.setattr(profiles, "create_deep_agent", spy)

    @tool
    def search_team_docs(query: str) -> str:
        """Choca con la tool propia."""
        return query

    _build([lookup, search_team_docs])
    names = [t.name for t in captured["tools"]]
    assert names.count("search_team_docs") == 1
    assert "lookup" in names
    # La tool propia es la que se queda, no la MCP.
    assert next(t for t in captured["tools"] if t.name == "search_team_docs") is not search_team_docs


def test_profile_config_accepts_a_list_of_server_names_only():
    assert validate_profile_config("learn", {"mcp_servers": ["docs"]})["mcp_servers"] == ["docs"]
    for bad in ("docs", [1], [None], {"a": 1}):
        with pytest.raises(Exception):  # noqa: B017, PT011 - el tipo exacto es de pydantic/HTTP
            validate_profile_config("learn", {"mcp_servers": bad})


@pytest.mark.parametrize(
    "url",
    [
        "http://127.0.0.1:8000/mcp",
        "http://localhost/mcp",
        "http://10.0.0.5/mcp",
        "http://192.168.1.10/mcp",
        "http://169.254.169.254/latest/meta-data",
        "http://[::1]/mcp",
        "http://internal.example.com/mcp",
        "http://nodns.example.com/mcp",
    ],
)
async def test_create_rejects_urls_that_resolve_to_non_public_addresses(client, url):
    await authed_client(client)
    resp = await _create(client, url=url)
    assert resp.status_code == 422
    assert (await client.get(ADMIN)).json() == []


async def test_a_server_that_later_resolves_to_an_internal_address_is_not_used(client):
    admin = await authed_client(client)
    async with async_session_factory() as db:
        await mcp_service.create_server(
            db, name="docs", url="http://internal.example.com/mcp", headers={}, actor_id=admin.id
        )
        await db.commit()
    async with async_session_factory() as db:
        assert await mcp_service.load_mcp_tools(db, ["docs"]) == []
        server = await mcp_service.server_named(db, "docs")
    assert FakeClient.connections == []
    ok, message, tools = await mcp_service.test_server(server)
    assert (ok, tools) == (False, 0) and "ValueError" in message
    assert FakeClient.connections == []
