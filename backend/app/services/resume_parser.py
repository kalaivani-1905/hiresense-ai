from __future__ import annotations

import calendar
import io
import re
from datetime import date
from typing import Any

import pymupdf
from docx import Document

from app.core.privacy import EMAIL_REGEX, PHONE_REGEX

# Curated, lowercase-indexed technical & soft skill taxonomies used for
# deterministic extraction and JD fallback skill detection.
TECHNICAL_SKILLS: dict[str, str] = {
    "python": "Python",
    "java": "Java",
    "javascript": "JavaScript",
    "typescript": "TypeScript",
    "c": "C",
    "c++": "C++",
    "c#": "C#",
    "go": "Go",
    "golang": "Go",
    "rust": "Rust",
    "php": "PHP",
    "ruby": "Ruby",
    "swift": "Swift",
    "kotlin": "Kotlin",
    "scala": "Scala",
    "sql": "SQL",
    "r": "R",
    "html": "HTML",
    "html5": "HTML",
    "css": "CSS",
    "css3": "CSS",
    "tailwind": "Tailwind CSS",
    "tailwind css": "Tailwind CSS",
    "tailwindcss": "Tailwind CSS",
    "bootstrap": "Bootstrap",
    "react": "React",
    "react.js": "React",
    "reactjs": "React",
    "next.js": "Next.js",
    "nextjs": "Next.js",
    "vue": "Vue.js",
    "vue.js": "Vue.js",
    "angular": "Angular",
    "redux": "Redux",
    "node.js": "Node.js",
    "nodejs": "Node.js",
    "express": "Express.js",
    "express.js": "Express.js",
    "mern": "MERN Stack",
    "mern stack": "MERN Stack",
    "fastapi": "FastAPI",
    "django": "Django",
    "flask": "Flask",
    "spring boot": "Spring Boot",
    "spring": "Spring",
    "asp.net": "ASP.NET",
    ".net": ".NET",
    "graphql": "GraphQL",
    "rest api": "REST API",
    "rest apis": "REST API",
    "restful": "REST API",
    "microservices": "Microservices",
    "mongodb": "MongoDB",
    "postgresql": "PostgreSQL",
    "postgres": "PostgreSQL",
    "mysql": "MySQL",
    "sqlite": "SQLite",
    "redis": "Redis",
    "elasticsearch": "Elasticsearch",
    "firebase": "Firebase",
    "dynamodb": "DynamoDB",
    "oracle": "Oracle",
    "dbms": "DBMS",
    "oop": "OOP",
    "object-oriented programming": "OOP",
    "data structures": "Data Structures",
    "algorithms": "Algorithms",
    "aws": "AWS",
    "azure": "Azure",
    "gcp": "GCP",
    "google cloud": "GCP",
    "docker": "Docker",
    "kubernetes": "Kubernetes",
    "k8s": "Kubernetes",
    "terraform": "Terraform",
    "jenkins": "Jenkins",
    "github actions": "GitHub Actions",
    "ci/cd": "CI/CD",
    "linux": "Linux",
    "git": "Git",
    "github": "GitHub",
    "gitlab": "GitLab",
    "vs code": "VS Code",
    "nginx": "Nginx",
    "machine learning": "Machine Learning",
    "deep learning": "Deep Learning",
    "nlp": "NLP",
    "natural language processing": "NLP",
    "llm": "LLM",
    "llms": "LLM",
    "generative ai": "Generative AI",
    "langchain": "LangChain",
    "openai": "OpenAI API",
    "rag": "RAG",
    "pytorch": "PyTorch",
    "tensorflow": "TensorFlow",
    "scikit-learn": "Scikit-learn",
    "sklearn": "Scikit-learn",
    "pandas": "Pandas",
    "numpy": "NumPy",
    "matplotlib": "Matplotlib",
    "power bi": "Power BI",
    "tableau": "Tableau",
    "excel": "Excel",
    "ms office": "MS Office",
    "spark": "Apache Spark",
    "airflow": "Apache Airflow",
    "kafka": "Kafka",
    "data analysis": "Data Analysis",
    "data analytics": "Data Analytics",
    "data science": "Data Science",
    "computer vision": "Computer Vision",
    "opencv": "OpenCV",
    "pytest": "Pytest",
    "jest": "Jest",
    "cypress": "Cypress",
    "selenium": "Selenium",
    "unit testing": "Unit Testing",
    "agile": "Agile",
    "scrum": "Scrum",
    "jira": "Jira",
    "figma": "Figma",
    "postman": "Postman",
    "swagger": "Swagger",
    "pymupdf": "PyMuPDF",
    "python-docx": "python-docx",
    "vite": "Vite",
    "webpack": "Webpack",
    "jwt": "JWT",
    "oauth": "OAuth",
    "websocket": "WebSockets",
    "websockets": "WebSockets",
    "celery": "Celery",
    "prisma": "Prisma",
    "sqlalchemy": "SQLAlchemy",
    "mongoose": "Mongoose",
    "hadoop": "Hadoop",
    "etl": "ETL",
    "snowflake": "Snowflake",
    "bigquery": "BigQuery",
}

SOFT_SKILLS: dict[str, str] = {
    "communication": "Communication",
    "leadership": "Leadership",
    "teamwork": "Teamwork",
    "collaboration": "Collaboration",
    "problem solving": "Problem Solving",
    "problem-solving": "Problem Solving",
    "critical thinking": "Critical Thinking",
    "time management": "Time Management",
    "adaptability": "Adaptability",
    "mentoring": "Mentoring",
    "presentation": "Presentation",
    "stakeholder management": "Stakeholder Management",
    "analytical": "Analytical Thinking",
    "ownership": "Ownership",
    "attention to detail": "Attention to Detail",
    "project management": "Project Management",
    "decision making": "Decision Making",
    "creativity": "Creativity",
    "conflict resolution": "Conflict Resolution",
}

SECTION_PATTERNS: dict[str, re.Pattern[str]] = {
    "summary": re.compile(
        r"^(?:professional\s+)?(?:summary|objective|profile|about(?:\s+me)?|career\s+objective)$",
        re.IGNORECASE,
    ),
    "education": re.compile(
        r"^(?:education|academic(?:\s+background|\s+qualifications)?|qualifications)$",
        re.IGNORECASE,
    ),
    "experience": re.compile(
        r"^(?:work\s+experience|professional\s+experience|internship\s+experience|relevant\s+experience|"
        r"industry\s+experience|industrial\s+training|practical\s+experience|experience|"
        r"employment(?:\s+history)?|internships?|career\s+history)$",
        re.IGNORECASE,
    ),
    "skills": re.compile(
        r"^(?:technical\s+skills|core\s+skills|skills(?:\s*&\s*tools|\s+and\s+tools|\s*&\s*competencies)?|"
        r"technologies|tech\s+stack|key\s+skills)$",
        re.IGNORECASE,
    ),
    "soft_skills": re.compile(
        r"^(?:soft\s+skills|interpersonal\s+skills|personal\s+skills)$",
        re.IGNORECASE,
    ),
    "projects": re.compile(
        r"^(?:projects?|academic\s+projects?|key\s+projects?|personal\s+projects?|notable\s+projects?|mini[\s\-]?projects?)$",
        re.IGNORECASE,
    ),
    "certifications": re.compile(
        r"^(?:certifications?|certificates?|licenses?(?:\s*&\s*certifications?)?|courses?(?:\s*&\s*certifications?)?|awards?\s*&\s*certifications?)$",
        re.IGNORECASE,
    ),
    "other": re.compile(
        r"^(?:languages?|hobbies|interests?|areas?\s+of\s+interest|key\s+strengths?|strengths?|references?|"
        r"publications?|achievements?(?:\s*&\s*activities|\s+and\s+activities)?|honors?(?:\s*&\s*awards)?|"
        r"awards?|activities|patents?|volunteering|extracurricular(?:s)?|co[\s\-]?curricular(?:s)?|declaration)$",
        re.IGNORECASE,
    ),
}

DEGREE_REGEX = re.compile(
    r"\b(?:b\.?\s?tech|m\.?\s?tech|b\.?\s?e\.?|m\.?\s?e\.?|b\.?\s?sc|m\.?\s?sc|b\.?\s?com|m\.?\s?com|"
    r"bca|mca|bba|mba|ph\.?\s?d|bachelor(?:'s)?|master(?:'s)?|diploma|higher\s+secondary|\bhsc\b|\bsslc\b)\b",
    re.IGNORECASE,
)

MONTH_MAP = {
    "jan": 1, "january": 1,
    "feb": 2, "february": 2,
    "mar": 3, "march": 3,
    "apr": 4, "april": 4,
    "may": 5,
    "jun": 6, "june": 6,
    "jul": 7, "july": 7,
    "aug": 8, "august": 8,
    "sep": 9, "sept": 9, "september": 9,
    "oct": 10, "october": 10,
    "nov": 11, "november": 11,
    "dec": 12, "december": 12,
}

WORD_NUMBERS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6,
    "seven": 7, "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12,
}

MONTH_NAMES_RE = r"(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)"

# Date interval patterns (ordered from most specific to least specific)
EXACT_DAY_MONTH_RANGE_RE = re.compile(
    rf"\b(\d{{1,2}})\s+({MONTH_NAMES_RE})[.,]?\s+(20\d{{2}}|19\d{{2}})\s*[-–—to]+\s*"
    rf"(?:(present|current|now)|(\d{{1,2}})\s+({MONTH_NAMES_RE})[.,]?\s+(20\d{{2}}|19\d{{2}}))\b",
    re.IGNORECASE,
)

MONTH_YEAR_RANGE_RE = re.compile(
    rf"\b({MONTH_NAMES_RE})[.,]?\s+(20\d{{2}}|19\d{{2}})\s*[-–—to]+\s*"
    rf"(?:(present|current|now)|({MONTH_NAMES_RE})[.,]?\s+(20\d{{2}}|19\d{{2}}))\b",
    re.IGNORECASE,
)

NUMERIC_MONTH_RANGE_RE = re.compile(
    r"\b(0?[1-9]|1[0-2])[/\-](20\d{2}|19\d{2})\s*[-–—to]+\s*"
    r"(?:(present|current|now)|(0?[1-9]|1[0-2])[/\-](20\d{2}|19\d{2}))\b",
    re.IGNORECASE,
)

YEAR_RANGE_REGEX = re.compile(
    r"\b(20\d{2}|19\d{2})\s*[-–—to]+\s*(present|current|now|20\d{2}|19\d{2})\b",
    re.IGNORECASE,
)

SINGLE_MONTH_YEAR_RE = re.compile(
    rf"\b({MONTH_NAMES_RE})[.,]?\s+(20\d{{2}}|19\d{{2}})\b",
    re.IGNORECASE,
)

YEARS_EXP_REGEX = re.compile(
    r"\b(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b",
    re.IGNORECASE,
)

MONTHS_EXP_REGEX = re.compile(
    r"\b(\d+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)[\s\-]+months?\b",
    re.IGNORECASE,
)


def extract_text_from_pdf(file_bytes: bytes) -> str:
    """Extract readable text from PDF bytes using PyMuPDF."""
    doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    try:
        pages: list[str] = []
        for page in doc:
            page_text = page.get_text("text")
            if page_text and page_text.strip():
                pages.append(page_text)
        return "\n".join(pages).strip()
    finally:
        doc.close()


def _extract_docx_textbox_lines(document: Document) -> list[str]:
    """Extract text placed inside Word drawing textboxes (common in resume templates)."""
    lines: list[str] = []
    seen: set[str] = set()
    body = document.element.body
    for node in body.iter():
        if node.tag.endswith("}txbxContent"):
            texts = [el.text for el in node.iter() if el.tag.endswith("}t") and el.text]
            joined = " ".join(texts).strip()
            joined = re.sub(r"\s+", " ", joined)
            if joined and joined.lower() not in seen:
                seen.add(joined.lower())
                lines.append(joined)
    return lines


def extract_text_from_docx(file_bytes: bytes) -> str:
    """Extract readable text from DOCX headers, paragraphs, tables, and textboxes."""
    document = Document(io.BytesIO(file_bytes))
    blocks: list[str] = []
    seen_header: set[str] = set()

    # Read document headers first (many resumes put Name & contact info inside the header).
    for section in document.sections:
        for para in section.header.paragraphs:
            text = para.text.strip()
            if text and text.lower() not in seen_header:
                seen_header.add(text.lower())
                blocks.append(text)
        for table in section.header.tables:
            for row in table.rows:
                cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
                row_text = " | ".join(c for c in cells if c)
                if row_text and row_text.lower() not in seen_header:
                    seen_header.add(row_text.lower())
                    blocks.append(row_text)

    for tb_line in _extract_docx_textbox_lines(document):
        if tb_line.lower() not in seen_header:
            blocks.append(tb_line)

    for para in document.paragraphs:
        text = para.text.strip()
        if text:
            blocks.append(text)

    for table in document.tables:
        for row in table.rows:
            cells = [cell.text.strip().replace("\n", " ") for cell in row.cells]
            row_text = " | ".join(c for c in cells if c)
            if row_text:
                blocks.append(row_text)

    return "\n".join(blocks).strip()


def extract_text_from_upload(filename: str, file_bytes: bytes) -> str:
    """Dispatch text extraction based on file extension."""
    lower = filename.lower()
    if lower.endswith(".pdf"):
        return extract_text_from_pdf(file_bytes)
    if lower.endswith(".docx"):
        return extract_text_from_docx(file_bytes)
    raise ValueError("Unsupported file format. Only PDF and DOCX files are allowed.")


def _clean_line(line: str) -> str:
    cleaned = re.sub(r"^[\u2022\u2023\u25e6\u2043\u2219\-\*\•\·\–\—]+\s*", "", line.strip())
    return re.sub(r"\s+", " ", cleaned).strip()


def _detect_section(line: str) -> str | None:
    candidate = line.strip().strip(":").strip("-").strip()
    if not candidate or len(candidate) > 50:
        return None
    for section, pattern in SECTION_PATTERNS.items():
        if pattern.match(candidate):
            return section
    return None


def _split_sections(lines: list[str]) -> dict[str, list[str]]:
    sections: dict[str, list[str]] = {"header": []}
    current = "header"
    for raw in lines:
        section_name = _detect_section(raw)
        if section_name:
            current = section_name
            sections.setdefault(current, [])
            continue
        cleaned = _clean_line(raw)
        if cleaned:
            sections.setdefault(current, []).append(cleaned)
    return sections


def _extract_name(header_lines: list[str], all_lines: list[str], filename: str) -> str:
    # 1. Explicit labeled name (e.g., "Name of the Student | KALAIVANI S")
    for line in all_lines[:15]:
        match = re.search(
            r"(?:name\s+of\s+the\s+(?:student|candidate)|candidate\s+name|full\s+name)\s*[:|]\s*([A-Za-z][A-Za-z .'\-]{1,50}?)(?:\s*\||$)",
            line,
            re.IGNORECASE,
        )
        if match:
            candidate = match.group(1).strip()
            return " ".join(w.capitalize() if w.isupper() else w for w in candidate.split())

    skip_words = {
        "resume", "curriculum", "vitae", "cv", "email", "phone", "mobile", "address",
        "linkedin", "github", "portfolio", "http", "www", "progress", "report", "card",
        "summary", "objective", "profile", "education", "skills", "experience",
    }
    for line in header_lines[:8]:
        lower = line.lower()
        if "@" in line or "http://" in lower or "https://" in lower or "linkedin.com" in lower or "github.com" in lower:
            continue
        if PHONE_REGEX.search(line) and sum(c.isdigit() for c in line) >= 7:
            continue
        words = [w for w in re.split(r"\s+", line.strip()) if w]
        if not (1 <= len(words) <= 4):
            continue
        if any(w.lower().strip(":.,|") in skip_words for w in words):
            continue
        if all(re.match(r"^[A-Za-z][A-Za-z.'\-]*$", w) for w in words):
            return " ".join(w.capitalize() if w.isupper() else w for w in words)

    # 2. Clean filename fallback (strip version suffixes like .1, (1), _v2, Resume, etc.)
    stem = re.sub(r"\.[^.]+$", "", filename)
    stem = re.sub(r"\(\d+\)", "", stem)
    stem = re.sub(r"\b\d{6,}\b", "", stem)  # register numbers
    stem = re.sub(r"[_\-\.]+", " ", stem)
    stem = re.sub(
        r"\b(?:resume|cv|final|updated|v\d+|progress|report|softwaredevelopmentengineer|developer|engineer|\d+)\b",
        "",
        stem,
        flags=re.IGNORECASE,
    )
    stem = re.sub(r"\s+", " ", stem).strip()
    return stem.title() if stem else "Unnamed Candidate"


def _skill_in_text(skill_key: str, text_lower: str) -> bool:
    if skill_key in {"c++", "c#", ".net", "ci/cd", "node.js", "react.js", "vue.js", "next.js", "express.js", "asp.net"}:
        escaped = re.escape(skill_key)
        return re.search(rf"(?<![A-Za-z0-9]){escaped}(?![A-Za-z0-9])", text_lower) is not None
    if skill_key in {"r", "go", "c"}:
        return False
    escaped = re.escape(skill_key)
    return re.search(rf"(?<![A-Za-z0-9]){escaped}(?![A-Za-z0-9])", text_lower) is not None


def extract_skills_from_text(text: str) -> tuple[list[str], list[str]]:
    """Extract canonical technical and soft skills from free text."""
    text_lower = text.lower()
    tech_found: list[str] = []
    seen_tech: set[str] = set()
    for key, canonical in TECHNICAL_SKILLS.items():
        if key in {"r", "go", "c"}:
            if key == "go" and re.search(
                r"\bGolang\b|\bGo\s+(?:programming|language|developer|backend)\b|[,/|]\s*Go\s*[,/|)]",
                text,
            ):
                if canonical.lower() not in seen_tech:
                    seen_tech.add(canonical.lower())
                    tech_found.append(canonical)
            elif key == "r" and re.search(
                r"[,/|]\s*R\s*[,/|)]|\bR\s+(?:programming|language|Studio)\b",
                text,
            ):
                if canonical.lower() not in seen_tech:
                    seen_tech.add(canonical.lower())
                    tech_found.append(canonical)
            elif key == "c" and re.search(
                r"(?:[:;,/|]\s*C\s*(?=[,/;|\n)]|$))|\band\s+C\b|\bC\s+programming\b",
                text,
            ):
                # Avoid matching "C" followed by "++" or "#" which are separate skills.
                if re.search(r"(?:[:;,/|]\s*C(?![+#A-Za-z0-9]))|\band\s+C(?![+#A-Za-z0-9])|\bC\s+programming\b", text):
                    if canonical.lower() not in seen_tech:
                        seen_tech.add(canonical.lower())
                        tech_found.append(canonical)
            continue
        if _skill_in_text(key, text_lower) and canonical.lower() not in seen_tech:
            seen_tech.add(canonical.lower())
            tech_found.append(canonical)

    soft_found: list[str] = []
    seen_soft: set[str] = set()
    for key, canonical in SOFT_SKILLS.items():
        if _skill_in_text(key, text_lower) and canonical.lower() not in seen_soft:
            seen_soft.add(canonical.lower())
            soft_found.append(canonical)

    return tech_found, soft_found


def _month_end_day(year: int, month: int) -> int:
    return calendar.monthrange(year, month)[1]


def _safe_date(year: int, month: int, day: int) -> date | None:
    try:
        return date(year, month, min(max(day, 1), _month_end_day(year, month)))
    except ValueError:
        return None


def _format_experience_label(years: float, total_months: int) -> str:
    if total_months <= 0 and years <= 0:
        return "Not specified"
    if total_months > 0 and total_months < 12:
        suffix = "month" if total_months == 1 else "months"
        return f"~{total_months} {suffix} ({years:.1f} yrs)"
    return f"{years:.1f} yrs"


def _estimate_experience_duration(
    summary_text: str,
    experience_lines: list[str],
) -> tuple[float, int, str]:
    """Estimate professional/internship experience accurately across date & duration formats.

    Only analyzes Summary + Experience sections so Education years (e.g., B.Tech 2022-2026)
    are NEVER miscounted as work experience.
    """
    today = date(2026, 12, 19)
    exp_text = "\n".join(experience_lines)
    combined_for_explicit = f"{summary_text}\n{exp_text}"

    # 1. Explicit years mention (e.g., "3+ years of experience", "2.5 yrs")
    explicit_years: list[float] = []
    for match in YEARS_EXP_REGEX.finditer(combined_for_explicit):
        val = float(match.group(1))
        # Ensure we're not accidentally matching "3rd year" or age; regex requires "year(s)/yr(s)"
        # Check narrow context to avoid academic phrases like "3 years degree"
        start = max(0, match.start() - 20)
        end = min(len(combined_for_explicit), match.end() + 25)
        ctx = combined_for_explicit[start:end].lower()
        if any(w in ctx for w in ("experience", "exp", "developing", "building", "working", "industry", "software", "hands-on", "role")):
            if 0 < val <= 40:
                explicit_years.append(val)
    if explicit_years:
        yrs = round(max(explicit_years), 1)
        months = int(round(yrs * 12))
        return yrs, months, _format_experience_label(yrs, months)

    # 2. Extract exact date intervals ONLY from the experience section
    intervals: list[tuple[date, date]] = []
    matched_spans: list[tuple[int, int]] = []

    def overlaps_matched(s: int, e: int) -> bool:
        return any(not (e <= ms or s >= me) for ms, me in matched_spans)

    if exp_text:
        # 2a. Day Month Year – Day Month Year (e.g., "20 Apr 2026 – 19 May 2026")
        for m in EXACT_DAY_MONTH_RANGE_RE.finditer(exp_text):
            d1 = _safe_date(int(m.group(3)), MONTH_MAP[m.group(2).lower()], int(m.group(1)))
            if m.group(4):
                d2 = today
            else:
                d2 = _safe_date(int(m.group(7)), MONTH_MAP[m.group(6).lower()], int(m.group(5)))
            if d1 and d2 and d1 <= d2:
                intervals.append((d1, d2))
                matched_spans.append((m.start(), m.end()))

        # 2b. Month Year – Month Year / Present (e.g., "Jan 2023 – Mar 2025")
        for m in MONTH_YEAR_RANGE_RE.finditer(exp_text):
            if overlaps_matched(m.start(), m.end()):
                continue
            y1, mo1 = int(m.group(2)), MONTH_MAP[m.group(1).lower()]
            d1 = _safe_date(y1, mo1, 1)
            if m.group(3):
                d2 = today
            else:
                y2, mo2 = int(m.group(5)), MONTH_MAP[m.group(4).lower()]
                d2 = _safe_date(y2, mo2, _month_end_day(y2, mo2))
            if d1 and d2 and d1 <= d2:
                intervals.append((d1, d2))
                matched_spans.append((m.start(), m.end()))

        # 2c. Numeric MM/YYYY – MM/YYYY (e.g., "06/2023 - 08/2024")
        for m in NUMERIC_MONTH_RANGE_RE.finditer(exp_text):
            if overlaps_matched(m.start(), m.end()):
                continue
            mo1, y1 = int(m.group(1)), int(m.group(2))
            d1 = _safe_date(y1, mo1, 1)
            if m.group(3):
                d2 = today
            else:
                mo2, y2 = int(m.group(4)), int(m.group(5))
                d2 = _safe_date(y2, mo2, _month_end_day(y2, mo2))
            if d1 and d2 and d1 <= d2:
                intervals.append((d1, d2))
                matched_spans.append((m.start(), m.end()))

        # 2d. Whole-year ranges (e.g., "2022 – Present")
        for m in YEAR_RANGE_REGEX.finditer(exp_text):
            if overlaps_matched(m.start(), m.end()):
                continue
            y1 = int(m.group(1))
            d1 = _safe_date(y1, 1, 1)
            end_raw = m.group(2).lower()
            d2 = today if end_raw in {"present", "current", "now"} else _safe_date(int(end_raw), 12, 31)
            if d1 and d2 and 1980 <= y1 and d1 <= d2:
                intervals.append((d1, d2))
                matched_spans.append((m.start(), m.end()))

    if intervals:
        intervals.sort()
        merged: list[tuple[date, date]] = [intervals[0]]
        for s, e in intervals[1:]:
            ps, pe = merged[-1]
            if s <= pe:
                merged[-1] = (ps, max(pe, e))
            else:
                merged.append((s, e))
        total_days = sum(max(28, (e - s).days + 1) for s, e in merged)
        total_months = max(1, int(round(total_days / 30.4375)))
        yrs = round(min(total_months / 12.0, 40.0), 1)
        return yrs, min(total_months, 480), _format_experience_label(yrs, min(total_months, 480))

    # 3. Explicit month duration mentions (e.g., "one-month internship", "6 months")
    month_mentions: list[int] = []
    for m in MONTHS_EXP_REGEX.finditer(combined_for_explicit):
        tok = m.group(1).lower()
        val = int(tok) if tok.isdigit() else WORD_NUMBERS.get(tok, 0)
        if 1 <= val <= 48:
            month_mentions.append(val)
    if month_mentions:
        total_months = sum(month_mentions)
        yrs = round(min(total_months / 12.0, 40.0), 1)
        return yrs, total_months, _format_experience_label(yrs, total_months)

    # 4. Single-month role headers in experience section (e.g., "Full Stack Development Intern Jul 2024")
    if exp_text:
        distinct_months: set[tuple[int, int]] = set()
        for m in SINGLE_MONTH_YEAR_RE.finditer(exp_text):
            distinct_months.add((int(m.group(2)), MONTH_MAP[m.group(1).lower()]))
        if distinct_months:
            total_months = len(distinct_months)
            yrs = round(min(total_months / 12.0, 40.0), 1)
            return yrs, total_months, _format_experience_label(yrs, total_months)

    return 0.0, 0, "Not specified"


def _merge_unique(items: list[str], limit: int = 25) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        norm = item.strip()
        if norm and norm.lower() not in seen:
            seen.add(norm.lower())
            result.append(norm)
        if len(result) >= limit:
            break
    return result


def parse_resume(filename: str, raw_text: str) -> dict[str, Any]:
    """Parse extracted resume text into structured candidate fields."""
    lines = [ln.strip() for ln in raw_text.splitlines() if ln.strip()]
    sections = _split_sections(lines)

    email_match = EMAIL_REGEX.search(raw_text)
    raw_email = email_match.group(0) if email_match else None

    raw_phone = None
    for match in PHONE_REGEX.finditer(raw_text):
        candidate_phone = match.group(0).strip()
        digits = re.sub(r"\D", "", candidate_phone)
        if 10 <= len(digits) <= 15:
            # Skip register numbers preceded by "Reg. No." / "Register Number"
            start = max(0, match.start() - 25)
            prefix = raw_text[start : match.start()].lower()
            if "reg" in prefix or "register" in prefix or "application" in prefix:
                continue
            raw_phone = candidate_phone
            break

    full_name = _extract_name(sections.get("header", []), lines, filename)

    education = sections.get("education", [])
    if not education:
        education = [
            _clean_line(ln)
            for ln in lines
            if DEGREE_REGEX.search(ln)
            and not re.search(r"\b(patent|application number|higher studies|entrepreneurship|others\s*\()", ln, re.IGNORECASE)
        ][:6]

    experience = sections.get("experience", [])
    projects = sections.get("projects", [])
    certifications = sections.get("certifications", [])

    tech_skills, soft_skills = extract_skills_from_text(raw_text)

    # Supplement skills from explicit Skills section tokens.
    for line in sections.get("skills", []):
        content = re.sub(r"^[A-Za-z0-9 &/\-]+:\s*", "", line)
        if "," in content or "|" in content:
            for tok in (t.strip() for t in re.split(r"[,|;/]", content)):
                low = tok.lower()
                if low in TECHNICAL_SKILLS and TECHNICAL_SKILLS[low].lower() not in {s.lower() for s in tech_skills}:
                    tech_skills.append(TECHNICAL_SKILLS[low])
                elif low in SOFT_SKILLS and SOFT_SKILLS[low].lower() not in {s.lower() for s in soft_skills}:
                    soft_skills.append(SOFT_SKILLS[low])

    summary_text = " ".join(sections.get("summary", [])[:4]).strip()
    years_experience, experience_months, experience_label = _estimate_experience_duration(
        summary_text,
        experience,
    )

    # Flag non-resume documents gently (never auto-reject; advise human review).
    is_likely_resume = bool(experience or projects or sections.get("skills") or sections.get("certifications"))

    return {
        "full_name": full_name,
        "raw_email": raw_email,
        "raw_phone": raw_phone,
        "education": _merge_unique(education, limit=12),
        "experience": _merge_unique(experience, limit=25),
        "technical_skills": _merge_unique(tech_skills, limit=40),
        "soft_skills": _merge_unique(soft_skills, limit=20),
        "projects": _merge_unique(projects, limit=20),
        "certifications": _merge_unique(certifications, limit=15),
        "years_experience": years_experience,
        "experience_months": experience_months,
        "experience_label": experience_label,
        "is_likely_resume": is_likely_resume,
        "raw_lines": [_clean_line(ln) for ln in lines if len(_clean_line(ln)) >= 8],
        "summary": summary_text,
    }
