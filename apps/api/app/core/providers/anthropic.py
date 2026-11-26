from collections.abc import AsyncIterator, Mapping

import httpx

from .base import (
    ChatChunk,
    ChatRequest,
    ChatResponse,
    ConnectionCheckResult,
    ModelInfo,
    ProviderError,
)

ANTHROPIC_VERSION = "2023-06-01"


class AnthropicAdapter:
    """Adaptador para la Messages API nativa de Anthropic.

    Solo lista modelos y prueba la conexión (`GET /v1/models`, cabecera `x-api-key`). El chat del
    agente no pasa por aquí sino por `ChatAnthropic` (app/agent/models.py).
    """

    def __init__(
        self,
        base_url: str,
        api_key: str | None = None,
        default_headers: Mapping[str, str] | None = None,
        timeout: float = 30.0,
    ) -> None:
        if not base_url:
            raise ProviderError("base_url is required for this provider")
        self.base_url = base_url.rstrip("/")
        self.api_key = api_key
        self.default_headers = dict(default_headers or {})
        self.timeout = timeout

    def _headers(self) -> dict[str, str]:
        headers = {"anthropic-version": ANTHROPIC_VERSION, **self.default_headers}
        if self.api_key:
            headers["x-api-key"] = self.api_key
        return headers

    async def list_models(self) -> list[ModelInfo]:
        models: list[ModelInfo] = []
        after_id: str | None = None
        try:
            async with httpx.AsyncClient(timeout=self.timeout) as client:
                while True:
                    params: dict[str, str | int] = {"limit": 100}
                    if after_id:
                        params["after_id"] = after_id
                    resp = await client.get(
                        f"{self.base_url}/v1/models", headers=self._headers(), params=params
                    )
                    if resp.status_code != 200:
                        raise ProviderError(f"List models failed with HTTP {resp.status_code}")
                    data = resp.json()
                    for item in data.get("data", []):
                        if item.get("id"):
                            models.append(
                                ModelInfo(id=item["id"], display_name=item.get("display_name") or item["id"])
                            )
                    if not data.get("has_more") or not data.get("last_id"):
                        break
                    after_id = data["last_id"]
        except httpx.HTTPError as exc:
            raise ProviderError(f"Network error: {type(exc).__name__}")
        if not models:
            raise ProviderError("Empty model list returned by provider")
        return models

    async def test_connection(self) -> ConnectionCheckResult:
        try:
            models = await self.list_models()
            return ConnectionCheckResult(
                ok=True,
                message=f"Connected, {len(models)} models available",
                model_count=len(models),
            )
        except ProviderError as exc:
            return ConnectionCheckResult(ok=False, message=str(exc), model_count=0)

    async def chat_completion(self, request: ChatRequest) -> ChatResponse:
        raise ProviderError("Anthropic chat goes through the agent harness, not this adapter")

    async def chat_completion_stream(self, request: ChatRequest) -> AsyncIterator[ChatChunk]:
        raise ProviderError("Anthropic chat goes through the agent harness, not this adapter")
        yield  # pragma: no cover
