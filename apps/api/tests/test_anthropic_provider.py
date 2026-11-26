"""Provider nativo de Anthropic: adaptador de modelos, modelo de chat del agente y prueba de herramientas."""

import anthropic
import httpx
import pytest
import respx
from langchain_anthropic import ChatAnthropic

from app.agent.executor import _classify
from app.agent.models import ANTHROPIC_MAX_TOKENS, build_chat_model
from app.agent.probe import SUPPORTS, probe_tool_calling
from app.core.providers import AnthropicAdapter, build_adapter, resolved_base_url
from app.models.provider import Provider, ProviderKind, ProviderModel
from tests.agent_fakes import ScriptedChatModel, ai
from tests.conftest import csrf_from_client
from tests.helpers import authed_client

API = "https://api.anthropic.com"


def _provider() -> Provider:
    return Provider(name="Anthropic test", kind=ProviderKind.anthropic, is_enabled=True)


def _model() -> ProviderModel:
    return ProviderModel(model_id="claude-sonnet-5-5", display_name="Claude Sonnet 5.5", context_window=1_000_000)


def test_registry_resolves_anthropic_defaults():
    assert resolved_base_url(ProviderKind.anthropic, None) == API
    adapter = build_adapter(ProviderKind.anthropic, None, "sk-ant-test")
    assert isinstance(adapter, AnthropicAdapter)


@respx.mock
async def test_list_models_uses_x_api_key_and_paginates():
    route = respx.get(f"{API}/v1/models").mock(
        side_effect=[
            httpx.Response(
                200,
                json={
                    "data": [{"id": "claude-sonnet-5-5", "display_name": "Claude Sonnet 5.5"}],
                    "has_more": True,
                    "last_id": "claude-sonnet-5-5",
                },
            ),
            httpx.Response(
                200,
                json={"data": [{"id": "claude-haiku-5-5", "display_name": "Claude Haiku 5.5"}], "has_more": False},
            ),
        ]
    )
    models = await AnthropicAdapter(base_url=API, api_key="sk-ant-secret").list_models()
    assert [m.id for m in models] == ["claude-sonnet-5-5", "claude-haiku-5-5"]
    first = route.calls[0].request
    assert first.headers["x-api-key"] == "sk-ant-secret"
    assert first.headers["anthropic-version"]
    assert "authorization" not in first.headers
    assert route.calls[1].request.url.params["after_id"] == "claude-sonnet-5-5"


@respx.mock
async def test_test_connection_reports_http_error_without_leaking_key():
    respx.get(f"{API}/v1/models").mock(return_value=httpx.Response(401, json={"error": {"message": "bad sk-ant-secret"}}))
    result = await AnthropicAdapter(base_url=API, api_key="sk-ant-secret").test_connection()
    assert result.ok is False
    assert "401" in result.message
    assert "sk-ant-secret" not in result.message


def test_build_chat_model_uses_chat_anthropic():
    chat = build_chat_model(_provider(), _model(), "sk-ant-test")
    assert isinstance(chat, ChatAnthropic)
    assert chat.model == "claude-sonnet-5-5"
    assert chat.max_tokens == ANTHROPIC_MAX_TOKENS
    assert chat.anthropic_api_url == API
    assert chat.temperature is None


def test_synced_model_without_context_window_keeps_the_builtin_profile():
    model = ProviderModel(model_id="claude-sonnet-5-5", display_name="Claude Sonnet 5.5")
    chat = build_chat_model(_provider(), model, "sk-ant-test")
    assert chat.profile["max_input_tokens"] == 1_000_000
    assert chat.profile.get("mid_conversation_system_messages") is True


def test_admin_context_window_overrides_only_max_input_tokens():
    model = ProviderModel(model_id="claude-sonnet-5-5", display_name="x", context_window=200_000)
    chat = build_chat_model(_provider(), model, "sk-ant-test")
    assert chat.profile["max_input_tokens"] == 200_000
    assert chat.profile.get("mid_conversation_system_messages") is True


async def test_probe_uses_chat_anthropic_and_detects_tool_call(monkeypatch):
    # El SDK de Anthropic no pasa por el httpx que intercepta respx: se sustituye el modelo.
    seen: dict = {}

    def fake_chat_anthropic(**kwargs):
        seen.update(kwargs)
        # Con la clase real: kwargs desconocidos acabarían en model_kwargs y el API los rechaza.
        assert ChatAnthropic(**kwargs).model_kwargs == {}
        return ScriptedChatModel(script=[ai(calls=[("sofee_ping", {"text": "ok"}, "toolu_1")])])

    monkeypatch.setattr("app.agent.probe.ChatAnthropic", fake_chat_anthropic)
    result = await probe_tool_calling(_provider(), _model(), "sk-ant-test")
    assert result.verdict == SUPPORTS
    assert seen["model"] == "claude-sonnet-5-5"
    assert seen["base_url"] == API
    assert "http_async_client" not in seen  # ChatAnthropic lo enviaría al API como parámetro


def test_classify_maps_anthropic_errors():
    request = httpx.Request("POST", f"{API}/v1/messages")
    rate = anthropic.RateLimitError("slow down", response=httpx.Response(429, request=request), body=None)
    server = anthropic.InternalServerError("down", response=httpx.Response(500, request=request), body=None)
    assert _classify(rate)[0] == "rate_limited"
    assert _classify(server)[0] == "provider_error"


async def test_admin_can_create_anthropic_provider(client):
    await authed_client(client)
    resp = await client.post(
        "/api/v1/admin/providers",
        json={"name": "Anthropic (test)", "kind": "anthropic", "initial_api_key": "sk-ant-test-1234"},
        headers={"X-CSRF-Token": csrf_from_client(client)},
    )
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["kind"] == "anthropic"
    assert body["credential_last_four"] == "1234"
