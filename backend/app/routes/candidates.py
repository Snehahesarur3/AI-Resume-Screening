from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Application, Candidate, CandidateSkill, Resume, ResumeAnalysis, User, UserRole
from app.schemas.candidate import CandidateDetail, CandidateListItem, CandidateUpdate
from app.services.analysis_service import mark_candidate_stale
from app.services.resume_service import set_manual_skills
from app.utils.deps import get_candidate_profile, get_current_user, require_recruiter
from app.utils.pagination import Page, PageParams, page_response

router = APIRouter(prefix="/api/candidates", tags=["candidates"])


def _get_candidate_for_user(db: Session, candidate_id: int, user: User) -> Candidate:
    cand = db.get(Candidate, candidate_id)
    if cand is None or (user.role != UserRole.recruiter and cand.user_id != user.id):
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Candidate not found")
    return cand


@router.get("", response_model=Page[CandidateListItem])
def list_candidates(
    params: PageParams = Depends(),
    q: str | None = Query(None, max_length=100),
    skill: list[str] = Query(default=[]),
    min_experience: float | None = Query(None, ge=0),
    max_experience: float | None = Query(None, ge=0),
    location: str | None = Query(None, max_length=100),
    job_id: int | None = None,
    _: User = Depends(require_recruiter),
    db: Session = Depends(get_db),
):
    stmt = select(Candidate).options(selectinload(Candidate.skills))
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Candidate.full_name.ilike(like), Candidate.email.ilike(like), Candidate.headline.ilike(like)))
    for s in skill:
        if s.strip():
            stmt = stmt.where(Candidate.skills.any(func.lower(CandidateSkill.skill_name) == s.strip().lower()))
    if min_experience is not None:
        stmt = stmt.where(Candidate.total_experience_years >= min_experience)
    if max_experience is not None:
        stmt = stmt.where(Candidate.total_experience_years <= max_experience)
    if location:
        stmt = stmt.where(Candidate.location.ilike(f"%{location}%"))
    if job_id:
        stmt = stmt.where(Candidate.applications.any(Application.job_id == job_id))

    total = db.scalar(select(func.count()).select_from(stmt.subquery())) or 0
    cands = db.scalars(stmt.order_by(Candidate.created_at.desc(), Candidate.id.desc())
                       .offset(params.offset).limit(params.page_size)).all()
    ids = [c.id for c in cands]
    app_counts = dict(db.execute(select(Application.candidate_id, func.count()).where(Application.candidate_id.in_(ids))
                                 .group_by(Application.candidate_id)).all()) if ids else {}
    best = dict(db.execute(select(Resume.candidate_id, func.max(ResumeAnalysis.overall_score))
                           .join(ResumeAnalysis, ResumeAnalysis.resume_id == Resume.id)
                           .where(Resume.candidate_id.in_(ids)).group_by(Resume.candidate_id)).all()) if ids else {}
    items = [{
        "id": c.id, "full_name": c.full_name, "email": c.email, "location": c.location,
        "total_experience_years": c.total_experience_years, "skills": [s.skill_name for s in c.skills],
        "applications": app_counts.get(c.id, 0), "best_score": best.get(c.id), "created_at": c.created_at,
    } for c in cands]
    return page_response(items, total, params)


@router.get("/me", response_model=CandidateDetail)
def my_profile(cand: Candidate = Depends(get_candidate_profile)):
    return cand


@router.get("/{candidate_id}", response_model=CandidateDetail)
def get_candidate(candidate_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return _get_candidate_for_user(db, candidate_id, user)


@router.put("/{candidate_id}", response_model=CandidateDetail)
def update_candidate(candidate_id: int, body: CandidateUpdate, user: User = Depends(get_current_user),
                     db: Session = Depends(get_db)):
    cand = _get_candidate_for_user(db, candidate_id, user)
    changes = body.model_dump(exclude_unset=True)
    skills = changes.pop("skills", None)
    for k, v in changes.items():
        setattr(cand, k, v)
    if skills is not None:
        set_manual_skills(cand, skills)
    mark_candidate_stale(db, cand.id)  # corrected data → scores must be recomputed
    db.commit()
    db.refresh(cand)
    return cand
