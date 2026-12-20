from datetime import datetime, timezone
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.security import get_current_recruiter
from app.db.mongodb import get_database
from app.models.schemas import (
    JobCreateRequest,
    JobResponse,
    JobUpdateRequest,
    ScoringWeights,
)

router = APIRouter(
    prefix="/jobs",
    tags=["Jobs"],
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


def _normalize_skills(skills: list[str]) -> list[str]:
    seen: set[str] = set()
    cleaned: list[str] = []
    for item in skills:
        skill = item.strip()
        if skill and skill.lower() not in seen:
            seen.add(skill.lower())
            cleaned.append(skill)
    return cleaned


def _serialize_job(doc: dict, candidate_count: int = 0) -> JobResponse:
    return JobResponse(
        id=str(doc["_id"]),
        title=doc["title"],
        department=doc.get("department", "Engineering"),
        location=doc.get("location", "Remote / Hybrid"),
        employment_type=doc.get("employment_type", "Full-time"),
        experience_level=doc.get("experience_level", "Mid-level (2-5 yrs)"),
        description=doc["description"],
        required_skills=doc.get("required_skills", []),
        preferred_skills=doc.get("preferred_skills", []),
        scoring_weights=ScoringWeights(**doc.get("scoring_weights", {})),
        candidate_count=candidate_count,
        created_at=doc["created_at"],
        updated_at=doc["updated_at"],
    )


def _validate_weights(weights: ScoringWeights) -> None:
    total_weight = (
        weights.required_skills
        + weights.experience
        + weights.projects
        + weights.education
        + weights.preferred_skills
    )
    if abs(total_weight - 100.0) > 0.01:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Scoring weights must sum to 100 (received {total_weight:.2f}).",
        )


@router.post("", response_model=JobResponse, status_code=status.HTTP_201_CREATED)
async def create_job(
    payload: JobCreateRequest,
    current_recruiter: dict = Depends(get_current_recruiter),
) -> JobResponse:
    """Create a new Job Description record for resume screening."""
    db = _require_db()
    _validate_weights(payload.scoring_weights)

    now = datetime.now(timezone.utc)
    doc = {
        "title": payload.title.strip(),
        "department": payload.department.strip(),
        "location": payload.location.strip(),
        "employment_type": payload.employment_type.strip(),
        "experience_level": payload.experience_level.strip(),
        "description": payload.description.strip(),
        "required_skills": _normalize_skills(payload.required_skills),
        "preferred_skills": _normalize_skills(payload.preferred_skills),
        "scoring_weights": payload.scoring_weights.model_dump(),
        "created_by_recruiter_id": str(current_recruiter["_id"]),
        "created_at": now,
        "updated_at": now,
    }
    result = await db.jobs.insert_one(doc)
    doc["_id"] = result.inserted_id
    return _serialize_job(doc, candidate_count=0)


@router.put("/{job_id}", response_model=JobResponse)
async def update_job(job_id: str, payload: JobUpdateRequest) -> JobResponse:
    """Edit an existing Job Description and its configurable scoring weights."""
    db = _require_db()
    if not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid job ID format.",
        )
    _validate_weights(payload.scoring_weights)

    now = datetime.now(timezone.utc)
    updated_title = payload.title.strip()
    updated = await db.jobs.find_one_and_update(
        {"_id": ObjectId(job_id)},
        {
            "$set": {
                "title": updated_title,
                "department": payload.department.strip(),
                "location": payload.location.strip(),
                "employment_type": payload.employment_type.strip(),
                "experience_level": payload.experience_level.strip(),
                "description": payload.description.strip(),
                "required_skills": _normalize_skills(payload.required_skills),
                "preferred_skills": _normalize_skills(payload.preferred_skills),
                "scoring_weights": payload.scoring_weights.model_dump(),
                "updated_at": now,
            }
        },
        return_document=True,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job description not found.",
        )
    # Keep denormalized job_title on linked candidates aligned.
    await db.candidates.update_many({"job_id": job_id}, {"$set": {"job_title": updated_title}})
    candidate_count = await db.candidates.count_documents({"job_id": job_id})
    return _serialize_job(updated, candidate_count=candidate_count)


@router.get("", response_model=list[JobResponse])
async def list_jobs() -> list[JobResponse]:
    """List all Job Descriptions ordered from newest to oldest."""
    db = _require_db()
    cursor = db.jobs.find().sort("created_at", -1)
    jobs: list[JobResponse] = []
    async for doc in cursor:
        candidate_count = await db.candidates.count_documents(
            {"job_id": str(doc["_id"])}
        )
        jobs.append(_serialize_job(doc, candidate_count=candidate_count))
    return jobs


@router.get("/{job_id}", response_model=JobResponse)
async def get_job(job_id: str) -> JobResponse:
    """Retrieve a single Job Description by its ID."""
    db = _require_db()
    if not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid job ID format.",
        )
    doc = await db.jobs.find_one({"_id": ObjectId(job_id)})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job description not found.",
        )
    candidate_count = await db.candidates.count_documents({"job_id": job_id})
    return _serialize_job(doc, candidate_count=candidate_count)


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_job(job_id: str) -> None:
    """Delete a Job Description and its associated candidate entries."""
    db = _require_db()
    if not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid job ID format.",
        )
    result = await db.jobs.delete_one({"_id": ObjectId(job_id)})
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Job description not found.",
        )
    await db.candidates.delete_many({"job_id": job_id})
