from contextlib import asynccontextmanager
import logging
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.analytics import router as analytics_router
from app.api.auth import router as auth_router
from app.api.candidates import router as candidates_router
from app.api.health import router as health_router
from app.api.jobs import router as jobs_router
from app.api.postings import router as postings_router
from app.core.config import settings
from app.db.mongodb import mongo_manager

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    await mongo_manager.connect()
    yield
    await mongo_manager.close()


app = FastAPI(
    title=settings.APP_NAME,
    version="0.1.0",
    description=(
        "AI-powered HR Recruitment Agent API with transparent candidate scoring, "
        "evidence-based explanations, and privacy-first PII handling."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix=settings.API_PREFIX)
app.include_router(auth_router, prefix=settings.API_PREFIX)
app.include_router(jobs_router, prefix=settings.API_PREFIX)
app.include_router(candidates_router, prefix=settings.API_PREFIX)
app.include_router(postings_router, prefix=settings.API_PREFIX)
app.include_router(analytics_router, prefix=settings.API_PREFIX)


@app.get("/")
async def root() -> dict[str, str]:
    return {
        "name": settings.APP_NAME,
        "phase": "Core AI Resume Screening Active",
        "docs": "/docs",
        "health": f"{settings.API_PREFIX}/health",
    }
