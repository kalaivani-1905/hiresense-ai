from __future__ import annotations

import csv
import io
from collections import Counter
from datetime import datetime, timezone
from typing import Any, Optional

import pymupdf
from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from pymongo.asynchronous.database import AsyncDatabase

from app.core.privacy import mask_email, mask_phone
from app.core.security import get_current_recruiter
from app.db.mongodb import get_database
from app.models.schemas import ReviewStatus

router = APIRouter(
    tags=["Analytics & Reports"],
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


def _csv_safe(value: Any) -> str:
    """Prevent CSV formula injection in spreadsheet tools."""
    text = "" if value is None else str(value)
    if text and text[0] in ("=", "+", "-", "@", "\t", "\r"):
        return "'" + text
    return text


def _validate_optional_job_id(job_id: Optional[str]) -> None:
    if job_id and not ObjectId.is_valid(job_id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid job ID format.",
        )


def _wrap_text(text: str, max_chars: int = 92) -> list[str]:
    """Simple word-wrapping helper for crisp PyMuPDF text layout."""
    cleaned = " ".join((text or "").split())
    if not cleaned:
        return []
    words = cleaned.split(" ")
    lines: list[str] = []
    current = ""
    for word in words:
        candidate = f"{current} {word}".strip()
        if len(candidate) <= max_chars:
            current = candidate
        else:
            if current:
                lines.append(current)
            current = word[:max_chars]
    if current:
        lines.append(current)
    return lines


def _build_pdf_report(
    company_name: str,
    scope_label: str,
    candidates: list[dict[str, Any]],
) -> bytes:
    """Render a privacy-safe multi-page PDF candidate evaluation report using PyMuPDF."""
    doc = pymupdf.open()
    page_w, page_h = 595, 842  # A4 portrait
    margin_x = 40
    y = 48

    def new_page() -> pymupdf.Page:
        nonlocal y
        page = doc.new_page(width=page_w, height=page_h)
        y = 48
        # Subtle footer
        page.insert_text(
            (margin_x, page_h - 24),
            f"HireSense AI Report | {company_name} | Masked PII | Human-in-the-Loop (no automated rejections)",
            fontsize=7.5,
            color=(0.45, 0.48, 0.54),
        )
        return page

    def ensure_space(page: pymupdf.Page, needed: float) -> pymupdf.Page:
        nonlocal y
        if y + needed > page_h - 46:
            return new_page()
        return page

    page = new_page()

    # Header band
    header_rect = pymupdf.Rect(margin_x, y, page_w - margin_x, y + 64)
    page.draw_rect(header_rect, color=(0.31, 0.27, 0.90), fill=(0.31, 0.27, 0.90))
    page.insert_text(
        (margin_x + 14, y + 25),
        "HireSense AI — Candidate Evaluation Report",
        fontsize=15,
        color=(1, 1, 1),
    )
    generated_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    page.insert_text(
        (margin_x + 14, y + 45),
        f"{company_name}  |  Scope: {scope_label}  |  Generated: {generated_at}",
        fontsize=8.5,
        color=(0.88, 0.90, 1),
    )
    y += 80

    # Summary strip
    total = len(candidates)
    shortlisted = sum(1 for c in candidates if c.get("review_status") == "shortlisted")
    human_rev = sum(1 for c in candidates if c.get("review_status") == "human_review")
    avg_score = (
        sum(float((c.get("score_breakdown") or {}).get("total_score", 0.0)) for c in candidates)
        / total
        if total
        else 0.0
    )

    page.draw_rect(
        pymupdf.Rect(margin_x, y, page_w - margin_x, y + 44),
        color=(0.85, 0.88, 0.92),
        fill=(0.97, 0.98, 0.99),
    )
    stats = [
        (f"Total Candidates: {total}", margin_x + 14),
        (f"Avg Match: {avg_score:.1f}%", margin_x + 145),
        (f"Shortlisted: {shortlisted}", margin_x + 265),
        (f"Human Review: {human_rev}", margin_x + 375),
    ]
    for label, x_pos in stats:
        page.insert_text((x_pos, y + 26), label, fontsize=9.5, color=(0.12, 0.16, 0.23))
    y += 60

    if not candidates:
        page.insert_text(
            (margin_x, y + 10),
            "No candidates match the selected job or review status filter.",
            fontsize=10,
            color=(0.4, 0.45, 0.52),
        )
    else:
        for idx, c in enumerate(candidates, start=1):
            sb = c.get("score_breakdown") or {}
            total_score = float(sb.get("total_score", 0.0))
            status_label = str(c.get("review_status", "pending_review")).replace("_", " ").title()
            email_masked = mask_email(c.get("raw_email")) or "Not detected"
            phone_masked = mask_phone(c.get("raw_phone")) or "Not detected"

            summary_lines = _wrap_text(c.get("evidence_summary", ""), max_chars=96)[:4]
            matched_str = ", ".join(c.get("matched_skills", [])[:12]) or "None"
            missing_str = ", ".join(c.get("missing_skills", [])[:10]) or "None"
            matched_lines = _wrap_text(f"Matched Skills: {matched_str}", max_chars=96)[:2]
            missing_lines = _wrap_text(f"Missing Required: {missing_str}", max_chars=96)[:2]
            notes_lines = (
                _wrap_text(f"Recruiter Notes: {c.get('recruiter_notes', '')}", max_chars=96)[:2]
                if c.get("recruiter_notes")
                else []
            )

            card_h = (
                58
                + (len(matched_lines) + len(missing_lines) + len(summary_lines) + len(notes_lines)) * 12
                + 14
            )
            page = ensure_space(page, card_h + 10)

            card_rect = pymupdf.Rect(margin_x, y, page_w - margin_x, y + card_h)
            page.draw_rect(card_rect, color=(0.86, 0.89, 0.93), fill=(1, 1, 1))

            # Title row
            name = str(c.get("full_name", "Unnamed Candidate"))[:48]
            job_title = str(c.get("job_title", ""))[:36]
            page.insert_text(
                (margin_x + 12, y + 19),
                f"#{idx}  {name}  ({status_label})",
                fontsize=11,
                color=(0.07, 0.09, 0.15),
            )
            page.insert_text(
                (page_w - margin_x - 80, y + 19),
                f"{total_score:.1f}%",
                fontsize=12,
                color=(0.31, 0.27, 0.90),
            )

            cy = y + 34
            page.insert_text(
                (margin_x + 12, cy),
                f"Role: {job_title}  |  Exp: ~{c.get('years_experience', 0)} yr(s)  |  Email: {email_masked}  |  Phone: {phone_masked}",
                fontsize=7.8,
                color=(0.39, 0.45, 0.54),
            )
            cy += 13
            req_sc = float(sb.get("required_skills_score", sb.get("skills_score", 0)))
            edu_sc = float(sb.get("education_score", sb.get("qualifications_score", 0)))
            pref_sc = float(sb.get("preferred_skills_score", 0))
            page.insert_text(
                (margin_x + 12, cy),
                (
                    f"Scores -> Req Skills: {req_sc:.1f} | Exp: {float(sb.get('experience_score', 0)):.1f} | "
                    f"Proj: {float(sb.get('projects_score', 0)):.1f} | Edu: {edu_sc:.1f} | Pref: {pref_sc:.1f}"
                ),
                fontsize=7.8,
                color=(0.20, 0.25, 0.33),
            )
            cy += 14

            for line in matched_lines:
                page.insert_text((margin_x + 12, cy), line, fontsize=8, color=(0.02, 0.47, 0.34))
                cy += 12
            for line in missing_lines:
                page.insert_text((margin_x + 12, cy), line, fontsize=8, color=(0.71, 0.33, 0.04))
                cy += 12
            for line in summary_lines:
                page.insert_text((margin_x + 12, cy), line, fontsize=8, color=(0.25, 0.30, 0.38))
                cy += 12
            for line in notes_lines:
                page.insert_text((margin_x + 12, cy), line, fontsize=8, color=(0.31, 0.27, 0.90))
                cy += 12

            y += card_h + 10

    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


@router.get("/analytics/summary")
async def get_analytics_summary(
    job_id: Optional[str] = Query(default=None),
) -> dict[str, Any]:
    """Return live recruitment analytics computed from MongoDB."""
    db = _require_db()
    _validate_optional_job_id(job_id)

    job_query: dict[str, Any] = {"_id": ObjectId(job_id)} if job_id else {}
    cand_query: dict[str, Any] = {"job_id": job_id} if job_id else {}
    posting_query: dict[str, Any] = {"job_id": job_id} if job_id else {}

    jobs = [doc async for doc in db.jobs.find(job_query).sort("created_at", -1)]
    candidates = [doc async for doc in db.candidates.find(cand_query)]
    total_postings = await db.job_postings.count_documents(posting_query)

    total_candidates = len(candidates)
    shortlisted_count = sum(1 for c in candidates if c.get("review_status") == "shortlisted")
    human_review_count = sum(1 for c in candidates if c.get("review_status") == "human_review")
    pending_review_count = sum(1 for c in candidates if c.get("review_status") == "pending_review")

    if total_candidates > 0:
        avg_match_score = round(
            sum(float((c.get("score_breakdown") or {}).get("total_score", 0.0)) for c in candidates)
            / total_candidates,
            1,
        )
        avg_experience_years = round(
            sum(float(c.get("years_experience", 0.0)) for c in candidates) / total_candidates,
            1,
        )
        shortlist_rate = round((shortlisted_count / total_candidates) * 100.0, 1)
        dimension_averages = {
            "required_skills": round(
                sum(
                    float((c.get("score_breakdown") or {}).get("required_skills_score", (c.get("score_breakdown") or {}).get("skills_score", 0.0)))
                    for c in candidates
                )
                / total_candidates,
                1,
            ),
            "experience": round(
                sum(float((c.get("score_breakdown") or {}).get("experience_score", 0.0)) for c in candidates)
                / total_candidates,
                1,
            ),
            "projects": round(
                sum(float((c.get("score_breakdown") or {}).get("projects_score", 0.0)) for c in candidates)
                / total_candidates,
                1,
            ),
            "education": round(
                sum(
                    float((c.get("score_breakdown") or {}).get("education_score", (c.get("score_breakdown") or {}).get("qualifications_score", 0.0)))
                    for c in candidates
                )
                / total_candidates,
                1,
            ),
            "preferred_skills": round(
                sum(float((c.get("score_breakdown") or {}).get("preferred_skills_score", 0.0)) for c in candidates)
                / total_candidates,
                1,
            ),
        }
    else:
        avg_match_score = 0.0
        avg_experience_years = 0.0
        shortlist_rate = 0.0
        dimension_averages = {
            "required_skills": 0.0,
            "experience": 0.0,
            "projects": 0.0,
            "education": 0.0,
            "preferred_skills": 0.0,
        }

    buckets = [
        {"range": "0-39%", "count": 0},
        {"range": "40-59%", "count": 0},
        {"range": "60-79%", "count": 0},
        {"range": "80-100%", "count": 0},
    ]
    matched_counter: Counter[str] = Counter()
    missing_counter: Counter[str] = Counter()
    pdf_count = 0
    docx_count = 0

    for c in candidates:
        score = float((c.get("score_breakdown") or {}).get("total_score", 0.0))
        if score >= 80:
            buckets[3]["count"] += 1
        elif score >= 60:
            buckets[2]["count"] += 1
        elif score >= 40:
            buckets[1]["count"] += 1
        else:
            buckets[0]["count"] += 1

        for skill in c.get("matched_skills", []):
            matched_counter[skill] += 1
        for skill in c.get("missing_skills", []):
            missing_counter[skill] += 1

        fname = str(c.get("source_filename", "")).lower()
        if fname.endswith(".pdf"):
            pdf_count += 1
        elif fname.endswith(".docx"):
            docx_count += 1

    # Breakdown per job
    job_stats: dict[str, dict[str, Any]] = {}
    for job in jobs:
        jid = str(job["_id"])
        job_stats[jid] = {
            "job_id": jid,
            "job_title": job["title"],
            "department": job.get("department", "Engineering"),
            "candidate_count": 0,
            "shortlisted_count": 0,
            "human_review_count": 0,
            "score_sum": 0.0,
        }
    for c in candidates:
        jid = c.get("job_id", "")
        if jid in job_stats:
            job_stats[jid]["candidate_count"] += 1
            job_stats[jid]["score_sum"] += float((c.get("score_breakdown") or {}).get("total_score", 0.0))
            if c.get("review_status") == "shortlisted":
                job_stats[jid]["shortlisted_count"] += 1
            elif c.get("review_status") == "human_review":
                job_stats[jid]["human_review_count"] += 1

    candidates_by_job = [
        {
            "job_id": row["job_id"],
            "job_title": row["job_title"],
            "department": row["department"],
            "candidate_count": row["candidate_count"],
            "shortlisted_count": row["shortlisted_count"],
            "human_review_count": row["human_review_count"],
            "avg_score": round(row["score_sum"] / row["candidate_count"], 1)
            if row["candidate_count"]
            else 0.0,
        }
        for row in job_stats.values()
    ]

    return {
        "totals": {
            "total_jobs": len(jobs),
            "total_candidates": total_candidates,
            "shortlisted_count": shortlisted_count,
            "human_review_count": human_review_count,
            "pending_review_count": pending_review_count,
            "total_postings": total_postings,
            "avg_match_score": avg_match_score,
            "avg_experience_years": avg_experience_years,
            "shortlist_rate": shortlist_rate,
        },
        "file_types": {"pdf": pdf_count, "docx": docx_count},
        "score_distribution": buckets,
        "dimension_averages": dimension_averages,
        "status_breakdown": [
            {"status": "Shortlisted", "count": shortlisted_count},
            {"status": "Human Review", "count": human_review_count},
            {"status": "Pending Review", "count": pending_review_count},
        ],
        "top_matched_skills": [
            {"skill": skill, "count": count} for skill, count in matched_counter.most_common(10)
        ],
        "top_missing_skills": [
            {"skill": skill, "count": count} for skill, count in missing_counter.most_common(10)
        ],
        "candidates_by_job": candidates_by_job,
    }


async def _fetch_report_candidates(
    db: AsyncDatabase,
    job_id: Optional[str],
    status_filter: Optional[ReviewStatus],
) -> tuple[list[dict[str, Any]], str]:
    _validate_optional_job_id(job_id)
    query: dict[str, Any] = {}
    scope_label = "All Jobs"
    if job_id:
        job = await db.jobs.find_one({"_id": ObjectId(job_id)}, {"title": 1})
        if job is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Job description not found.",
            )
        query["job_id"] = job_id
        scope_label = job["title"]
    if status_filter is not None:
        query["review_status"] = status_filter.value
        scope_label = f"{scope_label} ({status_filter.value.replace('_', ' ').title()})"

    cursor = db.candidates.find(query).sort([("match_score", -1), ("uploaded_at", -1)])
    candidates = [doc async for doc in cursor]
    return candidates, scope_label


@router.get("/reports/candidates/csv")
async def export_candidates_csv(
    job_id: Optional[str] = Query(default=None),
    status_filter: Optional[ReviewStatus] = Query(default=None, alias="status"),
) -> StreamingResponse:
    """Download a privacy-safe CSV candidate evaluation report (PII masked)."""
    db = _require_db()
    candidates, _ = await _fetch_report_candidates(db, job_id, status_filter)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(
        [
            "Rank",
            "Full Name",
            "Email (Masked)",
            "Phone (Masked)",
            "Job Title",
            "Total Score (%)",
            "Required Skills Score",
            "Experience Score",
            "Projects Score",
            "Education Score",
            "Preferred Skills Score",
            "Experience",
            "Matched Skills",
            "Missing Required Skills",
            "Review Status",
            "Evidence Summary",
            "Recruiter Notes",
            "Source File",
            "Uploaded At (UTC)",
        ]
    )

    for rank, c in enumerate(candidates, start=1):
        sb = c.get("score_breakdown") or {}
        uploaded_at = c.get("uploaded_at")
        uploaded_str = (
            uploaded_at.strftime("%Y-%m-%d %H:%M") if hasattr(uploaded_at, "strftime") else str(uploaded_at or "")
        )
        writer.writerow(
            [
                rank,
                _csv_safe(c.get("full_name", "")),
                _csv_safe(mask_email(c.get("raw_email")) or ""),
                _csv_safe(mask_phone(c.get("raw_phone")) or ""),
                _csv_safe(c.get("job_title", "")),
                round(float(sb.get("total_score", 0.0)), 1),
                round(float(sb.get("required_skills_score", sb.get("skills_score", 0.0))), 1),
                round(float(sb.get("experience_score", 0.0)), 1),
                round(float(sb.get("projects_score", 0.0)), 1),
                round(float(sb.get("education_score", sb.get("qualifications_score", 0.0))), 1),
                round(float(sb.get("preferred_skills_score", 0.0)), 1),
                _csv_safe(c.get("experience_label") or f"{c.get('years_experience', 0)} yrs"),
                _csv_safe("; ".join(c.get("matched_skills", []))),
                _csv_safe("; ".join(c.get("missing_skills", []))),
                _csv_safe(c.get("review_status", "pending_review")),
                _csv_safe(c.get("evidence_summary", "")),
                _csv_safe(c.get("recruiter_notes", "")),
                _csv_safe(c.get("source_filename", "")),
                _csv_safe(uploaded_str),
            ]
        )

    csv_bytes = output.getvalue().encode("utf-8-sig")
    filename = f"hiresense_candidates_report_{datetime.now(timezone.utc).strftime('%Y%m%d')}.csv"
    return StreamingResponse(
        iter([csv_bytes]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )


@router.get("/reports/candidates/pdf")
async def export_candidates_pdf(
    job_id: Optional[str] = Query(default=None),
    status_filter: Optional[ReviewStatus] = Query(default=None, alias="status"),
    current_recruiter: dict[str, Any] = Depends(get_current_recruiter),
) -> StreamingResponse:
    """Download a formatted, privacy-safe PDF candidate evaluation report (PII masked)."""
    db = _require_db()
    candidates, scope_label = await _fetch_report_candidates(db, job_id, status_filter)
    company_name = current_recruiter.get("company_name", "Hiring Team")

    pdf_bytes = _build_pdf_report(company_name, scope_label, candidates)
    filename = f"hiresense_candidates_report_{datetime.now(timezone.utc).strftime('%Y%m%d')}.pdf"
    return StreamingResponse(
        iter([pdf_bytes]),
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
