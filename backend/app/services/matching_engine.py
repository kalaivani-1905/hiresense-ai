from __future__ import annotations

import re
from typing import Any

from app.core.privacy import redact_pii_text
from app.models.schemas import ScoreBreakdown, ScoringWeights
from app.services.llm_service import generate_llm_evidence_summary
from app.services.resume_parser import extract_skills_from_text

STOP_WORDS = {
    "the", "and", "for", "with", "that", "this", "from", "will", "have", "your",
    "are", "you", "our", "work", "team", "role", "about", "using", "build", "strong",
    "experience", "skills", "required", "preferred", "knowledge", "ability", "years",
    "good", "must", "nice", "plus", "into", "over", "across", "their", "they", "more",
    "such", "high", "code", "data", "system", "systems", "development", "developer",
    "software", "engineering", "engineer", "candidate", "looking", "join", "help",
}

DEGREE_SIGNALS = [
    ("ph.d", 100.0), ("phd", 100.0), ("doctorate", 100.0),
    ("m.tech", 95.0), ("m.s", 95.0), ("m.sc", 92.0), ("mca", 92.0), ("mba", 90.0), ("master", 92.0), ("m.e", 92.0),
    ("b.tech", 85.0), ("b.e", 85.0), ("b.sc", 80.0), ("bca", 80.0), ("bachelor", 82.0), ("b.s", 82.0), ("b.com", 75.0), ("bba", 75.0),
    ("diploma", 65.0),
]


def _target_years(experience_level: str) -> float:
    low = experience_level.lower()
    if "entry" in low or "0-2" in low or "intern" in low or "fresher" in low:
        return 1.0
    if "mid" in low or "2-5" in low:
        return 3.0
    if "senior" in low or "5-8" in low:
        return 5.0
    if "lead" in low or "8+" in low:
        return 8.0
    match = re.search(r"(\d+)", low)
    return float(match.group(1)) if match else 2.0


def _tokenize(text: str) -> set[str]:
    tokens = re.findall(r"[a-zA-Z0-9+#\.]{2,}", text.lower())
    return {t for t in tokens if t not in STOP_WORDS}


def _dedupe_ci(items: list[str]) -> list[str]:
    seen: set[str] = set()
    out: list[str] = []
    for item in items:
        s = item.strip()
        if s and s.lower() not in seen:
            seen.add(s.lower())
            out.append(s)
    return out


def _skill_regex(skill: str) -> re.Pattern[str]:
    s_low = skill.strip().lower()
    escaped = re.escape(s_low)
    return re.compile(rf"(?<![A-Za-z0-9]){escaped}(?![A-Za-z0-9])", re.IGNORECASE)


def _skill_present(skill: str, candidate_skills_lower: set[str], raw_text_lower: str) -> bool:
    s_low = skill.strip().lower()
    if not s_low:
        return False
    if s_low in candidate_skills_lower:
        return True
    compact = s_low.replace(".js", "").replace(" ", "")
    for cand in candidate_skills_lower:
        if compact and compact == cand.replace(".js", "").replace(" ", ""):
            return True
    return _skill_regex(s_low).search(raw_text_lower) is not None


def _build_skill_evidence(
    matched_skills: list[str],
    raw_lines: list[str],
    experience_lines: list[str],
    project_lines: list[str],
    certification_lines: list[str],
) -> dict[str, list[str]]:
    """Map EVERY matched skill to up to 2 verbatim PII-redacted resume lines supporting it."""
    prioritized_lines = (
        [(ln, 3) for ln in experience_lines]
        + [(ln, 3) for ln in project_lines]
        + [(ln, 2) for ln in certification_lines]
        + [(ln, 1) for ln in raw_lines]
    )
    evidence_map: dict[str, list[str]] = {}
    for skill in matched_skills:
        s_low = skill.lower()
        compact = s_low.replace(".js", "").replace(" ", "")
        pat = _skill_regex(s_low)
        compact_pat = _skill_regex(compact) if compact and compact != s_low else None

        hits: list[tuple[int, str]] = []
        seen_line: set[str] = set()
        for line, weight in prioritized_lines:
            scrubbed = redact_pii_text(line).strip()
            if len(scrubbed) < 6 or len(scrubbed) > 260:
                continue
            key = scrubbed.lower()
            if key in seen_line:
                continue
            if pat.search(scrubbed) or (compact_pat and compact_pat.search(scrubbed)):
                seen_line.add(key)
                hits.append((weight, scrubbed))

        hits.sort(key=lambda pair: pair[0], reverse=True)
        evidence_map[skill] = [ln for _, ln in hits[:2]] if hits else []
    return evidence_map


def _collect_evidence_quotes(
    raw_lines: list[str],
    matched_skills: list[str],
    experience_lines: list[str],
    project_lines: list[str],
    education_lines: list[str],
    certification_lines: list[str],
    max_quotes: int = 8,
) -> list[str]:
    """Pull actual verbatim lines from the resume supporting skills, experience, projects, and education."""
    candidates: list[tuple[int, str]] = []
    matched_lower = [s.lower() for s in matched_skills]

    def consider(line: str, base_bonus: int = 0) -> None:
        scrubbed = redact_pii_text(line).strip()
        if len(scrubbed) < 12 or len(scrubbed) > 260:
            return
        low = scrubbed.lower()
        if low.startswith(("name:", "email:", "phone:", "address:")):
            return
        skill_hits = sum(1 for sk in matched_lower if sk in low)
        if skill_hits > 0 or base_bonus >= 2:
            score = skill_hits * 3 + base_bonus
            if re.search(
                r"\b(built|developed|designed|implemented|created|led|managed|optimized|reduced|increased|deployed|automated|engineered|worked|analyzed)\b",
                low,
            ):
                score += 2
            if re.search(r"\d+%|\d+x|\b\d+\s+(?:users|apis|services|models|projects|requests)\b", low):
                score += 2
            candidates.append((score, scrubbed))

    for ln in experience_lines:
        consider(ln, base_bonus=3)
    for ln in project_lines:
        consider(ln, base_bonus=2)
    for ln in education_lines[:3]:
        consider(ln, base_bonus=1)
    for ln in certification_lines[:3]:
        consider(ln, base_bonus=1)
    for ln in raw_lines:
        consider(ln, base_bonus=0)

    candidates.sort(key=lambda pair: pair[0], reverse=True)
    quotes: list[str] = []
    seen: set[str] = set()
    for _, line in candidates:
        key = line.lower()
        if key not in seen:
            seen.add(key)
            quotes.append(line)
        if len(quotes) >= max_quotes:
            break
    return quotes


def _build_rule_based_summary(
    job_title: str,
    breakdown: ScoreBreakdown,
    matched_required: list[str],
    matched_preferred: list[str],
    missing_required: list[str],
    missing_preferred: list[str],
    experience_label: str,
    target_years: float,
    project_count: int,
    cert_count: int,
    education: list[str],
    is_likely_resume: bool,
) -> str:
    parts: list[str] = []

    if not is_likely_resume:
        parts.append(
            "Document Notice: This upload lacks standard resume sections (experience, projects, skills, or certifications) and may be an academic report or non-resume file — please verify manually."
        )

    if breakdown.total_score >= 75:
        tier = "Strong evidence-based alignment"
    elif breakdown.total_score >= 50:
        tier = "Moderate alignment"
    else:
        tier = "Partial alignment (recommended for human review)"

    parts.append(
        f"{tier} for {job_title} with a transparent weighted score of {breakdown.total_score:.1f}/100."
    )

    if matched_required:
        shown = ", ".join(matched_required[:6])
        more = f" (+{len(matched_required) - 6} more)" if len(matched_required) > 6 else ""
        parts.append(f"Matched required skills with resume evidence: {shown}{more}.")
    else:
        parts.append("No explicit required skills were detected in the extracted text.")

    if matched_preferred:
        parts.append(f"Preferred skills found: {', '.join(matched_preferred[:4])}.")

    exp_sentence = (
        f"Experience duration extracted: {experience_label} (target ~{target_years:g}+ yr(s))."
        if experience_label != "Not specified"
        else f"Work or internship dates were not clearly detected (target ~{target_years:g}+ yr(s)); confirm directly with the candidate."
    )
    details: list[str] = []
    if project_count:
        details.append(f"{project_count} project line(s)")
    if cert_count:
        details.append(f"{cert_count} certification(s)")
    if education:
        details.append("education credentials listed")
    if details:
        parts.append(f"{exp_sentence} Found {', '.join(details)}.")
    else:
        parts.append(exp_sentence)

    gaps: list[str] = []
    if missing_required:
        gaps.append(f"required ({', '.join(missing_required[:6])})")
    if missing_preferred:
        gaps.append(f"preferred ({', '.join(missing_preferred[:4])})")
    if gaps:
        parts.append(
            f"Not explicitly mentioned in extracted text — verify during human review (absence does not confirm lack of ability): {'; '.join(gaps)}."
        )

    return " ".join(parts)


async def evaluate_candidate_against_job(
    job: dict[str, Any],
    parsed_resume: dict[str, Any],
    raw_text: str,
) -> dict[str, Any]:
    """Score a parsed resume against a JD using 5 transparent configurable weights (default 40/25/15/10/10)."""
    weights = ScoringWeights(**job.get("scoring_weights", {}))
    jd_text = job.get("description", "")
    jd_title = job.get("title", "Target Role")
    exp_level = job.get("experience_level", "Mid-level (2-5 yrs)")

    required_skills = _dedupe_ci(job.get("required_skills", []))
    preferred_skills = _dedupe_ci(job.get("preferred_skills", []))
    if not required_skills:
        inferred_tech, _ = extract_skills_from_text(f"{jd_title}\n{jd_text}")
        required_skills = inferred_tech

    req_lower_set = {s.lower() for s in required_skills}
    preferred_skills = [s for s in preferred_skills if s.lower() not in req_lower_set]

    candidate_skills = _dedupe_ci(
        parsed_resume.get("technical_skills", []) + parsed_resume.get("soft_skills", [])
    )
    cand_skills_lower = {s.lower() for s in candidate_skills}
    raw_text_lower = raw_text.lower()

    matched_required = [s for s in required_skills if _skill_present(s, cand_skills_lower, raw_text_lower)]
    missing_required = [s for s in required_skills if s not in matched_required]

    matched_preferred = [s for s in preferred_skills if _skill_present(s, cand_skills_lower, raw_text_lower)]
    missing_preferred = [s for s in preferred_skills if s not in matched_preferred]

    # 1. Required Skills score (0-100) — default 40% weight
    if required_skills:
        required_skills_score = (len(matched_required) / len(required_skills)) * 100.0
    else:
        jd_tokens = _tokenize(jd_text)
        res_tokens = _tokenize(raw_text)
        required_skills_score = min(100.0, (len(jd_tokens & res_tokens) / max(len(jd_tokens), 1)) * 160.0)

    # 2. Preferred Skills score (0-100) — default 10% weight
    # If JD specifies NO preferred skills, fold preferred_skills weight into required_skills
    # so the effective weights still sum to 100% with zero artificial score inflation.
    if preferred_skills:
        preferred_skills_score = (len(matched_preferred) / len(preferred_skills)) * 100.0
        effective_weights = weights
    else:
        preferred_skills_score = 0.0
        effective_weights = ScoringWeights(
            required_skills=round(weights.required_skills + weights.preferred_skills, 2),
            experience=weights.experience,
            projects=weights.projects,
            education=weights.education,
            preferred_skills=0.0,
        )

    # 3. Relevant Experience score (0-100) — default 25% weight
    years_exp = float(parsed_resume.get("years_experience", 0.0))
    exp_months = int(parsed_resume.get("experience_months", 0))
    exp_label = parsed_resume.get("experience_label", "Not specified")
    target_years = _target_years(exp_level)
    exp_lines = parsed_resume.get("experience", [])

    if exp_months > 0:
        actual_years = max(years_exp, exp_months / 12.0)
        duration_component = min(1.0, actual_years / target_years) * 70.0
        # Ensure real internships show meaningful credit above "no experience"
        if exp_lines:
            duration_component = max(duration_component, 25.0)
    elif exp_lines:
        duration_component = 25.0
    else:
        duration_component = 0.0

    jd_keywords = _tokenize(f"{jd_title} {jd_text}")
    exp_keywords = _tokenize(" ".join(exp_lines)) if exp_lines else set()
    if jd_keywords and exp_keywords:
        relevance_ratio = len(jd_keywords & exp_keywords) / max(min(len(jd_keywords), 20), 1)
        relevance_component = min(1.0, relevance_ratio) * 30.0
    else:
        relevance_component = 0.0
    experience_score = min(100.0, duration_component + relevance_component)

    # 4. Projects score (0-100) — default 15% weight
    projects = parsed_resume.get("projects", [])
    if projects:
        count_component = min(1.0, len(projects) / 4.0) * 45.0
        proj_text_lower = " ".join(projects).lower()
        all_target_skills = required_skills + preferred_skills
        if all_target_skills:
            proj_skill_hits = sum(
                1 for sk in all_target_skills if _skill_present(sk, set(), proj_text_lower)
            )
            proj_align = min(1.0, proj_skill_hits / max(min(len(all_target_skills), 4), 1)) * 55.0
        else:
            proj_tokens = _tokenize(" ".join(projects))
            proj_align = min(1.0, len(jd_keywords & proj_tokens) / max(min(len(jd_keywords), 15), 1)) * 55.0
        projects_score = min(100.0, count_component + proj_align)
    else:
        projects_score = 0.0

    # 5. Education score (0-100) — default 10% weight (degree signals + certifications bonus)
    education = parsed_resume.get("education", [])
    certifications = parsed_resume.get("certifications", [])
    edu_text = " ".join(education).lower() if education else ""
    edu_base = 0.0
    for token, score in DEGREE_SIGNALS:
        if token in edu_text:
            edu_base = max(edu_base, score * 0.8)  # Up to 80 pts from degree
    if edu_base == 0.0 and education:
        edu_base = 45.0
    cert_bonus = min(20.0, len(certifications) * 10.0)
    education_score = min(100.0, edu_base + cert_bonus)

    # Transparent weighted sum guaranteed in [0, 100]
    total_score = (
        required_skills_score * (effective_weights.required_skills / 100.0)
        + experience_score * (effective_weights.experience / 100.0)
        + projects_score * (effective_weights.projects / 100.0)
        + education_score * (effective_weights.education / 100.0)
        + preferred_skills_score * (effective_weights.preferred_skills / 100.0)
    )

    breakdown = ScoreBreakdown(
        required_skills_score=round(required_skills_score, 1),
        experience_score=round(experience_score, 1),
        projects_score=round(projects_score, 1),
        education_score=round(education_score, 1),
        preferred_skills_score=round(preferred_skills_score, 1),
        total_score=round(total_score, 1),
        weights_used=effective_weights,
    )

    matched_all = _dedupe_ci(matched_required + matched_preferred)
    raw_lines = parsed_resume.get("raw_lines", [])

    skill_evidence = _build_skill_evidence(
        matched_skills=matched_all,
        raw_lines=raw_lines,
        experience_lines=exp_lines,
        project_lines=projects,
        certification_lines=certifications,
    )

    evidence_quotes = _collect_evidence_quotes(
        raw_lines=raw_lines,
        matched_skills=matched_all,
        experience_lines=exp_lines,
        project_lines=projects,
        education_lines=education,
        certification_lines=certifications,
    )

    is_likely_resume = bool(parsed_resume.get("is_likely_resume", True))

    llm_summary = await generate_llm_evidence_summary(
        job_title=jd_title,
        job_description=jd_text,
        experience_level=exp_level,
        candidate_data=parsed_resume,
        score_breakdown=breakdown.model_dump(),
        matched_skills=matched_all,
        missing_skills=missing_required,
        evidence_quotes=evidence_quotes,
    )

    if llm_summary:
        evidence_summary = llm_summary
        analysis_mode = "llm"
    else:
        evidence_summary = _build_rule_based_summary(
            job_title=jd_title,
            breakdown=breakdown,
            matched_required=matched_required,
            matched_preferred=matched_preferred,
            missing_required=missing_required,
            missing_preferred=missing_preferred,
            experience_label=exp_label,
            target_years=target_years,
            project_count=len(projects),
            cert_count=len(certifications),
            education=education,
            is_likely_resume=is_likely_resume,
        )
        analysis_mode = "rule_based"

    return {
        "matched_skills": matched_all,
        "matched_required_skills": matched_required,
        "matched_preferred_skills": matched_preferred,
        "missing_skills": missing_required,
        "missing_preferred_skills": missing_preferred,
        "skill_evidence": skill_evidence,
        "score_breakdown": breakdown.model_dump(),
        "match_score": breakdown.total_score,
        "evidence_summary": evidence_summary,
        "evidence_quotes": evidence_quotes,
        "analysis_mode": analysis_mode,
        "effective_required_skills": required_skills,
    }
