from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ApplicationStatus, InterviewMode, InterviewStatus, Recommendation, SkillType


class SkillMatchOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    skill_name: str
    skill_type: SkillType
    matched: bool


class AnalysisOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    resume_id: int
    job_id: int
    overall_score: float
    required_skill_score: float
    preferred_skill_score: float
    semantic_score: float
    tfidf_score: float
    experience_score: float
    education_score: float
    candidate_experience_years: float | None
    weights: dict
    semantic_method: str
    explanation: str
    missing_info: list
    skill_matches: list[SkillMatchOut]
    created_at: datetime
    updated_at: datetime


class ApplicationCreate(BaseModel):
    job_id: int
    candidate_id: int | None = None  # recruiters only
    cover_note: str | None = Field(None, max_length=3000)


class StatusUpdate(BaseModel):
    status: ApplicationStatus
    note: str | None = Field(None, max_length=500)


class ApplicationOut(BaseModel):
    id: int
    candidate_id: int
    candidate_name: str | None
    candidate_email: str | None
    candidate_experience: float | None
    candidate_location: str | None
    candidate_skills: list[str] = []
    job_id: int
    job_title: str
    resume_id: int | None
    status: ApplicationStatus
    status_note: str | None
    source: str
    cover_note: str | None
    overall_score: float | None
    applied_at: datetime
    updated_at: datetime


class RankingItem(BaseModel):
    rank: int
    application_id: int
    candidate_id: int
    candidate_name: str | None
    candidate_email: str | None
    location: str | None
    experience_years: float | None
    status: ApplicationStatus
    overall_score: float
    required_skill_score: float
    semantic_score: float
    experience_score: float
    education_score: float
    matched_skills: list[str]
    missing_skills: list[str]
    resume_id: int


class InterviewCreate(BaseModel):
    application_id: int
    scheduled_at: datetime
    duration_minutes: int = Field(60, ge=10, le=480)
    mode: InterviewMode = InterviewMode.online
    location_or_link: str | None = Field(None, max_length=500)
    interviewer: str | None = Field(None, max_length=150)
    round_name: str | None = Field(None, max_length=100)


class InterviewUpdate(BaseModel):
    scheduled_at: datetime | None = None
    duration_minutes: int | None = Field(None, ge=10, le=480)
    mode: InterviewMode | None = None
    location_or_link: str | None = Field(None, max_length=500)
    interviewer: str | None = Field(None, max_length=150)
    round_name: str | None = Field(None, max_length=100)
    status: InterviewStatus | None = None


class InterviewOut(BaseModel):
    id: int
    application_id: int
    candidate_id: int
    candidate_name: str | None
    job_id: int
    job_title: str
    scheduled_at: datetime
    duration_minutes: int
    mode: InterviewMode
    location_or_link: str | None
    interviewer: str | None
    round_name: str | None
    status: InterviewStatus
    created_at: datetime


class FeedbackCreate(BaseModel):
    interview_id: int | None = None
    rating: int = Field(ge=1, le=5)
    recommendation: Recommendation
    comments: str | None = Field(None, max_length=5000)


class FeedbackOut(BaseModel):
    id: int
    application_id: int
    interview_id: int | None
    recruiter_name: str | None
    rating: int
    recommendation: Recommendation
    comments: str | None
    created_at: datetime
