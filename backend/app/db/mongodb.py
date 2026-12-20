import logging
from typing import Optional
from pymongo import AsyncMongoClient
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import PyMongoError

from app.core.config import settings

logger = logging.getLogger(__name__)


class MongoDBManager:
    """Manages the asynchronous MongoDB client lifecycle using PyMongo Async API."""

    def __init__(self) -> None:
        self.client: Optional[AsyncMongoClient] = None
        self.db: Optional[AsyncDatabase] = None
        self.last_error: Optional[str] = None

    async def connect(self) -> bool:
        """Attempt to connect to MongoDB and initialize indexes.

        Returns True when connected, False if unreachable so the API can still
        report clear diagnostics on /api/health instead of crashing silently.
        """
        try:
            self.client = AsyncMongoClient(
                settings.MONGODB_URI,
                serverSelectionTimeoutMS=2500,
            )
            await self.client.admin.command("ping")
            self.db = self.client[settings.MONGODB_DB_NAME]
            await self._ensure_indexes()
            self.last_error = None
            logger.info("Connected to MongoDB database '%s'", settings.MONGODB_DB_NAME)
            return True
        except PyMongoError as exc:
            self.last_error = str(exc)
            logger.warning("MongoDB unavailable at startup: %s", exc)
            return False

    async def _ensure_indexes(self) -> None:
        if self.db is None:
            return
        await self.db.jobs.create_index([("created_at", -1)])
        await self.db.candidates.create_index([("job_id", 1), ("match_score", -1)])
        await self.db.candidates.create_index([("job_id", 1), ("review_status", 1)])
        await self.db.recruiters.create_index("email", unique=True)
        await self.db.job_postings.create_index([("job_id", 1), ("created_at", -1)])

    async def ping(self) -> bool:
        if self.client is None:
            return False
        try:
            await self.client.admin.command("ping")
            if self.db is None:
                self.db = self.client[settings.MONGODB_DB_NAME]
                await self._ensure_indexes()
            self.last_error = None
            return True
        except PyMongoError as exc:
            self.last_error = str(exc)
            return False

    async def close(self) -> None:
        if self.client is not None:
            await self.client.close()
            self.client = None
            self.db = None


mongo_manager = MongoDBManager()


def get_database() -> Optional[AsyncDatabase]:
    return mongo_manager.db
