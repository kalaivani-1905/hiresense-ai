import re
from typing import Optional

EMAIL_REGEX = re.compile(r"\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b")
PHONE_REGEX = re.compile(r"(?<!\w)(?:\+?\d[\d\s\-()]{7,}\d)(?!\w)")


def mask_email(email: Optional[str]) -> Optional[str]:
    """Return a masked email address safe for logs and list views."""
    if not email or "@" not in email:
        return email
    local, domain = email.split("@", 1)
    if len(local) <= 2:
        masked_local = local[0] + "*" * max(1, len(local) - 1)
    else:
        masked_local = local[:2] + "*" * (len(local) - 2)
    return f"{masked_local}@{domain}"


def mask_phone(phone: Optional[str]) -> Optional[str]:
    """Mask all but the last 4 digits of a phone number."""
    if not phone:
        return phone
    digits = re.sub(r"\D", "", phone)
    if len(digits) <= 4:
        return "*" * len(digits)
    return "*" * (len(digits) - 4) + digits[-4:]


def redact_pii_text(text: str) -> str:
    """Replace emails and phone numbers in text before sending to external LLMs."""
    if not text:
        return ""
    scrubbed = EMAIL_REGEX.sub("[EMAIL_REDACTED]", text)
    scrubbed = PHONE_REGEX.sub("[PHONE_REDACTED]", scrubbed)
    return scrubbed
