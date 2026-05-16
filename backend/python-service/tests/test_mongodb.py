import pytest
from unittest.mock import AsyncMock, MagicMock, patch
from services.mongodb import MongoDBService


class TestMongoDBService:
    @pytest.mark.asyncio
    async def test_ping_fails_when_disconnected(self):
        service = MongoDBService(uri="mongodb://nonexistent:27017", db_name="test")
        result = await service.ping()
        assert result is False

    @pytest.mark.asyncio
    async def test_load_exam_returns_none_for_missing_id(self):
        mock_collection = AsyncMock()
        mock_collection.find_one.return_value = None
        mock_db = MagicMock()
        mock_db.__getitem__.return_value = mock_collection
        mock_client = MagicMock()
        mock_client.__getitem__.return_value = mock_db

        with patch("services.mongodb.AsyncIOMotorClient", return_value=mock_client):
            service = MongoDBService(uri="mongodb://localhost:27017", db_name="test")
            await service.connect()

            result = await service.load_exam("nonexistent")
            assert result is None
            mock_collection.find_one.assert_called_once_with({"_id": "nonexistent"})

    @pytest.mark.asyncio
    async def test_load_student_returns_dict(self):
        mock_collection = AsyncMock()
        mock_collection.find_one.return_value = {"_id": "s1", "levelInfo": {"level": "L4"}}
        mock_db = MagicMock()
        mock_db.__getitem__.return_value = mock_collection
        mock_client = MagicMock()
        mock_client.__getitem__.return_value = mock_db

        with patch("services.mongodb.AsyncIOMotorClient", return_value=mock_client):
            service = MongoDBService(uri="mongodb://localhost:27017", db_name="test")
            await service.connect()

            result = await service.load_student("s1")
            assert result == {"_id": "s1", "levelInfo": {"level": "L4"}}

    @pytest.mark.asyncio
    async def test_save_student_mistake_calls_update_one(self):
        mock_collection = AsyncMock()
        mock_collection.update_one.return_value = MagicMock(upserted_id=None)
        mock_db = MagicMock()
        mock_db.__getitem__.return_value = mock_collection
        mock_client = MagicMock()
        mock_client.__getitem__.return_value = mock_db

        with patch("services.mongodb.AsyncIOMotorClient", return_value=mock_client):
            service = MongoDBService(uri="mongodb://localhost:27017", db_name="test")
            await service.connect()

            await service.save_student_mistake(
                student_id="000000000000000000000001",
                exam_id="000000000000000000000002",
                question_id="000000000000000000000003",
                grid_label="C×O",
                confidence=0.92,
                confidence_level="确诊",
                diagnosis_detail={"divergence_operation_type": "C2"},
                routing_path="standard_backward",
                diagnostic_trail=[{"stage": "D", "candidates": ["C×O"]}],
                needs_confirmation=False,
                pending_arbitration=False,
            )
            mock_collection.update_one.assert_called_once()
