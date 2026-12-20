from __future__ import annotations

import json
import logging
import re
from typing import Any, Optional

import httpx

from app.core.config import settings
from app.core.privacy import redact_pii_text
from app.services.resume_parser import extract_skills_from_text

logger = logging.getLogger(__name__)


def _clean_bullets(text: str, max_items: int = 8) -> list[str]:
    """Split a JD block into concise, clean bullet points."""
    raw_lines = re.split(r"[\n;]+", text or "")
    bullets: list[str] = []
    seen: set[str] = set()
    for line in raw_lines:
        cleaned = re.sub(r"^[\s\u2022\u2023\-\*\•·\d\.\)]+", "", line).strip()
        if len(cleaned) >= 18:
            # Split very long single-line paragraphs into sentences.
            if len(cleaned) > 190 and ". " in cleaned:
                for sent in re.split(r"(?<=[.!?])\s+", cleaned):
                    s = sent.strip()
                    if len(s) >= 18 and s.lower() not in seen:
                        seen.add(s.lower())
                        bullets.append(s)
                        if len(bullets) >= max_items:
                            return bullets
            elif cleaned.lower() not in seen:
                seen.add(cleaned.lower())
                bullets.append(cleaned)
        if len(bullets) >= max_items:
            break
    return bullets


def recommend_job_platforms(job: dict[str, Any]) -> list[dict[str, Any]]:
    """Recommend LinkedIn, Naukri, Indeed, and Internshala based on role attributes."""
    title = (job.get("title") or "").lower()
    emp_type = (job.get("employment_type") or "").lower()
    exp_level = (job.get("experience_level") or "").lower()
    dept = (job.get("department") or "").lower()
    location = (job.get("location") or "").lower()
    skills = [s.lower() for s in job.get("required_skills", [])]

    is_intern = "intern" in emp_type or "intern" in title or "fresher" in exp_level
    is_entry = "entry" in exp_level or "0-2" in exp_level or "junior" in title or is_intern
    is_senior = "senior" in exp_level or "lead" in exp_level or "5-8" in exp_level or "8+" in exp_level
    is_mid = "mid" in exp_level or "2-5" in exp_level
    is_tech = any(
        kw in dept or kw in title
        for kw in ("engineer", "developer", "data", "ai", "ml", "cloud", "devops", "software", "tech", "product", "qa")
    ) or len(skills) >= 2
    is_remote = "remote" in location
    is_india_hub = any(
        city in location
        for city in ("india", "bengaluru", "bangalore", "hyderabad", "pune", "mumbai", "chennai", "delhi", "noida", "gurgaon", "kolkata")
    )

    # LinkedIn
    li_score = 82
    if is_tech:
        li_score += 8
    if is_senior or is_mid:
        li_score += 7
    if is_remote:
        li_score += 2
    if is_intern:
        li_score -= 10
    li_score = max(55, min(98, li_score))

    # Naukri
    naukri_score = 76
    if is_india_hub or is_remote:
        naukri_score += 10
    if is_mid or is_senior:
        naukri_score += 8
    if is_tech:
        naukri_score += 3
    if is_intern:
        naukri_score -= 16
    naukri_score = max(50, min(97, naukri_score))

    # Indeed
    indeed_score = 78
    if is_entry or is_mid:
        indeed_score += 8
    if "contract" in emp_type or "part-time" in emp_type:
        indeed_score += 6
    if is_remote:
        indeed_score += 4
    if is_senior:
        indeed_score -= 6
    indeed_score = max(55, min(94, indeed_score))

    # Internshala
    internshala_score = 38
    if is_intern:
        internshala_score = 96
    elif is_entry:
        internshala_score = 84
    elif is_mid:
        internshala_score = 45
    else:
        internshala_score = 22

    def priority_for(score: int) -> str:
        if score >= 85:
            return "High"
        if score >= 65:
            return "Medium"
        return "Optional"

    recommendations = [
        {
            "platform": "LinkedIn",
            "suitability_score": li_score,
            "priority": priority_for(li_score),
            "best_for": "Passive professionals, tech & product roles, employer branding",
            "reason": (
                f"Strong reach for {job.get('experience_level', 'target')} {job.get('department', '')} "
                f"candidates with verifiable work history and skill endorsements."
            ),
            "posting_tip": "Use structured skill tags (top 5 required skills) and share the short post from your company page.",
        },
        {
            "platform": "Naukri",
            "suitability_score": naukri_score,
            "priority": priority_for(naukri_score),
            "best_for": "High-volume active job seekers across India (IT & corporate)",
            "reason": (
                f"High active candidate density matching {job.get('employment_type', 'Full-time')} "
                f"{job.get('department', '')} profiles"
                + (" in major Indian hiring hubs." if is_india_hub else " and hybrid/remote pipelines.")
            ),
            "posting_tip": "Include explicit years of experience, work mode (hybrid/remote), and exact technical keywords for search ranking.",
        },
        {
            "platform": "Indeed",
            "suitability_score": indeed_score,
            "priority": priority_for(indeed_score),
            "best_for": "Broad candidate funnels, fast hiring, entry to mid-level roles",
            "reason": (
                f"Delivers consistent inbound volume for {job.get('employment_type', 'Full-time')} roles "
                f"with straightforward mobile-friendly application flows."
            ),
            "posting_tip": "Keep the headline concise without internal jargon and state location/remote flexibility clearly in the first paragraph.",
        },
        {
            "platform": "Internshala",
            "suitability_score": internshala_score,
            "priority": priority_for(internshala_score),
            "best_for": "Internships, campus talent, freshers, and early-career hires",
            "reason": (
                "Ideal primary channel for internship and fresher hiring with active student applicants."
                if is_intern or is_entry
                else f"Better suited for internships and fresher pipelines than {job.get('experience_level', 'experienced')} roles."
            ),
            "posting_tip": (
                "Highlight mentorship, learning outcomes, stipend/CTC range, and practical project work."
                if is_intern or is_entry
                else "Consider Internshala if you open a parallel internship or trainee track for this team."
            ),
        },
    ]

    recommendations.sort(key=lambda item: item["suitability_score"], reverse=True)
    return recommendations


def _build_rule_based_posting(
    job: dict[str, Any],
    company_name: str,
    tone: str,
    company_overview: str,
    benefits: str,
    apply_instructions: str,
) -> tuple[str, str, str]:
    title = job.get("title", "Open Role")
    dept = job.get("department", "Engineering")
    location = job.get("location", "Remote / Hybrid")
    emp_type = job.get("employment_type", "Full-time")
    exp_level = job.get("experience_level", "Mid-level")
    desc = job.get("description", "").strip()

    req_skills = job.get("required_skills") or []
    pref_skills = job.get("preferred_skills") or []
    if not req_skills:
        inferred_tech, _ = extract_skills_from_text(f"{title}\n{desc}")
        req_skills = inferred_tech

    headline = f"{title} — {emp_type} | {location} ({company_name})"

    overview_text = (
        company_overview.strip()
        if company_overview.strip()
        else (
            f"{company_name} is hiring a {title} to join our {dept} team. "
            f"We value clear ownership, collaborative problem-solving, and evidence-backed execution."
        )
    )

    responsibilities = _clean_bullets(desc, max_items=6)
    if not responsibilities:
        responsibilities = [
            f"Contribute directly to {dept} initiatives and deliver high-quality outcomes.",
            "Collaborate closely with cross-functional teammates on design, delivery, and continuous improvement.",
        ]

    req_lines = [f"- Experience Level: {exp_level}"]
    if req_skills:
        req_lines.append(f"- Hands-on proficiency in: {', '.join(req_skills)}")
    req_lines.append(
        "- Strong communication, structured problem-solving, and ability to work effectively with a team."
    )

    pref_lines = []
    if pref_skills:
        pref_lines.append(f"- Familiarity with: {', '.join(pref_skills)}")
    pref_lines.append(
        "- Demonstrated project portfolio, open-source contributions, or relevant certifications."
    )

    benefits_block = (
        benefits.strip()
        if benefits.strip()
        else (
            "- Collaborative, inclusive engineering and hiring culture\n"
            "- Growth opportunities, mentorship, and learning support\n"
            f"- Flexible work setup ({location})"
        )
    )

    apply_block = (
        apply_instructions.strip()
        if apply_instructions.strip()
        else (
            "Submit your updated resume (PDF or DOCX) highlighting relevant projects, "
            "experience, and certifications. Every application is reviewed thoughtfully by our hiring team."
        )
    )

    tone_note = {
        "Energetic & Startup": "Move fast, build things that matter, and shape our core foundation from day one.",
        "Concise & Direct": "Clear scope, measurable impact, and direct collaboration with decision-makers.",
        "Formal & Corporate": "Join an established, quality-driven organization committed to operational excellence.",
    }.get(
        tone,
        "We welcome candidates from diverse backgrounds — if you are excited about this role, we encourage you to apply.",
    )

    full_posting = "\n".join(
        [
            f"# {headline}",
            "",
            f"**Department:** {dept}  |  **Type:** {emp_type}  |  **Level:** {exp_level}  |  **Location:** {location}",
            "",
            "## About the Role",
            overview_text,
            "",
            "## Key Responsibilities",
            *[f"- {b}" for b in responsibilities],
            "",
            "## Required Qualifications",
            *req_lines,
            "",
            "## Preferred Qualifications",
            *pref_lines,
            "",
            "## What We Offer",
            benefits_block,
            "",
            "## How to Apply",
            apply_block,
            "",
            f"*{tone_note}*",
        ]
    )

    skill_hashtags = " ".join(
        f"#{re.sub(r'[^A-Za-z0-9]', '', s)}" for s in req_skills[:4] if re.sub(r"[^A-Za-z0-9]", "", s)
    )
    social_post = (
        f"We're hiring a {title} at {company_name}!\n\n"
        f"Location: {location} | Type: {emp_type} | Level: {exp_level}\n"
        + (f"Key skills: {', '.join(req_skills[:6])}\n" if req_skills else "")
        + f"\n{overview_text}\n\n"
        f"Interested or know someone who'd be a great fit? Apply with your latest resume today!\n\n"
        f"#Hiring #Jobs #{re.sub(r'[^A-Za-z0-9]', '', dept) or 'Careers'} {skill_hashtags}".strip()
    )

    return headline, full_posting, social_post


async def _try_llm_posting(
    job: dict[str, Any],
    company_name: str,
    tone: str,
    company_overview: str,
    benefits: str,
    apply_instructions: str,
) -> Optional[tuple[str, str, str]]:
    api_key = settings.LLM_API_KEY.strip()
    if not api_key:
        return None

    endpoint = f"{settings.LLM_BASE_URL.rstrip('/')}/chat/completions"
    payload = {
        "company_name": company_name,
        "title": job.get("title", ""),
        "department": job.get("department", ""),
        "location": job.get("location", ""),
        "employment_type": job.get("employment_type", ""),
        "experience_level": job.get("experience_level", ""),
        "description": redact_pii_text(job.get("description", "")[:3000]),
        "required_skills": job.get("required_skills", []),
        "preferred_skills": job.get("preferred_skills", []),
        "tone": tone,
        "company_overview": redact_pii_text(company_overview),
        "benefits": redact_pii_text(benefits),
        "apply_instructions": redact_pii_text(apply_instructions),
    }

    system_prompt = (
        "You are an expert HR copywriter. Generate an inclusive, bias-free, professional job posting "
        "in strict JSON with exactly three string keys: 'headline', 'full_posting' (clean Markdown with "
        "About the Role, Key Responsibilities, Required Qualifications, Preferred Qualifications, What We Offer, "
        "and How to Apply), and 'social_post' (concise LinkedIn post with relevant hashtags). "
        "Do not invent salary numbers or fake benefits."
    )

    body = {
        "model": settings.LLM_MODEL,
        "temperature": 0.4,
        "max_tokens": 900,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(payload, ensure_ascii=False)},
        ],
    }

    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            res = await client.post(
                endpoint,
                headers={"Authorization": f"Bearer {api_key}", "Content-Type": "application/json"},
                json=body,
            )
            res.raise_for_status()
            content = res.json()["choices"][0]["message"]["content"].strip()
            # Strip optional markdown code fences
            content = re.sub(r"^```(?:json)?\s*|\s*```$", "", content, flags=re.IGNORECASE).strip()
            parsed = json.loads(content)
            headline = str(parsed.get("headline", "")).strip()
            full_posting = str(parsed.get("full_posting", "")).strip()
            social_post = str(parsed.get("social_post", "")).strip()
            if headline and full_posting and social_post:
                return headline, full_posting, social_post
    except (httpx.HTTPError, KeyError, ValueError, json.JSONDecodeError) as exc:
        logger.warning("LLM job posting unavailable, using rule-based generator: %s", exc)

    return None


async def generate_job_posting_bundle(
    job: dict[str, Any],
    company_name: str,
    tone: str,
    company_overview: str = "",
    benefits: str = "",
    apply_instructions: str = "",
) -> dict[str, Any]:
    """Generate a professional job posting, short social post, and ranked platform recommendations."""
    llm_result = await _try_llm_posting(
        job=job,
        company_name=company_name,
        tone=tone,
        company_overview=company_overview,
        benefits=benefits,
        apply_instructions=apply_instructions,
    )
    if llm_result:
        headline, full_posting, social_post = llm_result
        generation_mode = "llm"
    else:
        headline, full_posting, social_post = _build_rule_based_posting(
            job=job,
            company_name=company_name,
            tone=tone,
            company_overview=company_overview,
            benefits=benefits,
            apply_instructions=apply_instructions,
        )
        generation_mode = "rule_based"

    platforms = recommend_job_platforms(job)
    return {
        "headline": headline,
        "full_posting": full_posting,
        "social_post": social_post,
        "platform_recommendations": platforms,
        "generation_mode": generation_mode,
    }
