from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field, field_validator, model_validator

from app.ai.skills import normalize_skill
from app.models.enums import EmploymentType, JobStatus


class ScoringWeights(BaseModel):
    required_skills: float = Field(0.40, ge=0, le=1)
    semantic: float = Field(0.30, ge=0, le=1)
    experience: float = Field(0.20, ge=0, le=1)
    education: float = Field(0.10, ge=0, le=1)
    preferred_skills: float = Field(0.0, ge=0, le=1)

    @model_validator(mode="after")
    def non_zero(self):
        if sum(self.model_dump().values()) <= 0:
            raise ValueError("At least one weight must be positive")
        return self


def _clean_skills(v: list[str]) -> list[str]:
    seen, out = set(), []
    for s in v:
        s = s.strip()
        if not s:
            continue
        canon = normalize_skill(s)
        if canon.lower() not in seen:
            seen.add(canon.lower())
            out.append(canon[:100])
    return out


class JobBase(BaseModel):
    title: str = Field(min_length=2, max_length=200)
    description: str = Field(min_length=20, max_length=20000)
    required_skills: list[str] = Field(default_factory=list, max_length=50)
    preferred_skills: list[str] = Field(default_factory=list, max_length=50)
    min_experience: float = Field(0, ge=0, le=50)
    max_experience: float | None = Field(None, ge=0, le=50)
    required_education: str | None = Field(None, max_length=200)
    location: str | None = Field(None, max_length=150)
    employment_type: EmploymentType = EmploymentType.full_time
    vacancies: int = Field(1, ge=1, le=1000)
    status: JobStatus = JobStatus.open
    scoring_weights: ScoringWeights | None = None

    @field_validator("required_skills", "preferred_skills")
    @classmethod
    def _skills(cls, v: list[str]) -> list[str]:
        return _clean_skills(v)

    @model_validator(mode="after")
    def exp_range(self):
        if self.max_experience is not None and self.max_experience < self.min_experience:
            raise ValueError("max_experience must be greater than or equal to min_experience")
        return self


class JobCreate(JobBase):
    pass


class JobUpdate(BaseModel):
    title: str | None = Field(None, min_length=2, max_length=200)
    description: str | None = Field(None, min_length=20, max_length=20000)
    required_skills: list[str] | None = None
    preferred_skills: list[str] | None = None
    min_experience: float | None = Field(None, ge=0, le=50)
    max_experience: float | None = Field(None, ge=0, le=50)
    required_education: str | None = Field(None, max_length=200)
    location: str | None = Field(None, max_length=150)
    employment_type: EmploymentType | None = None
    vacancies: int | None = Field(None, ge=1, le=1000)
    status: JobStatus | None = None
    scoring_weights: ScoringWeights | None = None

    @field_validator("required_skills", "preferred_skills")
    @classmethod
    def _skills(cls, v):
        return _clean_skills(v) if v is not None else v


class JobOut(JobBase):
    model_config = ConfigDict(from_attributes=True)
    id: int
    recruiter_id: int
    created_at: datetime
    updated_at: datetime
    application_count: int = 0
