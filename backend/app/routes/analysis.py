"""AI analysis and candidate ranking endpoints."""
from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Application, ApplicationStatus, Candidate, ResumeAnalysis, User, UserRole
from app.routes.jobs import get_job_or_404
from app.routes.resumes import get_resume_for_user
from app.schemas.application import AnalysisOut, RankingItem
from app.services import analysis_service
from app.utils.deps import get_current_user, require_recruiter

router = APIRouter(tags=["analysis"])


def _check_candidate_can_view(db: Session, user: User, resume_id: int, job_id: int) -> None:
    if user.role == UserRole.candidate:
        # Candidates may only see analyses for jobs they applied to with their own resume.
        app = db.scalar(select(Application).join(Candidate).where(
            Candidate.user_id == user.id, Application.job_id == job_id))
        if app is None:
            raise HTTPException(status.HTTP_403_FORBIDDEN, "Apply to this job to see your match analysis")


@router.post("/api/analysis/{resume_id}/{job_id}", response_model=AnalysisOut)
def run_analysis(resume_id: int, job_id: int, user: User = Depends(require_recruiter), db: Session = Depends(get_db)):
    resume = get_resume_for_user(db, resume_id, user)
    job = get_job_or_404(db, job_id)
    if not resume.raw_text:
        raise HTTPException(422, "Resume has no extractable text; it cannot be analysed")
    return analysis_service.analyze(db, resume, job)


@router.get("/api/analysis/{resume_id}/{job_id}", response_model=AnalysisOut)
def get_analysis(resume_id: int, job_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    resume = get_resume_for_user(db, resume_id, user)
    job = get_job_or_404(db, job_id)
    _check_candidate_can_view(db, user, resume_id, job_id)
    if not resume.raw_text:
        raise HTTPException(422, "Resume has no extractable text; it cannot be analysed")
    return analysis_service.get_or_analyze(db, resume, job)


@router.get("/api/jobs/{job_id}/rankings", response_model=list[RankingItem])
def rankings(
    job_id: int,
    min_experience: float | None = Query(None, ge=0),
    max_experience: float | None = Query(None, ge=0),
    skill: list[str] = Query(default=[]),
    location: str | None = Query(None, max_length=100),
    status_: list[ApplicationStatus] = Query(default=[], alias="status"),
    min_score: float | None = Query(None, ge=0, le=100),
    _: User = Depends(require_recruiter),
    db: Session = Depends(get_db),
):
    job = get_job_or_404(db, job_id)
    apps = db.scalars(
        select(Application).where(Application.job_id == job.id)
        .options(selectinload(Application.candidate).selectinload(Candidate.skills), selectinload(Application.resume))
    ).all()

    rows = []
    for app in apps:
        if app.resume is None or not app.resume.raw_text:
            continue
        cand = app.candidate
        if min_experience is not None and (cand.total_experience_years or 0) < min_experience:
            continue
        if max_experience is not None and (cand.total_experience_years is None or cand.total_experience_years > max_experience):
            continue
        if location and (not cand.location or location.lower() not in cand.location.lower()):
            continue
        if status_ and app.status not in status_:
            continue
        cand_skills = {s.skill_name.lower() for s in cand.skills}
        if skill and not all(s.strip().lower() in cand_skills for s in skill if s.strip()):
            continue
        analysis: ResumeAnalysis = analysis_service.get_or_analyze(db, app.resume, job)
        if min_score is not None and analysis.overall_score < min_score:
            continue
        rows.append((app, analysis))

    rows.sort(key=lambda r: (-r[1].overall_score, -r[1].required_skill_score, r[0].id))
    out = []
    for i, (app, a) in enumerate(rows, start=1):
        req = [m for m in a.skill_matches if m.skill_type.value == "required"]
        out.append({
            "rank": i,
            "application_id": app.id,
            "candidate_id": app.candidate_id,
            "candidate_name": app.candidate.full_name,
            "candidate_email": app.candidate.email,
            "location": app.candidate.location,
            "experience_years": app.candidate.total_experience_years,
            "status": app.status,
            "overall_score": a.overall_score,
            "required_skill_score": a.required_skill_score,
            "semantic_score": a.semantic_score,
            "experience_score": a.experience_score,
            "education_score": a.education_score,
            "matched_skills": [m.skill_name for m in req if m.matched],
            "missing_skills": [m.skill_name for m in req if not m.matched],
            "resume_id": app.resume_id,
        })
    return out
