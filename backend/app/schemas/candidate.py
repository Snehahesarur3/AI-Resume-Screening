from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field

from app.models.enums import ParseStatus


class SkillOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    skill_name: str
    category: str
    source: str


class ResumeOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    candidate_id: int
    original_filename: str
    file_type: str
    file_size: int
    parse_status: ParseStatus
    parse_error: str | None
    is_active: bool
    created_at: datetime


class ResumeDetail(ResumeOut):
    raw_text: str | None


class CandidateOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    user_id: int | None
    full_name: str | None
    email: str | None
    phone: str | None
    location: str | None
    headline: str | None
    total_experience_years: float | None
    education: list = []
    experience: list = []
    companies: list = []
    projects: list = []
    certifications: list = []
    summary: str | None
    skills: list[SkillOut] = []
    created_at: datetime
    updated_at: datetime


class CandidateDetail(CandidateOut):
    resumes: list[ResumeOut] = []


class CandidateListItem(BaseModel):
    id: int
    full_name: str | None
    email: str | None
    location: str | None
    total_experience_years: float | None
    skills: list[str]
    applications: int
    best_score: float | None
    created_at: datetime


class CandidateUpdate(BaseModel):
    full_name: str | None = Field(None, max_length=150)
    email: str | None = Field(None, max_length=255)
    phone: str | None = Field(None, max_length=40)
    location: str | None = Field(None, max_length=150)
    headline: str | None = Field(None, max_length=255)
    total_experience_years: float | None = Field(None, ge=0, le=60)
    education: list[dict] | None = None
    experience: list[dict] | None = None
    companies: list[str] | None = None
    projects: list[dict] | None = None
    certifications: list[str] | None = None
    summary: str | None = Field(None, max_length=5000)
    skills: list[str] | None = Field(None, max_length=150)


class UploadResult(BaseModel):
    filename: str
    status: str  # created | duplicate | failed
    message: str | None = None
    resume_id: int | None = None
    candidate_id: int | None = None
    candidate_name: str | None = None
    parse_status: str | None = None
    application_id: int | None = None
    overall_score: float | None = None
    uncertain_fields: list[str] = []
