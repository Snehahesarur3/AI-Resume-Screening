import logging

from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import settings
from app.database import get_db
from app.models import Application, JobStatus, ParseStatus, Resume, User, UserRole
from app.routes.jobs import get_job_or_404
from app.schemas.candidate import ResumeDetail, ResumeOut, UploadResult
from app.services import resume_service
from app.services.analysis_service import mark_candidate_stale
from app.utils.deps import get_candidate_profile, get_current_user
from app.utils.files import delete_file, file_path, read_and_validate
from app.utils.pagination import Page, PageParams, page_response, paginate

router = APIRouter(prefix="/api/resumes", tags=["resumes"])
logger = logging.getLogger(__name__)


def get_resume_for_user(db: Session, resume_id: int, user: User) -> Resume:
    resume = db.get(Resume, resume_id)
    if resume is None:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Resume not found")
    if user.role != UserRole.recruiter and resume.candidate.user_id != user.id:
        # Do not reveal existence of other candidates' resumes.
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Resume not found")
    return resume


@router.post("/upload", response_model=list[UploadResult], status_code=status.HTTP_201_CREATED)
async def upload_resumes(
    files: list[UploadFile] = File(...),
    job_id: int | None = Form(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not files:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "No files provided")
    candidate = None
    if user.role == UserRole.candidate:
        if len(files) > 1:
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Candidates can upload one resume at a time")
        candidate = get_candidate_profile(user, db)
    elif len(files) > settings.MAX_FILES_PER_UPLOAD:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"At most {settings.MAX_FILES_PER_UPLOAD} files per upload")

    job = get_job_or_404(db, job_id) if job_id else None
    if job is not None and user.role == UserRole.candidate and job.status != JobStatus.open:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "This job is not accepting applications")

    results = []
    for upload in files:
        try:
            data, file_type, safe_name = await read_and_validate(upload)
        except HTTPException as exc:
            if len(files) == 1:
                raise
            results.append({"filename": upload.filename or "unknown", "status": "failed", "message": exc.detail})
            continue
        try:
            results.append(resume_service.ingest(db, data=data, file_type=file_type, filename=safe_name,
                                                 uploader=user, candidate=candidate, job=job))
        except Exception:
            logger.exception("Unexpected error while processing %s", safe_name)
            results.append({"filename": safe_name, "status": "failed", "message": "Unexpected processing error"})
    if len(files) == 1 and results[0]["status"] == "failed":
        raise HTTPException(422, results[0]["message"])
    return results


@router.get("", response_model=Page[ResumeOut])
def list_resumes(
    params: PageParams = Depends(),
    candidate_id: int | None = None,
    parse_status: ParseStatus | None = None,
    active_only: bool = False,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    stmt = select(Resume).order_by(Resume.created_at.desc(), Resume.id.desc())
    if user.role == UserRole.candidate:
        cand = get_candidate_profile(user, db)
        stmt = stmt.where(Resume.candidate_id == cand.id)
    elif candidate_id:
        stmt = stmt.where(Resume.candidate_id == candidate_id)
    if parse_status:
        stmt = stmt.where(Resume.parse_status == parse_status)
    if active_only:
        stmt = stmt.where(Resume.is_active.is_(True))
    items, total = paginate(db, stmt, params)
    return page_response(items, total, params)


@router.get("/{resume_id}", response_model=ResumeDetail)
def get_resume(resume_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return get_resume_for_user(db, resume_id, user)


@router.get("/{resume_id}/file")
def download_resume(resume_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    resume = get_resume_for_user(db, resume_id, user)
    path = file_path(resume.stored_filename)
    if not path.exists():
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Resume file is missing from storage")
    media = "application/pdf" if resume.file_type == "pdf" else \
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    return FileResponse(path, media_type=media, filename=resume.original_filename,
                        content_disposition_type="inline" if resume.file_type == "pdf" else "attachment")


@router.delete("/{resume_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_resume(resume_id: int, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    resume = get_resume_for_user(db, resume_id, user)
    candidate = resume.candidate
    stored = resume.stored_filename
    was_active = resume.is_active
    db.delete(resume)
    db.flush()
    replacement = db.scalars(select(Resume).where(Resume.candidate_id == candidate.id)
                             .order_by(Resume.created_at.desc(), Resume.id.desc())).first()
    if was_active and replacement is not None:
        replacement.is_active = True
    for app in db.scalars(select(Application).where(Application.candidate_id == candidate.id)):
        if app.resume_id in (None, resume_id):
            app.resume_id = replacement.id if replacement else None
    mark_candidate_stale(db, candidate.id)
    db.commit()
    delete_file(stored)
    return Response(status_code=status.HTTP_204_NO_CONTENT)
