"""Import every model so Base.metadata is complete (used by Alembic and tests)."""
from app.models.analysis import ResumeAnalysis, SkillMatch
from app.models.application import Application, Interview, RecruiterFeedback
from app.models.candidate import Candidate, CandidateSkill
from app.models.enums import (
    ApplicationStatus,
    EmploymentType,
    InterviewMode,
    InterviewStatus,
    JobStatus,
    ParseStatus,
    Recommendation,
    SkillType,
    UserRole,
)
from app.models.job import Job
from app.models.resume import Resume
from app.models.user import Recruiter, User

__all__ = [
    "Application", "ApplicationStatus", "Candidate", "CandidateSkill", "EmploymentType", "Interview",
    "InterviewMode", "InterviewStatus", "Job", "JobStatus", "ParseStatus", "Recommendation", "Recruiter",
    "RecruiterFeedback", "Resume", "ResumeAnalysis", "SkillMatch", "SkillType", "User", "UserRole",
]
