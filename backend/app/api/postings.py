from datetime import datetime, timezone
from typing import Any, Optional

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.security import get_current_recruiter
from app.db.mongodb import get_database
from app.models.schemas import (
    JobPostingGenerateRequest,
    JobPostingResponse,
    PlatformRecommendation,
)
from app.services.posting_generator import generate_job_posting_bundle

router = APIRouter(
    tags=["Job Posting Studio"],
    dependencies=[Depends(get_current_recruiter)],
)


def _require_db() -> AsyncDatabase:
    db = get_database()
    if db is None:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=(
                "MongoDB is not connected. Start MongoDB or verify MONGODB_URI "
                "in backend/.env, then retry."
            ),
        )
    return db


def _serialize_posting(doc: dict[str, Any]) -> JobPostingResponse:
    return JobPostingResponse(
        id=str(doc["_id"]),
        job_id=doc["job_id"],
        job_title=doc["job_title"],
        company_name=doc.get("company_name", "Hiring Team"),
        tone=doc.get("tone", "Professional & Inclusive"),
        headline=doc["headline"],
        full_posting=doc["full_posting"],
        social_post=doc["social_post"],
        platform_recommendations=[
            PlatformRecommendation(**item) for item in doc.get("platform_recommendations", [])
        ],
        generation_mode=doc.get("generation_mode", "rule_based"),
        created_at=doc["created_at"],
    )


@router.post(
    "/jobs/{job_id}/generate-posting",
    response_model=JobPostingResponse,
    status_code=status.HTTP_201_CREATED,
)
async def generate_posting(
    job_id: str,
    payload: JobPostingGenerateRequest,
    current_recruiter: dict[str, Any] = Depends(get_current_recruiter),
) -> JobPostingResponse:
    """Generate a professional job posting and platform recommendations from a saved JD."""
    db = _require_db()
    if not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid job ID format.",
        )

    job = await db.jobs.find_one({"_id": ObjectId(job_id)})
    if job is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job description not found.",
        )

    company_name = current_recruiter.get("company_name", "Our Company")
    bundle = await generate_job_posting_bundle(
        job=job,
        company_name=company_name,
        tone=payload.tone.strip() or "Professional & Inclusive",
        company_overview=payload.company_overview,
        benefits=payload.benefits,
        apply_instructions=payload.apply_instructions,
    )

    doc = {
        "job_id": job_id,
        "job_title": job["title"],
        "company_name": company_name,
        "tone": payload.tone.strip() or "Professional & Inclusive",
        "headline": bundle["headline"],
        "full_posting": bundle["full_posting"],
        "social_post": bundle["social_post"],
        "platform_recommendations": bundle["platform_recommendations"],
        "generation_mode": bundle["generation_mode"],
        "created_by_recruiter_id": str(current_recruiter["_id"]),
        "created_at": datetime.now(timezone.utc),
    }
    result = await db.job_postings.insert_one(doc)
    doc["_id"] = result.inserted_id
    return _serialize_posting(doc)


@router.get("/postings", response_model=list[JobPostingResponse])
async def list_postings(
    job_id: Optional[str] = Query(default=None),
) -> list[JobPostingResponse]:
    """List saved generated job postings, newest first."""
    db = _require_db()
    query: dict[str, Any] = {}
    if job_id:
        if not ObjectId.is_valid(job_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid job ID format.",
            )
        query["job_id"] = job_id

    cursor = db.job_postings.find(query).sort("created_at", -1)
    postings: list[JobPostingResponse] = []
    async for doc in cursor:
        postings.append(_serialize_posting(doc))
    return postings


@router.delete("/postings/{posting_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_posting(posting_id: str) -> None:
    """Delete a saved job posting."""
    db = _require_db()
    if not ObjectId.is_valid(posting_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid posting ID format.",
        )
    result = await db.job_postings.delete_one({"_id": ObjectId(posting_id)})
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job posting not found.",
        )
