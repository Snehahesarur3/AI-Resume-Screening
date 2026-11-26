from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Application, Job, JobStatus, Recruiter, User, UserRole
from app.schemas.job import JobCreate, JobOut, JobUpdate
from app.services.analysis_service import mark_job_stale
from app.utils.deps import get_current_user, get_recruiter_profile
from app.utils.pagination import Page, PageParams, page_response, paginate

router = APIRouter(prefix="/api/jobs", tags=["jobs"])


def _job_out(job: Job, count: int = 0) -> dict:
    data = JobOut.model_validate(job, from_attributes=True).model_dump()
    data["application_count"] = count
    return data


def _counts(db: Session, job_ids: list[int]) -> dict[int, int]:
    if not job_ids:
        return {}
    rows = db.execute(select(Application.job_id, func.count()).where(Application.job_id.in_(job_ids)).group_by(Application.job_id))
    return dict(rows.all())


def get_job_or_404(db: Session, job_id: int) -> Job:
    job = db.get(Job, job_id)
    if job is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    return job


@router.post("", response_model=JobOut, status_code=status.HTTP_201_CREATED)
def create_job(body: JobCreate, recruiter: Recruiter = Depends(get_recruiter_profile), db: Session = Depends(get_db)):
    data = body.model_dump()
    job = Job(recruiter_id=recruiter.id, **data)
    db.add(job)
    db.commit()
    db.refresh(job)
    return _job_out(job)


@router.get("", response_model=Page[JobOut])
def list_jobs(
    params: PageParams = Depends(),
    q: str | None = Query(None, max_length=100),
    status_: JobStatus | None = Query(None, alias="status"),
    mine: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Job).order_by(Job.created_at.desc(), Job.id.desc())
    if user.role == UserRole.candidate:
        stmt = stmt.where(Job.status == JobStatus.open)  # candidates only see published jobs
    elif status_:
        stmt = stmt.where(Job.status == status_)
    if mine and user.role == UserRole.recruiter and user.recruiter:
        stmt = stmt.where(Job.recruiter_id == user.recruiter.id)
    if q:
        like = f"%{q}%"
        stmt = stmt.where(or_(Job.title.ilike(like), Job.location.ilike(like), Job.description.ilike(like)))
    items, total = paginate(db, stmt, params)
    counts = _counts(db, [j.id for j in items]) if user.role == UserRole.recruiter else {}
    return page_response([_job_out(j, counts.get(j.id, 0)) for j in items], total, params)


@router.get("/{job_id}", response_model=JobOut)
def get_job(job_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    job = get_job_or_404(db, job_id)
    if user.role == UserRole.candidate and job.status != JobStatus.open:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Job not found")
    count = _counts(db, [job.id]).get(job.id, 0) if user.role == UserRole.recruiter else 0
    return _job_out(job, count)


@router.put("/{job_id}", response_model=JobOut)
def update_job(job_id: int, body: JobUpdate, recruiter: Recruiter = Depends(get_recruiter_profile), db: Session = Depends(get_db)):
    job = get_job_or_404(db, job_id)
    if job.recruiter_id != recruiter.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only edit jobs you created")
    changes = body.model_dump(exclude_unset=True)
    new_min = changes.get("min_experience", job.min_experience)
    new_max = changes.get("max_experience", job.max_experience)
    if new_max is not None and new_min is not None and new_max < new_min:
        raise HTTPException(422,"max_experience must be >= min_experience")
    for k, v in changes.items():
        setattr(job, k, v)
    scoring_fields = {"title", "description", "required_skills", "preferred_skills", "min_experience",
                      "max_experience", "required_education", "scoring_weights"}
    if scoring_fields & changes.keys():
        mark_job_stale(db, job.id)
    db.commit()
    db.refresh(job)
    return _job_out(job, _counts(db, [job.id]).get(job.id, 0))


@router.delete("/{job_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_job(job_id: int, recruiter: Recruiter = Depends(get_recruiter_profile), db: Session = Depends(get_db)):
    job = get_job_or_404(db, job_id)
    if job.recruiter_id != recruiter.id:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "You can only delete jobs you created")
    db.delete(job)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
