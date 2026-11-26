"""Resume ingestion: validate → extract → parse → persist → (optionally) apply + analyse."""
import logging

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.resume_parser import ParsedResume, parse_resume
from app.ai.skills import normalize_skill, skill_category
from app.ai.text_extraction import ExtractionError, extract_text
from app.models import Application, ApplicationStatus, Candidate, CandidateSkill, Job, ParseStatus, Resume, User, UserRole
from app.services import analysis_service
from app.utils.files import delete_file, sha256, store_file

logger = logging.getLogger(__name__)


def apply_parsed_to_candidate(cand: Candidate, parsed: ParsedResume, overwrite_contact: bool) -> None:
    """Copy parsed values onto the profile. Contact fields of an account holder are only
    filled when empty; resume-derived skills are replaced but manual skills are kept."""
    for attr in ("full_name", "email", "phone", "location", "headline"):
        value = getattr(parsed, attr)
        if value and (overwrite_contact or not getattr(cand, attr)):
            setattr(cand, attr, value)
    cand.summary = parsed.summary or cand.summary
    cand.total_experience_years = parsed.total_experience_years
    cand.education = parsed.education
    cand.experience = parsed.experience
    cand.companies = parsed.companies
    cand.projects = parsed.projects
    cand.certifications = parsed.certifications

    manual = {s.skill_name.lower() for s in cand.skills if s.source == "manual"}
    cand.skills[:] = [s for s in cand.skills if s.source == "manual"]
    for name, category in parsed.skills.items():
        if name.lower() not in manual:
            cand.skills.append(CandidateSkill(skill_name=name, category=category, source="resume"))


def set_manual_skills(cand: Candidate, skills: list[str]) -> None:
    """Replace the whole skill list with a user-corrected list."""
    existing = {s.skill_name.lower(): s for s in cand.skills}
    wanted: dict[str, str] = {}
    for raw in skills:
        if raw.strip():
            canon = normalize_skill(raw)[:100]
            wanted.setdefault(canon.lower(), canon)
    cand.skills[:] = [existing[k] for k in existing if k in wanted]
    for key, canon in wanted.items():
        if key not in existing:
            cand.skills.append(CandidateSkill(skill_name=canon, category=skill_category(canon), source="manual"))


def ensure_application(db: Session, cand: Candidate, job: Job, resume: Resume, source: str) -> Application:
    app = db.scalar(select(Application).where(Application.candidate_id == cand.id, Application.job_id == job.id))
    if app is None:
        app = Application(candidate_id=cand.id, job_id=job.id, resume_id=resume.id, source=source,
                          status=ApplicationStatus.applied)
        db.add(app)
    else:
        app.resume_id = resume.id
    db.flush()
    return app


def ingest(
    db: Session,
    *,
    data: bytes,
    file_type: str,
    filename: str,
    uploader: User,
    candidate: Candidate | None = None,
    job: Job | None = None,
) -> dict:
    """Process one resume file. Returns a dict matching ``UploadResult``."""
    digest = sha256(data)
    result: dict = {"filename": filename, "uncertain_fields": []}

    # ---- duplicate detection
    dup_stmt = select(Resume).where(Resume.file_hash == digest)
    if candidate is not None:
        dup_stmt = dup_stmt.where(Resume.candidate_id == candidate.id)
    duplicate = db.scalars(dup_stmt.order_by(Resume.id.desc())).first()
    if duplicate is not None:
        result.update(status="duplicate", resume_id=duplicate.id, candidate_id=duplicate.candidate_id,
                      candidate_name=duplicate.candidate.full_name, parse_status=duplicate.parse_status.value,
                      message="This resume was already uploaded")
        if job is not None and uploader.role == UserRole.recruiter:
            app = ensure_application(db, duplicate.candidate, job, duplicate, source="recruiter")
            analysis = analysis_service.analyze(db, duplicate, job, commit=False)
            db.commit()
            result.update(application_id=app.id, overall_score=analysis.overall_score,
                          message="Already uploaded — linked to the selected job")
        return result

    # ---- extraction
    try:
        extraction = extract_text(data, file_type)
    except ExtractionError as exc:
        logger.info("Extraction failed for %s: %s", filename, exc)
        result.update(status="failed", message=str(exc), parse_status=ParseStatus.failed.value)
        return result

    parsed = parse_resume(extraction.text) if extraction.status == "parsed" else ParsedResume()
    parse_status = ParseStatus(extraction.status)
    if parse_status == ParseStatus.parsed and len(parsed.uncertain_fields) >= 4:
        parse_status = ParseStatus.partial

    stored = store_file(data, file_type)
    try:
        # ---- candidate resolution
        is_self_upload = candidate is not None
        if candidate is None:
            if parsed.email:
                candidate = db.scalar(select(Candidate).where(Candidate.email == parsed.email))
            if candidate is None:
                candidate = Candidate(created_by_user_id=uploader.id, education=[], experience=[], companies=[],
                                      projects=[], certifications=[])
                db.add(candidate)
                db.flush()

        if parse_status in (ParseStatus.parsed, ParseStatus.partial):
            apply_parsed_to_candidate(candidate, parsed, overwrite_contact=not is_self_upload and candidate.user_id is None)

        for r in candidate.resumes:
            r.is_active = False
        resume = Resume(
            candidate_id=candidate.id, uploaded_by=uploader.id, original_filename=filename, stored_filename=stored,
            file_type=file_type, file_size=len(data), file_hash=digest, raw_text=extraction.text or None,
            parse_status=parse_status, parse_error=extraction.message, is_active=True,
        )
        db.add(resume)
        db.flush()
        db.refresh(candidate)
        analysis_service.mark_candidate_stale(db, candidate.id)

        result.update(status="created", resume_id=resume.id, candidate_id=candidate.id,
                      candidate_name=candidate.full_name, parse_status=parse_status.value,
                      message=extraction.message, uncertain_fields=parsed.uncertain_fields)

        # Re-point existing applications of this candidate to the new resume.
        for app in db.scalars(select(Application).where(Application.candidate_id == candidate.id)):
            app.resume_id = resume.id

        if job is not None:
            app = ensure_application(db, candidate, job, resume, source="recruiter" if uploader.role == UserRole.recruiter else "candidate")
            result["application_id"] = app.id
            if resume.raw_text:
                analysis = analysis_service.analyze(db, resume, job, commit=False)
                result["overall_score"] = analysis.overall_score
        db.commit()
    except Exception:
        db.rollback()
        delete_file(stored)
        raise
    return result
