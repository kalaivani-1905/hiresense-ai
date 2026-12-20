from datetime import datetime, timezone
from enum import Enum
from typing import Any, Optional
from pydantic import BaseModel, Field, model_validator


class ReviewStatus(str, Enum):
    """Recruiter review states. AI never automatically rejects candidates."""

    PENDING_REVIEW = "pending_review"
    HUMAN_REVIEW = "human_review"
    SHORTLISTED = "shortlisted"


class ScoringWeights(BaseModel):
    """Transparent 5-dimension weights for candidate matching (must sum to 100)."""

    required_skills: float = Field(default=40.0, ge=0, le=100)
    experience: float = Field(default=25.0, ge=0, le=100)
    projects: float = Field(default=15.0, ge=0, le=100)
    education: float = Field(default=10.0, ge=0, le=100)
    preferred_skills: float = Field(default=10.0, ge=0, le=100)

    @model_validator(mode="before")
    @classmethod
    def normalize_legacy_weights(cls, data: Any) -> Any:
        """Convert legacy 4-key weights (skills/qualifications) seamlessly."""
        if not isinstance(data, dict):
            return data
        if "required_skills" in data or "preferred_skills" in data or "education" in data:
            return data
        if "skills" in data or "qualifications" in data:
            skills = float(data.get("skills", 45.0))
            quals = float(data.get("qualifications", 15.0))
            return {
                "required_skills": round(skills * (40.0 / 50.0), 1) if skills == 50.0 else 40.0,
                "experience": float(data.get("experience", 25.0)),
                "projects": float(data.get("projects", 15.0)),
                "education": 10.0 if quals == 15.0 else round(quals, 1),
                "preferred_skills": 10.0,
            }
        return data


class JobCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=150)
    department: str = Field(default="Engineering", max_length=100)
    location: str = Field(default="Remote / Hybrid", max_length=120)
    employment_type: str = Field(default="Full-time", max_length=50)
    experience_level: str = Field(default="Mid-level (2-5 yrs)", max_length=60)
    description: str = Field(..., min_length=20, max_length=15000)
    required_skills: list[str] = Field(default_factory=list)
    preferred_skills: list[str] = Field(default_factory=list)
    scoring_weights: ScoringWeights = Field(default_factory=ScoringWeights)


class JobUpdateRequest(JobCreateRequest):
    """Payload for editing an existing Job Description."""


class JobResponse(BaseModel):
    id: str
    title: str
    department: str
    location: str
    employment_type: str
    experience_level: str
    description: str
    required_skills: list[str]
    preferred_skills: list[str]
    scoring_weights: ScoringWeights
    candidate_count: int = 0
    created_at: datetime
    updated_at: datetime


class ScoreBreakdown(BaseModel):
    required_skills_score: float = 0.0
    experience_score: float = 0.0
    projects_score: float = 0.0
    education_score: float = 0.0
    preferred_skills_score: float = 0.0
    total_score: float = 0.0
    weights_used: ScoringWeights = Field(default_factory=ScoringWeights)

    @model_validator(mode="before")
    @classmethod
    def normalize_legacy_breakdown(cls, data: Any) -> Any:
        if not isinstance(data, dict):
            return data
        if "required_skills_score" in data or "education_score" in data:
            return data
        if "skills_score" in data or "qualifications_score" in data:
            return {
                "required_skills_score": float(data.get("skills_score", 0.0)),
                "experience_score": float(data.get("experience_score", 0.0)),
                "projects_score": float(data.get("projects_score", 0.0)),
                "education_score": float(data.get("qualifications_score", 0.0)),
                "preferred_skills_score": 0.0,
                "total_score": float(data.get("total_score", 0.0)),
                "weights_used": data.get("weights_used", {}),
            }
        return data


class CandidateProfile(BaseModel):
    """Core candidate schema for resume extraction, matching, and human review."""

    id: str
    job_id: str
    job_title: Optional[str] = None
    rank: Optional[int] = None
    full_name: str
    email_masked: Optional[str] = None
    phone_masked: Optional[str] = None
    email_revealed: Optional[str] = None
    phone_revealed: Optional[str] = None
    summary: str = ""
    years_experience: float = 0.0
    experience_months: int = 0
    experience_label: str = "Not specified"
    is_likely_resume: bool = True
    education: list[str] = Field(default_factory=list)
    experience: list[str] = Field(default_factory=list)
    technical_skills: list[str] = Field(default_factory=list)
    soft_skills: list[str] = Field(default_factory=list)
    projects: list[str] = Field(default_factory=list)
    certifications: list[str] = Field(default_factory=list)
    matched_skills: list[str] = Field(default_factory=list)
    matched_required_skills: list[str] = Field(default_factory=list)
    matched_preferred_skills: list[str] = Field(default_factory=list)
    missing_skills: list[str] = Field(default_factory=list)
    missing_preferred_skills: list[str] = Field(default_factory=list)
    skill_evidence: dict[str, list[str]] = Field(default_factory=dict)
    score_breakdown: ScoreBreakdown = Field(default_factory=ScoreBreakdown)
    evidence_summary: str = ""
    evidence_quotes: list[str] = Field(default_factory=list)
    analysis_mode: str = "rule_based"
    review_status: ReviewStatus = ReviewStatus.PENDING_REVIEW
    recruiter_notes: str = ""
    reviewed_at: Optional[datetime] = None
    source_filename: str = ""
    uploaded_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ReviewUpdateRequest(BaseModel):
    review_status: ReviewStatus
    recruiter_notes: Optional[str] = Field(default=None, max_length=3000)


class UploadFileResult(BaseModel):
    filename: str
    status: str  # "processed" or "failed"
    candidate: Optional[CandidateProfile] = None
    error: Optional[str] = None


class ResumeUploadBatchResponse(BaseModel):
    job_id: str
    job_title: str
    total_files: int
    processed_count: int
    failed_count: int
    results: list[UploadFileResult]


class HealthResponse(BaseModel):
    status: str
    app_name: str
    environment: str
    mongodb_connected: bool
    mongodb_database: str
    mongodb_error: Optional[str] = None
    llm_configured: bool
    llm_provider: str
    llm_model: str
    llm_status: str  # "unconfigured" or "configured"
    llm_message: str
    timestamp: datetime


class SignupRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    company_name: str = Field(..., min_length=2, max_length=150)
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=8, max_length=128)
    confirm_password: str = Field(..., min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=254)
    password: str = Field(..., min_length=1, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=254)


class RecruiterResponse(BaseModel):
    id: str
    full_name: str
    company_name: str
    email: str
    created_at: datetime


class AuthTokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    expires_in: int
    recruiter: RecruiterResponse


class MessageResponse(BaseModel):
    message: str


class PlatformRecommendation(BaseModel):
    platform: str
    suitability_score: int = Field(..., ge=0, le=100)
    priority: str  # "High", "Medium", "Optional"
    best_for: str
    reason: str
    posting_tip: str


class JobPostingGenerateRequest(BaseModel):
    tone: str = Field(default="Professional & Inclusive", max_length=60)
    company_overview: str = Field(default="", max_length=1500)
    benefits: str = Field(default="", max_length=1500)
    apply_instructions: str = Field(default="", max_length=500)


class JobPostingResponse(BaseModel):
    id: str
    job_id: str
    job_title: str
    company_name: str
    tone: str
    headline: str
    full_posting: str
    social_post: str
    platform_recommendations: list[PlatformRecommendation]
    generation_mode: str  # "llm" or "rule_based"
    created_at: datetime
