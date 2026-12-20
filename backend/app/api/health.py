from datetime import datetime, timezone
from fastapi import APIRouter, Depends

from app.core.config import settings
from app.core.security import get_current_recruiter
from app.db.mongodb import mongo_manager
from app.models.schemas import HealthResponse
from app.services.llm_service import get_llm_config_summary, validate_llm_connection

router = APIRouter(tags=["System"])


@router.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Report backend, MongoDB connectivity, and redacted LLM configuration status."""
    mongo_ok = await mongo_manager.ping()
    llm_info = get_llm_config_summary()
    return HealthResponse(
        status="ok" if mongo_ok else "degraded",
        app_name=settings.APP_NAME,
        environment=settings.APP_ENV,
        mongodb_connected=mongo_ok,
        mongodb_database=settings.MONGODB_DB_NAME,
        mongodb_error=None if mongo_ok else mongo_manager.last_error,
        llm_configured=llm_info["llm_configured"],
        llm_provider=llm_info["llm_provider"],
        llm_model=llm_info["llm_model"],
        llm_status=llm_info["llm_status"],
        llm_message=llm_info["llm_message"],
        timestamp=datetime.now(timezone.utc),
    )


@router.post("/health/llm/validate", dependencies=[Depends(get_current_recruiter)])
async def check_llm_connectivity() -> dict:
    """Actively test LLM endpoint connectivity without ever exposing API keys."""
    return await validate_llm_connection()
