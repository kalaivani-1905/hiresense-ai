from __future__ import annotations

import json
import logging
from typing import Any, Optional

import httpx

from app.core.config import settings
from app.core.privacy import redact_pii_text

logger = logging.getLogger(__name__)


def get_llm_config_summary() -> dict[str, Any]:
    """Return non-sensitive LLM configuration status (never exposes API keys)."""
    api_key_present = bool(settings.LLM_API_KEY.strip())
    provider = settings.LLM_PROVIDER.strip() or "openai"
    model = settings.LLM_MODEL.strip() or "gpt-4o-mini"
    if not api_key_present:
        return {
            "llm_configured": False,
            "llm_provider": provider,
            "llm_model": model,
            "llm_status": "unconfigured",
            "llm_message": (
                "LLM_API_KEY is not set in backend/.env. Using transparent rule-based fallback mode."
            ),
        }
    return {
        "llm_configured": True,
        "llm_provider": provider,
        "llm_model": model,
        "llm_status": "configured",
        "llm_message": f"LLM configured ({provider} / {model}). Use connection check to verify live reachability.",
    }


async def validate_llm_connection() -> dict[str, Any]:
    """Actively test connectivity to the configured OpenAI-compatible LLM endpoint.

    Never returns or logs the API key.
    """
    summary = get_llm_config_summary()
    api_key = settings.LLM_API_KEY.strip()
    if not api_key:
        return {
            "ok": False,
            "status": "unconfigured",
            "provider": summary["llm_provider"],
            "model": summary["llm_model"],
            "message": (
                "No LLM_API_KEY configured in backend/.env. Set LLM_API_KEY, LLM_BASE_URL, "
                "and LLM_MODEL, then restart the backend. Fallback mode remains active."
            ),
        }

    base_url = settings.LLM_BASE_URL.rstrip("/")
    endpoint = f"{base_url}/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    body = {
        "model": settings.LLM_MODEL,
        "temperature": 0,
        "max_tokens": 8,
        "messages": [{"role": "user", "content": "Reply with OK"}],
    }

    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            response = await client.post(endpoint, headers=headers, json=body)
            if response.status_code == 401:
                return {
                    "ok": False,
                    "status": "auth_error",
                    "provider": summary["llm_provider"],
                    "model": summary["llm_model"],
                    "message": "LLM API rejected the configured key (HTTP 401). Check LLM_API_KEY in backend/.env.",
                }
            if response.status_code == 404:
                return {
                    "ok": False,
                    "status": "model_error",
                    "provider": summary["llm_provider"],
                    "model": summary["llm_model"],
                    "message": "Endpoint or model not found (HTTP 404). Verify LLM_BASE_URL and LLM_MODEL.",
                }
            response.raise_for_status()
            return {
                "ok": True,
                "status": "connected",
                "provider": summary["llm_provider"],
                "model": summary["llm_model"],
                "message": f"LLM connection verified ({summary['llm_provider']} / {summary['llm_model']}).",
            }
    except httpx.TimeoutException:
        return {
            "ok": False,
            "status": "timeout",
            "provider": summary["llm_provider"],
            "model": summary["llm_model"],
            "message": "LLM request timed out. Rule-based fallback mode remains active.",
        }
    except httpx.HTTPError as exc:
        logger.warning("LLM connection check failed: %s", type(exc).__name__)
        return {
            "ok": False,
            "status": "error",
            "provider": summary["llm_provider"],
            "model": summary["llm_model"],
            "message": f"Could not reach LLM API ({type(exc).__name__}). Rule-based fallback mode remains active.",
        }


async def generate_llm_evidence_summary(
    job_title: str,
    job_description: str,
    experience_level: str,
    candidate_data: dict[str, Any],
    score_breakdown: dict[str, Any],
    matched_skills: list[str],
    missing_skills: list[str],
    evidence_quotes: list[str],
) -> Optional[str]:
    """Call an OpenAI-compatible LLM endpoint using PII-redacted content only.

    Returns None when LLM_API_KEY is not configured or if the external call fails,
    allowing the matching engine to fall back cleanly to deterministic explanations.
    """
    api_key = settings.LLM_API_KEY.strip()
    if not api_key:
        return None

    base_url = settings.LLM_BASE_URL.rstrip("/")
    endpoint = f"{base_url}/chat/completions"

    redacted_evidence = [redact_pii_text(q) for q in evidence_quotes[:8]]
    redacted_jd = redact_pii_text(job_description[:2500])

    prompt_payload = {
        "role": job_title,
        "experience_level": experience_level,
        "job_description_excerpt": redacted_jd,
        "scores": score_breakdown,
        "matched_skills": matched_skills,
        "missing_skills": missing_skills,
        "education": [redact_pii_text(e) for e in candidate_data.get("education", [])[:4]],
        "experience_label": candidate_data.get("experience_label", "Not specified"),
        "projects_count": len(candidate_data.get("projects", [])),
        "certifications_count": len(candidate_data.get("certifications", [])),
        "evidence_quotes": redacted_evidence,
    }

    system_prompt = (
        "You are an ethical HR recruitment assistant. Summarize why this candidate "
        "may fit the role using ONLY the provided resume evidence quotes and scores. "
        "Be concise (3-4 sentences), factual, neutral, and transparent about both "
        "strengths and skill gaps. NEVER make unsupported assumptions about missing skills "
        "and NEVER recommend automatically rejecting the candidate; frame gaps as items "
        "for human recruiter verification."
    )

    body = {
        "model": settings.LLM_MODEL,
        "temperature": 0.2,
        "max_tokens": 260,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": json.dumps(prompt_payload, ensure_ascii=False)},
        ],
    }

    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    try:
        async with httpx.AsyncClient(timeout=20.0) as client:
            response = await client.post(endpoint, headers=headers, json=body)
            response.raise_for_status()
            data = response.json()
            choices = data.get("choices") or []
            if choices:
                content = choices[0].get("message", {}).get("content", "").strip()
                if content:
                    return content
    except (httpx.HTTPError, KeyError, ValueError) as exc:
        logger.warning("LLM explanation unavailable, falling back to rules: %s", type(exc).__name__)

    return None
