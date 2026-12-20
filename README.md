# HireSense AI — AI-Powered HR Recruitment Agent

HireSense AI helps HR recruiters screen multiple PDF and DOCX resumes against Job Descriptions with transparent weighted scoring, verbatim resume evidence, human-in-the-loop review (no automated rejections), privacy-first PII masking, job posting generation, analytics, and downloadable CSV/PDF reports.

## Complete Project Structure

```text
hiresense-ai/
├── backend/
│   ├── app/
│   │   ├── api/
│   │   │   ├── analytics.py      # Summary analytics + CSV/PDF reports
│   │   │   ├── auth.py           # Signup, login, me, logout, forgot-password
│   │   │   ├── candidates.py     # Upload, ranking, profiles, review, reanalyze
│   │   │   ├── health.py         # Public API/MongoDB/LLM health check
│   │   │   ├── jobs.py           # Job Descriptions CRUD
│   │   │   └── postings.py       # Job posting generator & platform recommendations
│   │   ├── core/
│   │   │   ├── config.py         # Environment settings loader
│   │   │   ├── privacy.py        # mask_email, mask_phone, redact_pii_text
│   │   │   └── security.py       # bcrypt hashing + JWT auth dependency
│   │   ├── db/
│   │   │   └── mongodb.py        # Async PyMongo client & index setup
│   │   ├── models/
│   │   │   └── schemas.py        # Pydantic request/response schemas
│   │   ├── services/
│   │   │   ├── llm_service.py        # Optional PII-redacted LLM explanations
│   │   │   ├── matching_engine.py    # Transparent weighted scoring & evidence
│   │   │   ├── posting_generator.py  # Job posting + platform recommendations
│   │   │   └── resume_parser.py      # PyMuPDF & python-docx extraction
│   │   └── main.py               # FastAPI entry point
│   ├── uploads/                  # Temporary upload folder (gitignored)
│   ├── .env.example
│   └── requirements.txt
├── frontend/
│   ├── src/
│   │   ├── components/
│   │   │   ├── Sidebar.jsx
│   │   │   ├── StatusBar.jsx
│   │   │   └── UserProfileMenu.jsx
│   │   ├── pages/
│   │   │   ├── AnalyticsReportsPage.jsx
│   │   │   ├── AuthPage.jsx
│   │   │   ├── CandidatesPage.jsx
│   │   │   ├── JobPostingStudioPage.jsx
│   │   │   ├── JobsPage.jsx
│   │   │   ├── OverviewPage.jsx
│   │   │   └── ResumeUploadPage.jsx
│   │   ├── services/
│   │   │   └── api.js            # Auth-aware API & report download client
│   │   ├── App.jsx
│   │   ├── index.css
│   │   └── main.jsx
│   ├── .env.example
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── start.ps1                     # Launches backend & frontend in PowerShell
└── README.md
```

## Implemented Features (All 6 Phases Complete)

- **Recruiter Authentication:** Signup (Full Name, Company Name, Email, Password, Confirm Password), Login, Forgot Password UI, Logout, bcrypt password hashing, signed JWT authentication, unique recruiter emails in MongoDB, profile dropdown with Account Details modal, and protected dashboard/API routes.
- **SaaS Overview Dashboard:** Live KPI cards (Total Active Jobs, Total Resumes, Candidates Analyzed, Shortlisted), match score distribution & review status charts, candidate pipeline funnel, quick actions, recent Job Descriptions, and live recruitment activity feed.
- **Job Descriptions Management:** Create, list, and delete JDs with required/preferred skills and customizable transparent scoring weights (must sum to 100%).
- **Multi-Resume Upload & Extraction:** Drag-and-drop batch PDF/DOCX uploads via `PyMuPDF` and `python-docx`, extracting name, email, phone, summary, estimated years of experience, education, experience, technical & soft skills, projects, and certifications.
- **Transparent Matching & Ranking:** Weighted scores (`Skills`, `Experience`, `Projects`, `Qualifications`), matched/missing skills, verbatim resume evidence quotes, optional PII-redacted LLM API explanations with deterministic rule-based fallback, and re-analyze support.
- **Candidate Profiles, Comparison & Review:** Ranked list, search/status filters, side-by-side comparison modal (2–4 candidates), slide-over profile drawer with controlled **Reveal / Hide Contact**, persistent recruiter notes, and **Shortlist / Human Review** actions (no automated rejections).
- **Job Posting Studio:** Generates professional inclusive job postings and LinkedIn/social posts from any JD, plus suitability-ranked recommendations for **LinkedIn, Naukri, Indeed, and Internshala**, with saved history and one-click copy.
- **Analytics & Downloadable Reports:** Skill gap charts, dimension averages, per-job summaries, and authenticated **CSV** and multi-page **PDF** report exports with masked PII and CSV formula-injection protection.

## Key API Endpoints

- **Public:** `GET /api/health`, `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/forgot-password`
- **Auth (JWT):** `GET /api/auth/me`, `POST /api/auth/logout`
- **Jobs (JWT):** `POST /api/jobs`, `GET /api/jobs`, `GET /api/jobs/{job_id}`, `DELETE /api/jobs/{job_id}`
- **Resumes & Candidates (JWT):** `POST /api/jobs/{job_id}/resumes`, `GET /api/jobs/{job_id}/candidates`, `GET /api/candidates`, `GET /api/candidates/{candidate_id}`, `PATCH /api/candidates/{candidate_id}/review`, `POST /api/jobs/{job_id}/reanalyze`, `DELETE /api/candidates/{candidate_id}`
- **Job Posting Studio (JWT):** `POST /api/jobs/{job_id}/generate-posting`, `GET /api/postings`, `DELETE /api/postings/{posting_id}`
- **Analytics & Reports (JWT):** `GET /api/analytics/summary`, `GET /api/reports/candidates/csv`, `GET /api/reports/candidates/pdf`

## How to Run Locally

### Quick Start (Windows PowerShell)
Ensure MongoDB is running on `mongodb://localhost:27017` (or set `MONGODB_URI` in `backend/.env`), then run:
```powershell
.\start.ps1
```

### Manual Setup

1. **Backend (`FastAPI`)**
   ```powershell
   cd backend
   python -m venv .venv
   .\.venv\Scripts\Activate.ps1
   pip install -r requirements.txt
   Copy-Item .env.example .env
   # Set JWT_SECRET_KEY, MONGODB_URI, and optional LLM_API_KEY in .env
   uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
   ```
   - Swagger Docs: http://127.0.0.1:8000/docs
   - Health Check: http://127.0.0.1:8000/api/health

2. **Frontend (`React` + `Vite` + `Tailwind CSS`)**
   ```powershell
   cd frontend
   npm install
   npm run dev
   ```
   - App UI: http://localhost:5173
