# System Architecture — AI-Powered Resume Screening & Recruitment Agent

## 1. Overview

A three-tier web application:

| Tier | Technology | Responsibility |
|---|---|---|
| Presentation | React (Vite), React Router, Axios, Tailwind CSS, Recharts | Recruiter and candidate UIs, dashboards, charts |
| Application | Python, FastAPI, Pydantic, SQLAlchemy 2.0 | REST API, JWT auth, RBAC, file handling, orchestration |
| AI / NLP | Sentence Transformers, scikit-learn (TF-IDF), PyMuPDF, python-docx, regex | Resume parsing, skill extraction, semantic matching, scoring |
| Data | SQLite file database (WAL, FK enforced, Alembic migrations) + local file storage | Persistent records; uploaded resume files |

Design principles:

* **AI assists, humans decide.** Scores rank candidates for review; nothing is auto-rejected. Only recruiters change application status.
* **Explainable scoring.** Each score is split into stored component scores, matched or missing skills, and a plain-language explanation.
* **No protected characteristics.** The parser never extracts gender, age or date of birth, religion, ethnicity, marital status, nationality or disability. Lines that mention these are removed from the text before semantic matching.
* **No fabrication.** Values that can't be inferred are stored as `NULL` and reported as *missing/uncertain*. They are never guessed.

## 2. Architecture diagram

```mermaid
flowchart LR
    subgraph Client["Browser — React SPA"]
        UI[Pages & Components]
        CTX[AuthContext / JWT in localStorage]
        AX[Axios client + interceptors]
        UI --> CTX --> AX
    end

    subgraph API["FastAPI application"]
        MW[CORS · request logging · error handlers]
        AUTH[Auth & RBAC dependencies]
        R1[/auth/]:::r
        R2[/jobs/]:::r
        R3[/resumes/]:::r
        R4[/analysis + rankings/]:::r
        R5[/candidates/]:::r
        R6[/applications + interviews + feedback/]:::r
        R7[/dashboard/]:::r
        SVC[Services layer]
        MW --> AUTH --> R1 & R2 & R3 & R4 & R5 & R6 & R7 --> SVC
    end

    subgraph AI["AI / NLP engine (app/ai)"]
        TXT[Text extraction<br/>PyMuPDF · python-docx · optional OCR]
        PARSE[Resume parser<br/>sections · contacts · education · experience]
        SK[Skill extractor<br/>taxonomy + aliases]
        SEM[Semantic similarity<br/>Sentence Transformers]
        TFIDF[TF-IDF baseline<br/>scikit-learn]
        SCORE[Explainable scorer<br/>configurable weights]
        TXT --> PARSE --> SK
        SEM --> SCORE
        TFIDF --> SCORE
        SK --> SCORE
    end

    DB[("SQLite<br/>backend/data/recruitment.db")]
    FS[[uploads/ — private file store]]

    AX -- "HTTPS / JSON + Bearer JWT" --> MW
    SVC --> AI
    SVC -- SQLAlchemy ORM --> DB
    SVC --> FS
    classDef r fill:#eef,stroke:#88a
```

### Request flow: bulk resume screening

```mermaid
sequenceDiagram
    actor R as Recruiter
    participant FE as React
    participant API as FastAPI
    participant P as Parser
    participant M as Matcher
    participant DB as SQLite
    R->>FE: Select job + drop 20 resumes
    FE->>API: POST /api/resumes/upload (multipart, job_id)
    loop each file
        API->>API: validate type / size / magic bytes, SHA-256 duplicate check
        API->>P: extract text + parse
        P-->>API: contacts, skills, education, experience…
        API->>DB: upsert candidate, resume, candidate_skills
        API->>DB: create application (status = Applied)
        API->>M: score(resume, job)
        M-->>API: component scores + explanation
        API->>DB: resume_analysis + skill_matches
    end
    API-->>FE: per-file results (ok / duplicate / failed)
    R->>FE: Open ranking
    FE->>API: GET /api/jobs/{id}/rankings?filters
    API-->>FE: candidates sorted by overall score
```

## 3. Database ER diagram

```mermaid
erDiagram
    users ||--o| recruiters : "has profile"
    users ||--o| candidates : "has profile"
    recruiters ||--o{ jobs : creates
    candidates ||--o{ resumes : owns
    users ||--o{ resumes : uploaded_by
    candidates ||--o{ candidate_skills : has
    candidates ||--o{ applications : submits
    jobs ||--o{ applications : receives
    resumes ||--o{ applications : "used in"
    resumes ||--o{ resume_analysis : analysed
    jobs ||--o{ resume_analysis : against
    resume_analysis ||--o{ skill_matches : details
    applications ||--o{ interviews : schedules
    applications ||--o{ recruiter_feedback : receives
    interviews |o--o{ recruiter_feedback : "about"
    recruiters ||--o{ recruiter_feedback : writes

    users { int id PK; varchar email UK; varchar password_hash; varchar full_name; enum role; bool is_active; datetime created_at; datetime updated_at }
    recruiters { int id PK; int user_id FK,UK; varchar company_name; varchar designation; varchar phone }
    candidates { int id PK; int user_id FK,UK "nullable"; varchar full_name; varchar email; varchar phone; varchar location; float total_experience_years "nullable"; json education; json experience; json companies; json projects; json certifications; int created_by_user_id FK }
    jobs { int id PK; int recruiter_id FK; varchar title; text description; json required_skills; json preferred_skills; float min_experience; float max_experience; varchar required_education; varchar location; enum employment_type; int vacancies; enum status; json scoring_weights }
    resumes { int id PK; int candidate_id FK; int uploaded_by FK; varchar original_filename; varchar stored_filename UK; varchar file_type; int file_size; char file_hash; longtext raw_text; enum parse_status; bool is_active }
    candidate_skills { int id PK; int candidate_id FK; varchar skill_name; varchar category; varchar source }
    applications { int id PK; int candidate_id FK; int job_id FK; int resume_id FK; enum status; varchar source; datetime applied_at }
    resume_analysis { int id PK; int resume_id FK; int job_id FK; float overall_score; float required_skill_score; float preferred_skill_score; float semantic_score; float tfidf_score; float experience_score; float education_score; json weights; varchar semantic_method; text explanation; json missing_info }
    skill_matches { int id PK; int analysis_id FK; varchar skill_name; enum skill_type; bool matched }
    interviews { int id PK; int application_id FK; datetime scheduled_at; enum mode; varchar location_or_link; varchar interviewer; enum status; int created_by FK }
    recruiter_feedback { int id PK; int application_id FK; int interview_id FK "nullable"; int recruiter_id FK; int rating; enum recommendation; text comments }
```

Key constraints: `UNIQUE(candidate_id, job_id)` on applications (one application per job), `UNIQUE(resume_id, job_id)` on resume_analysis (re-analysis overwrites), `UNIQUE(candidate_id, skill_name)` on candidate_skills, and an index on `resumes.file_hash` for duplicate detection. Child rows use `ON DELETE CASCADE` where the parent owns them.

## 4. Matching engine

```
Final = Σ wᵢ · componentᵢ / Σ wᵢ          (components 0–100)

default weights: required_skills 0.40 · semantic 0.30 · experience 0.20 · education 0.10 · preferred_skills 0.00
```

| Component | How it's computed |
|---|---|
| Required skills | `matched / required × 100`. A skill matches if the canonical name or a known alias is in the candidate's skills or in the resume text. |
| Preferred skills | Same calculation. The default weight is 0, so it's shown but doesn't count unless a recruiter enables it. |
| Semantic | Cosine similarity of Sentence-Transformer embeddings (`all-MiniLM-L6-v2`) of the cleaned resume and the job description, × 100. If the model can't be loaded, the TF-IDF score is used and the analysis is labelled `semantic_method = tfidf_fallback`. |
| TF-IDF baseline | Cosine similarity of TF-IDF vectors with sublinear tf and English stop words. Always stored for comparison. |
| Experience | Inside `[min, max]` scores 100. Below min scores `years / min × 100`. Above max loses 10 points per extra year, down to a floor of 70. If the years are unknown, it scores 0 and is flagged as *uncertain*. |
| Education | Degree levels: diploma 1 < bachelor 2 < master 3 < doctorate 4. Meeting or exceeding the required level scores 100. One level below scores 50. If the level is unknown, it scores 0 and is flagged. |

Weights can be set per job (`jobs.scoring_weights`) or as global defaults (`.env`).

## 5. Folder structure

```
.
├── backend/
│   ├── app/
│   │   ├── main.py              FastAPI app factory, CORS, routers, handlers
│   │   ├── config.py            Settings (env vars)
│   │   ├── database.py          Engine, session, Base
│   │   ├── models/              SQLAlchemy models (11 tables)
│   │   ├── schemas/             Pydantic request/response models
│   │   ├── routes/              auth, jobs, resumes, analysis, candidates, applications, interviews, dashboard
│   │   ├── services/            Business logic (resume ingestion, analysis, ranking, dashboard)
│   │   ├── ai/                  text_extraction, resume_parser, skills taxonomy, matcher
│   │   ├── utils/               security (JWT/bcrypt), file validation, pagination
│   │   └── middleware/          request logging
│   ├── migrations/              Alembic environment + versions
│   ├── scripts/                 export_schema.py, seed_demo.py
│   ├── tests/                   pytest suite
│   ├── uploads/                 private resume storage (git-ignored)
│   ├── requirements.txt · .env.example · Dockerfile · alembic.ini
├── frontend/
│   ├── src/{components,pages,layouts,services,hooks,context,utils,assets}
│   ├── App.jsx · main.jsx · package.json · Dockerfile · nginx.conf
├── database/schema.sql          SQLite DDL generated from the models
├── docs/ARCHITECTURE.md
├── docker-compose.yml · README.md · .gitignore
```

## 6. Development roadmap

| Phase | Scope | Exit criteria |
|---|---|---|
| 1 | Architecture, folder structure, config, tooling | Repo builds; this document |
| 2 | SQLite schema, SQLAlchemy models, Alembic migration, `schema.sql` | Migration applies; models import |
| 3 | FastAPI app, JWT auth, bcrypt, RBAC | Auth tests pass |
| 4 | Resume upload & parsing (PDF/DOCX, validation, duplicates, scanned detection, optional OCR) | Parser + upload tests pass |
| 5 | Job CRUD | Job tests pass |
| 6 | Matching engine (skills, experience, education, semantic, TF-IDF, explanation) | Matcher unit tests pass |
| 7 | Ranking, filtering, shortlisting, interviews, feedback | Ranking + status tests pass |
| 8 | React UI (15 pages), layout, charts | `npm run build` succeeds |
| 9 | Axios integration with every endpoint | Manual end-to-end check |
| 10 | Tests, Docker, README, deployment notes | Full suite green |
