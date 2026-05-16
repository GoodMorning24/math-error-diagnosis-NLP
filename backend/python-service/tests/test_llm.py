import pytest
from unittest.mock import AsyncMock, MagicMock
from services.llm import LLMService


class TestLLMService:
    @pytest.mark.asyncio
    async def test_chat_completion_returns_content(self):
        mock_response = MagicMock()
        mock_response.raise_for_status = MagicMock()
        mock_response.json = MagicMock(
            return_value={"choices": [{"message": {"content": '{"key": "value"}'}}]}
        )

        mock_client = AsyncMock()
        mock_client.post.return_value = mock_response

        service = LLMService(
            api_key="test-key",
            base_url="https://api.test.com/v1",
            model="test-model",
            max_retries=1,
        )
        service.client = mock_client

        result = await service.chat_completion(
            system_prompt="You are a test assistant.",
            user_prompt="Say hello in JSON.",
            response_format={"type": "json_object"},
        )
        assert '{"key": "value"}' in result

    @pytest.mark.asyncio
    async def test_chat_completion_retries_on_failure(self):
        ok_response = MagicMock()
        ok_response.raise_for_status = MagicMock()
        ok_response.json = MagicMock(
            return_value={"choices": [{"message": {"content": '{"ok": true}'}}]}
        )

        mock_client = AsyncMock()
        mock_client.post.side_effect = [Exception("timeout"), ok_response]

        service = LLMService(
            api_key="test-key",
            base_url="https://api.test.com/v1",
            model="test-model",
            max_retries=3,
            retry_delay=0.01,
        )
        service.client = mock_client

        result = await service.chat_completion(
            system_prompt="test",
            user_prompt="test",
        )
        assert mock_client.post.call_count == 2
        assert '{"ok": true}' in result

    def test_parse_json_response_extracts_content(self):
        service = LLMService("key", "url", "model")
        text = 'Some text {"key": "value"} more text'
        result = service.parse_json_response(text)
        assert result == {"key": "value"}

    def test_parse_json_response_returns_empty_dict_on_failure(self):
        service = LLMService("key", "url", "model")
        result = service.parse_json_response("no json here")
        assert result == {}
