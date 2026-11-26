from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.database import get_db
from app.models import Application, ApplicationStatus, Candidate, Interview, InterviewStatus, User, UserRole
from app.schemas.application import InterviewCreate, InterviewOut, InterviewUpdate
from app.services.serializers import interview_out
from app.utils.deps import get_current_user, require_recruiter

router = APIRouter(prefix="/api/interviews", tags=["interviews"])


def _naive(dt: datetime) -> datetime:
    return dt.replace(tzinfo=None) if dt.tzinfo else dt


@router.post("", response_model=InterviewOut, status_code=status.HTTP_201_CREATED)
def schedule(body: InterviewCreate, user: User = Depends(require_recruiter), db: Session = Depends(get_db)):
    app = db.get(Application, body.application_id)
    if app is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Application not found")
    if app.status in (ApplicationStatus.rejected, ApplicationStatus.selected):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Cannot schedule an interview for a '{app.status.value}' application")
    data = body.model_dump()
    data["scheduled_at"] = _naive(data["scheduled_at"])
    iv = Interview(created_by=user.id, **data)
    db.add(iv)
    app.status = ApplicationStatus.interview_scheduled
    db.commit()
    db.refresh(iv)
    return interview_out(iv)


@router.get("", response_model=list[InterviewOut])
def list_interviews(
    job_id: int | None = None,
    application_id: int | None = None,
    status_: InterviewStatus | None = Query(None, alias="status"),
    upcoming: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = (select(Interview).join(Application).join(Candidate)
            .options(selectinload(Interview.application).selectinload(Application.candidate),
                     selectinload(Interview.application).selectinload(Application.job))
            .order_by(Interview.scheduled_at.asc()))
    if user.role == UserRole.candidate:
        stmt = stmt.where(Candidate.user_id == user.id)
    if job_id:
        stmt = stmt.where(Application.job_id == job_id)
    if application_id:
        stmt = stmt.where(Interview.application_id == application_id)
    if status_:
        stmt = stmt.where(Interview.status == status_)
    if upcoming:
        stmt = stmt.where(Interview.scheduled_at >= datetime.now())
    return [interview_out(iv) for iv in db.scalars(stmt).all()]


@router.put("/{interview_id}", response_model=InterviewOut)
def update_interview(interview_id: int, body: InterviewUpdate, _: User = Depends(require_recruiter),
                     db: Session = Depends(get_db)):
    iv = db.get(Interview, interview_id)
    if iv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Interview not found")
    changes = body.model_dump(exclude_unset=True)
    if "scheduled_at" in changes and changes["scheduled_at"] is not None:
        changes["scheduled_at"] = _naive(changes["scheduled_at"])
    for k, v in changes.items():
        if v is not None:
            setattr(iv, k, v)
    db.commit()
    db.refresh(iv)
    return interview_out(iv)


@router.delete("/{interview_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_interview(interview_id: int, _: User = Depends(require_recruiter), db: Session = Depends(get_db)):
    iv = db.get(Interview, interview_id)
    if iv is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Interview not found")
    db.delete(iv)
    db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)
