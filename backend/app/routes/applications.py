import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import (Application, ApplicationStatus, Candidate, Interview, JobStatus, Recruiter, RecruiterFeedback,
                        Resume, ResumeAnalysis, User, UserRole)
from app.routes.jobs import get_job_or_404
from app.schemas.application import ApplicationCreate, ApplicationOut, FeedbackCreate, FeedbackOut, StatusUpdate
from app.services import analysis_service
from app.services.serializers import application_out, feedback_out
from app.utils.deps import get_candidate_profile, get_current_user, get_recruiter_profile, require_recruiter
from app.utils.pagination import Page, PageParams, page_response, paginate

router = APIRouter(prefix="/api/applications", tags=["applications"])
logger = logging.getLogger(__name__)


def get_application_for_user(db: Session, application_id: int, user: User) -> Application:
    app = db.get(Application, application_id)
    if app is None or (user.role != UserRole.recruiter and app.candidate.user_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found")
    return app


def _analysis_map(db: Session, apps: list[Application]) -> dict[int, ResumeAnalysis]:
    pairs = [(a.resume_id, a.job_id) for a in apps if a.resume_id]
    if not pairs:
        return {}
    resume_ids = {p[0] for p in pairs}
    rows = db.scalars(select(ResumeAnalysis).where(ResumeAnalysis.resume_id.in_(resume_ids))).all()
    by_pair = {(r.resume_id, r.job_id): r for r in rows}
    return {a.id: by_pair.get((a.resume_id, a.job_id)) for a in apps}


@router.post("", response_model=ApplicationOut, status_code=status.HTTP_201_CREATED)
def create_application(body: ApplicationCreate, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = get_job_or_404(db, body.job_id)
    if user.role == UserRole.candidate:
        if job.status != JobStatus.open:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "This job is not accepting applications")
        cand = get_candidate_profile(user, db)
        source = "candidate"
    else:
        if not body.candidate_id:
            raise HTTPException(422, "candidate_id is required when a recruiter creates an application")
        cand = db.get(Candidate, body.candidate_id)
        if cand is None:
            raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidate not found")
        source = "recruiter"

    resume = db.scalars(select(Resume).where(Resume.candidate_id == cand.id, Resume.is_active.is_(True))
                        .order_by(Resume.id.desc())).first()
    if resume is None:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Upload a resume before applying")
    if db.scalar(select(Application).where(Application.candidate_id == cand.id, Application.job_id == job.id)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An application for this job already exists")

    app = Application(candidate_id=cand.id, job_id=job.id, resume_id=resume.id, source=source,
                      cover_note=body.cover_note, status=ApplicationStatus.applied)
    db.add(app)
    db.commit()
    db.refresh(app)
    analysis = None
    if resume.raw_text:
        try:
            analysis = analysis_service.analyze(db, resume, job)
        except Exception:  # scoring failure must not lose the application
            logger.exception("Analysis failed for application %s", app.id)
    return application_out(app, analysis)


@router.get("", response_model=Page[ApplicationOut])
def list_applications(
    params: PageParams = Depends(),
    job_id: int | None = None,
    candidate_id: int | None = None,
    status_: list[ApplicationStatus] = Query(default=[], alias="status"),
    q: str | None = Query(None, max_length=100),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (select(Application).join(Candidate)
            .options(selectinload(Application.candidate).selectinload(Candidate.skills), selectinload(Application.job))
            .order_by(Application.created_at.desc(), Application.id.desc()))
    if user.role == UserRole.candidate:
        stmt = stmt.where(Candidate.user_id == user.id)
    elif candidate_id:
        stmt = stmt.where(Application.candidate_id == candidate_id)
    if job_id:
        stmt = stmt.where(Application.job_id == job_id)
    if status_:
        stmt = stmt.where(Application.status.in_(status_))
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Candidate.full_name.ilike(like), Candidate.email.ilike(like)))
    items, total = paginate(db, stmt, params)
    amap = _analysis_map(db, items)
    return page_response([application_out(a, amap.get(a.id)) for a in items], total, params)


@router.get("/{application_id}", response_model=ApplicationOut)
def get_application(application_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app = get_application_for_user(db, application_id, user)
    return application_out(app, analysis_service.latest_analysis_for_application(db, app))


@router.put("/{application_id}/status", response_model=ApplicationOut)
def update_status(application_id: int, body: StatusUpdate, user: User = Depends(require_recruiter),
                  db: Session = Depends(get_db)):
    app = get_application_for_user(db, application_id, user)
    old = app.status
    app.status = body.status
    app.status_note = body.note
    db.commit()
    db.refresh(app)
    logger.info("Application %s status %s -> %s by user %s", app.id, old.value, body.status.value, user.id)
    return application_out(app, analysis_service.latest_analysis_for_application(db, app))


@router.delete("/{application_id}", status_code=status.HTTP_204_NO_CONTENT)
def withdraw_application(application_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    app = get_application_for_user(db, application_id, user)
    if user.role == UserRole.candidate and app.status not in (ApplicationStatus.applied, ApplicationStatus.under_review):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Application can no longer be withdrawn")
    db.delete(app)
    db.commit()


# ---------------------------------------------------------------- feedback

@router.get("/{application_id}/feedback", response_model=list[FeedbackOut])
def list_feedback(application_id: int, user: User = Depends(require_recruiter), db: Session = Depends(get_db)):
    app = get_application_for_user(db, application_id, user)
    return [feedback_out(f) for f in sorted(app.feedback, key=lambda f: f.created_at, reverse=True)]


@router.post("/{application_id}/feedback", response_model=FeedbackOut, status_code=status.HTTP_201_CREATED)
def add_feedback(application_id: int, body: FeedbackCreate, recruiter: Recruiter = Depends(get_recruiter_profile),
                 db: Session = Depends(get_db)):
    app = db.get(Application, application_id)
    if app is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found")
    if body.interview_id is not None:
        iv = db.get(Interview, body.interview_id)
        if iv is None or iv.application_id != app.id:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Interview does not belong to this application")
    fb = RecruiterFeedback(application_id=app.id, recruiter_id=recruiter.id, **body.model_dump())
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return feedback_out(fb)
