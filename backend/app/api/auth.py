import re
from datetime import datetime, timezone
from typing import Any

from fastapi import APIRouter, Depends, HTTPException, status
from pymongo.asynchronous.database import AsyncDatabase
from pymongo.errors import DuplicateKeyError

from app.core.security import (
    create_access_token,
    get_current_recruiter,
    hash_password,
    verify_password,
)
from app.db.mongodb import get_database
from app.models.schemas import (
    AuthTokenResponse,
    ForgotPasswordRequest,
    LoginRequest,
    MessageResponse,
    RecruiterResponse,
    SignupRequest,
)

router = APIRouter(prefix="/auth", tags=["Authentication"])

EMAIL_FORMAT_REGEX = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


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


def _normalize_email(email: str) -> str:
    cleaned = email.strip().lower()
    if not EMAIL_FORMAT_REGEX.match(cleaned):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please enter a valid email address.",
        )
    return cleaned


def _validate_password_strength(password: str) -> None:
    if len(password) < 8:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must be at least 8 characters long.",
        )
    if not re.search(r"[A-Z]", password):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must include at least one uppercase letter.",
        )
    if not re.search(r"[a-z]", password):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must include at least one lowercase letter.",
        )
    if not re.search(r"\d", password):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password must include at least one number.",
        )


def _serialize_recruiter(doc: dict[str, Any]) -> RecruiterResponse:
    return RecruiterResponse(
        id=str(doc["_id"]),
        full_name=doc["full_name"],
        company_name=doc["company_name"],
        email=doc["email"],
        created_at=doc["created_at"],
    )


@router.post("/signup", response_model=RecruiterResponse, status_code=status.HTTP_201_CREATED)
async def signup(payload: SignupRequest) -> RecruiterResponse:
    """Register a new HR recruiter account with bcrypt password hashing."""
    db = _require_db()
    email = _normalize_email(payload.email)
    full_name = payload.full_name.strip()
    company_name = payload.company_name.strip()

    if len(full_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Full name must be at least 2 characters.",
        )
    if len(company_name) < 2:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Company name must be at least 2 characters.",
        )

    _validate_password_strength(payload.password)

    if payload.password != payload.confirm_password:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Password and Confirm Password do not match.",
        )

    existing = await db.recruiters.find_one({"email": email}, {"_id": 1})
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    now = datetime.now(timezone.utc)
    doc = {
        "full_name": full_name,
        "company_name": company_name,
        "email": email,
        "password_hash": hash_password(payload.password),
        "created_at": now,
        "updated_at": now,
        "last_login_at": None,
    }
    try:
        result = await db.recruiters.insert_one(doc)
    except DuplicateKeyError as exc:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        ) from exc

    doc["_id"] = result.inserted_id
    return _serialize_recruiter(doc)


@router.post("/login", response_model=AuthTokenResponse)
async def login(payload: LoginRequest) -> AuthTokenResponse:
    """Authenticate a recruiter and return a signed JWT access token."""
    db = _require_db()
    email = _normalize_email(payload.email)
    doc = await db.recruiters.find_one({"email": email})

    if doc is None or not verify_password(payload.password, doc.get("password_hash", "")):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    await db.recruiters.update_one(
        {"_id": doc["_id"]},
        {"$set": {"last_login_at": datetime.now(timezone.utc)}},
    )

    token, expires_in = create_access_token(str(doc["_id"]), doc["email"])
    return AuthTokenResponse(
        access_token=token,
        token_type="bearer",
        expires_in=expires_in,
        recruiter=_serialize_recruiter(doc),
    )


@router.get("/me", response_model=RecruiterResponse)
async def get_me(
    current_recruiter: dict[str, Any] = Depends(get_current_recruiter),
) -> RecruiterResponse:
    """Return the currently authenticated recruiter's profile."""
    return _serialize_recruiter(current_recruiter)


@router.post("/logout", response_model=MessageResponse)
async def logout(
    current_recruiter: dict[str, Any] = Depends(get_current_recruiter),
) -> MessageResponse:
    """Acknowledge recruiter logout (client clears stored JWT token)."""
    return MessageResponse(message="Logged out successfully.")


@router.post("/forgot-password", response_model=MessageResponse)
async def forgot_password(payload: ForgotPasswordRequest) -> MessageResponse:
    """Handle password reset requests without disclosing whether an account exists."""
    _normalize_email(payload.email)
    return MessageResponse(
        message=(
            "If an account exists for that email address, password reset instructions "
            "would be sent once SMTP email delivery is configured on the server."
        )
    )
