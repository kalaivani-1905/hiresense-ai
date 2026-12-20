from datetime import datetime, timezone
from pathlib import Path
from typing import Optional
import logging

from bson import ObjectId
from fastapi import APIRouter, Depends, File, HTTPException, Query, UploadFile, status
from pymongo.asynchronous.database import AsyncDatabase

from app.core.config import settings
from app.core.privacy import mask_email, mask_phone, redact_pii_text
from app.core.security import get_current_recruiter
from app.db.mongodb import get_database
from app.models.schemas import (
    CandidateProfile,
    ResumeUploadBatchResponse,
    ReviewStatus,
    ReviewUpdateRequest,
    ScoreBreakdown,
    UploadFileResult,
)
from app.services.matching_engine import evaluate_candidate_against_job
from app.services.resume_parser import extract_text_from_upload, parse_resume

logger = logging.getLogger(__name__)

router = APIRouter(
    tags=["Resumes & Candidates"],
    dependencies=[Depends(get_current_recruiter)],
)

ALLOWED_EXTENSIONS = {".pdf", ".docx"}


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


def _serialize_candidate(
    doc: dict,
    rank: Optional[int] = None,
    reveal_pii: bool = False,
) -> CandidateProfile:
    raw_email = doc.get("raw_email")
    raw_phone = doc.get("raw_phone")
    return CandidateProfile(
        id=str(doc["_id"]),
        job_id=doc["job_id"],
        job_title=doc.get("job_title"),
        rank=rank,
        full_name=doc.get("full_name", "Unnamed Candidate"),
        email_masked=mask_email(raw_email) if raw_email else None,
        phone_masked=mask_phone(raw_phone) if raw_phone else None,
        email_revealed=raw_email if reveal_pii else None,
        phone_revealed=raw_phone if reveal_pii else None,
        summary=doc.get("summary", ""),
        years_experience=float(doc.get("years_experience", 0.0)),
        experience_months=int(doc.get("experience_months", 0)),
        experience_label=doc.get("experience_label", "Not specified"),
        is_likely_resume=bool(doc.get("is_likely_resume", True)),
        education=doc.get("education", []),
        experience=doc.get("experience", []),
        technical_skills=doc.get("technical_skills", []),
        soft_skills=doc.get("soft_skills", []),
        projects=doc.get("projects", []),
        certifications=doc.get("certifications", []),
        matched_skills=doc.get("matched_skills", []),
        matched_required_skills=doc.get("matched_required_skills", []),
        matched_preferred_skills=doc.get("matched_preferred_skills", []),
        missing_skills=doc.get("missing_skills", []),
        missing_preferred_skills=doc.get("missing_preferred_skills", []),
        skill_evidence=doc.get("skill_evidence", {}),
        score_breakdown=ScoreBreakdown(**doc.get("score_breakdown", {})),
        evidence_summary=doc.get("evidence_summary", ""),
        evidence_quotes=doc.get("evidence_quotes", []),
        analysis_mode=doc.get("analysis_mode", "rule_based"),
        review_status=ReviewStatus(doc.get("review_status", ReviewStatus.PENDING_REVIEW.value)),
        recruiter_notes=doc.get("recruiter_notes", ""),
        reviewed_at=doc.get("reviewed_at"),
        source_filename=doc.get("source_filename", ""),
        uploaded_at=doc.get("uploaded_at", datetime.now(timezone.utc)),
    )


async def _get_job_or_404(db: AsyncDatabase, job_id: str) -> dict:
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
    return job


@router.post(
    "/jobs/{job_id}/resumes",
    response_model=ResumeUploadBatchResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_resumes(
    job_id: str,
    files: list[UploadFile] = File(...),
) -> ResumeUploadBatchResponse:
    """Upload one or more PDF/DOCX resumes, extract candidate details, and score against the JD."""
    db = _require_db()
    job = await _get_job_or_404(db, job_id)

    if not files:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Please attach at least one PDF or DOCX resume file.",
        )

    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    results: list[UploadFileResult] = []
    processed_count = 0
    failed_count = 0

    for upload in files:
        safe_filename = Path(upload.filename or "resume").name
        ext = Path(safe_filename).suffix.lower()

        if ext not in ALLOWED_EXTENSIONS:
            failed_count += 1
            results.append(
                UploadFileResult(
                    filename=safe_filename,
                    status="failed",
                    error="Unsupported file type. Upload PDF or DOCX files only.",
                )
            )
            continue

        try:
            content = await upload.read()
            if not content:
                raise ValueError("Uploaded file is empty.")
            if len(content) > max_bytes:
                raise ValueError(
                    f"File exceeds maximum size of {settings.MAX_UPLOAD_MB} MB."
                )

            raw_text = extract_text_from_upload(safe_filename, content)
            if len(raw_text.strip()) < 30:
                raise ValueError(
                    "Could not extract readable text from this resume (it may be scanned or image-only)."
                )

            parsed = parse_resume(safe_filename, raw_text)
            analysis = await evaluate_candidate_against_job(job, parsed, raw_text)

            redacted_full_text = redact_pii_text(raw_text)
            redacted_lines = [redact_pii_text(ln) for ln in parsed["raw_lines"]]

            now = datetime.now(timezone.utc)
            doc = {
                "job_id": job_id,
                "job_title": job["title"],
                "full_name": parsed["full_name"],
                "raw_email": parsed["raw_email"],
                "raw_phone": parsed["raw_phone"],
                "summary": parsed["summary"],
                "years_experience": parsed["years_experience"],
                "experience_months": parsed["experience_months"],
                "experience_label": parsed["experience_label"],
                "is_likely_resume": parsed["is_likely_resume"],
                "education": parsed["education"],
                "experience": parsed["experience"],
                "technical_skills": parsed["technical_skills"],
                "soft_skills": parsed["soft_skills"],
                "projects": parsed["projects"],
                "certifications": parsed["certifications"],
                "raw_lines": redacted_lines,
                "redacted_text": redacted_full_text,
                "matched_skills": analysis["matched_skills"],
                "matched_required_skills": analysis["matched_required_skills"],
                "matched_preferred_skills": analysis["matched_preferred_skills"],
                "missing_skills": analysis["missing_skills"],
                "missing_preferred_skills": analysis["missing_preferred_skills"],
                "skill_evidence": analysis["skill_evidence"],
                "score_breakdown": analysis["score_breakdown"],
                "match_score": analysis["match_score"],
                "evidence_summary": analysis["evidence_summary"],
                "evidence_quotes": analysis["evidence_quotes"],
                "analysis_mode": analysis["analysis_mode"],
                "review_status": ReviewStatus.PENDING_REVIEW.value,
                "recruiter_notes": "",
                "reviewed_at": None,
                "source_filename": safe_filename,
                "uploaded_at": now,
            }

            inserted = await db.candidates.insert_one(doc)
            doc["_id"] = inserted.inserted_id
            processed_count += 1
            results.append(
                UploadFileResult(
                    filename=safe_filename,
                    status="processed",
                    candidate=_serialize_candidate(doc, reveal_pii=False),
                )
            )
            logger.info(
                "Processed resume '%s' for job %s (score=%.1f, mode=%s)",
                safe_filename,
                job_id,
                analysis["match_score"],
                analysis["analysis_mode"],
            )
        except Exception as exc:
            failed_count += 1
            logger.warning("Failed to process resume '%s': %s", safe_filename, exc)
            results.append(
                UploadFileResult(
                    filename=safe_filename,
                    status="failed",
                    error=str(exc),
                )
            )
        finally:
            await upload.close()

    return ResumeUploadBatchResponse(
        job_id=job_id,
        job_title=job["title"],
        total_files=len(files),
        processed_count=processed_count,
        failed_count=failed_count,
        results=results,
    )


@router.get("/jobs/{job_id}/candidates", response_model=list[CandidateProfile])
async def list_job_candidates(
    job_id: str,
    status_filter: Optional[ReviewStatus] = Query(default=None, alias="status"),
) -> list[CandidateProfile]:
    """Return all candidates for a job ranked from highest to lowest matching score."""
    db = _require_db()
    await _get_job_or_404(db, job_id)

    query: dict = {"job_id": job_id}
    if status_filter is not None:
        query["review_status"] = status_filter.value

    cursor = db.candidates.find(query).sort([("match_score", -1), ("uploaded_at", -1)])
    candidates: list[CandidateProfile] = []
    rank = 1
    async for doc in cursor:
        candidates.append(_serialize_candidate(doc, rank=rank, reveal_pii=False))
        rank += 1
    return candidates


@router.get("/candidates", response_model=list[CandidateProfile])
async def list_all_candidates(
    job_id: Optional[str] = Query(default=None),
    status_filter: Optional[ReviewStatus] = Query(default=None, alias="status"),
) -> list[CandidateProfile]:
    """List candidates across jobs (or filtered by job_id/status), ranked highest to lowest."""
    db = _require_db()
    query: dict = {}
    if job_id:
        if not ObjectId.is_valid(job_id):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Invalid job ID format.",
            )
        query["job_id"] = job_id
    if status_filter is not None:
        query["review_status"] = status_filter.value

    cursor = db.candidates.find(query).sort([("match_score", -1), ("uploaded_at", -1)])
    candidates: list[CandidateProfile] = []
    rank = 1
    async for doc in cursor:
        candidates.append(_serialize_candidate(doc, rank=rank, reveal_pii=False))
        rank += 1
    return candidates


@router.get("/candidates/{candidate_id}", response_model=CandidateProfile)
async def get_candidate(
    candidate_id: str,
    reveal_pii: bool = Query(default=False),
) -> CandidateProfile:
    """Fetch a detailed candidate profile. Raw email/phone are only returned when reveal_pii=true."""
    db = _require_db()
    if not ObjectId.is_valid(candidate_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid candidate ID format.",
        )
    doc = await db.candidates.find_one({"_id": ObjectId(candidate_id)})
    if doc is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidate not found.",
        )
    return _serialize_candidate(doc, reveal_pii=reveal_pii)


@router.patch("/candidates/{candidate_id}/review", response_model=CandidateProfile)
async def update_candidate_review(
    candidate_id: str,
    payload: ReviewUpdateRequest,
) -> CandidateProfile:
    """Update recruiter review status (shortlisted / human_review / pending_review) and notes."""
    db = _require_db()
    if not ObjectId.is_valid(candidate_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid candidate ID format.",
        )

    update_fields: dict = {
        "review_status": payload.review_status.value,
        "reviewed_at": datetime.now(timezone.utc),
    }
    if payload.recruiter_notes is not None:
        update_fields["recruiter_notes"] = payload.recruiter_notes.strip()

    updated = await db.candidates.find_one_and_update(
        {"_id": ObjectId(candidate_id)},
        {"$set": update_fields},
        return_document=True,
    )
    if updated is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidate not found.",
        )
    return _serialize_candidate(updated, reveal_pii=False)


@router.post("/jobs/{job_id}/reanalyze", response_model=list[CandidateProfile])
async def reanalyze_job_candidates(job_id: str) -> list[CandidateProfile]:
    """Re-evaluate all candidates for a job against its current Job Description and LLM settings."""
    db = _require_db()
    job = await _get_job_or_404(db, job_id)

    cursor = db.candidates.find({"job_id": job_id})
    async for doc in cursor:
        redacted_text = doc.get("redacted_text", "")
        filename = doc.get("source_filename", "resume")
        # Re-parse from stored redacted_text so parser upgrades immediately improve existing records
        # while preserving original contact fields, review_status, and recruiter_notes.
        if redacted_text:
            parsed = parse_resume(filename, redacted_text)
            # Keep previously captured valid name if header was outside redacted text
            if parsed["full_name"] == "Unnamed Candidate" and doc.get("full_name"):
                parsed["full_name"] = doc["full_name"]
            redacted_lines = [redact_pii_text(ln) for ln in parsed["raw_lines"]]
        else:
            parsed = {
                "full_name": doc.get("full_name", "Unnamed Candidate"),
                "summary": doc.get("summary", ""),
                "education": doc.get("education", []),
                "experience": doc.get("experience", []),
                "technical_skills": doc.get("technical_skills", []),
                "soft_skills": doc.get("soft_skills", []),
                "projects": doc.get("projects", []),
                "certifications": doc.get("certifications", []),
                "years_experience": doc.get("years_experience", 0.0),
                "experience_months": doc.get("experience_months", 0),
                "experience_label": doc.get("experience_label", "Not specified"),
                "is_likely_resume": bool(doc.get("is_likely_resume", True)),
                "raw_lines": [redact_pii_text(ln) for ln in doc.get("raw_lines", [])],
            }
            redacted_lines = parsed["raw_lines"]

        analysis = await evaluate_candidate_against_job(job, parsed, redacted_text)
        await db.candidates.update_one(
            {"_id": doc["_id"]},
            {
                "$set": {
                    "full_name": parsed["full_name"],
                    "summary": parsed["summary"],
                    "years_experience": parsed["years_experience"],
                    "experience_months": parsed["experience_months"],
                    "experience_label": parsed["experience_label"],
                    "is_likely_resume": parsed["is_likely_resume"],
                    "education": parsed["education"],
                    "experience": parsed["experience"],
                    "technical_skills": parsed["technical_skills"],
                    "soft_skills": parsed["soft_skills"],
                    "projects": parsed["projects"],
                    "certifications": parsed["certifications"],
                    "raw_lines": redacted_lines,
                    "matched_skills": analysis["matched_skills"],
                    "matched_required_skills": analysis["matched_required_skills"],
                    "matched_preferred_skills": analysis["matched_preferred_skills"],
                    "missing_skills": analysis["missing_skills"],
                    "missing_preferred_skills": analysis["missing_preferred_skills"],
                    "skill_evidence": analysis["skill_evidence"],
                    "score_breakdown": analysis["score_breakdown"],
                    "match_score": analysis["match_score"],
                    "evidence_summary": analysis["evidence_summary"],
                    "evidence_quotes": analysis["evidence_quotes"],
                    "analysis_mode": analysis["analysis_mode"],
                }
            },
        )

    return await list_job_candidates(job_id=job_id, status_filter=None)


@router.delete("/candidates/{candidate_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_candidate(candidate_id: str) -> None:
    """Remove a candidate record from MongoDB."""
    db = _require_db()
    if not ObjectId.is_valid(candidate_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid candidate ID format.",
        )
    result = await db.candidates.delete_one({"_id": ObjectId(candidate_id)})
    if result.deleted_count == 0:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Candidate not found.",
        )
