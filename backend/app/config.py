"""Application settings loaded from environment variables / .env."""
from functools import lru_cache
from pathlib import Path

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=BASE_DIR / ".env", env_file_encoding="utf-8", extra="ignore")

    APP_NAME: str = "AI Resume Screening & Recruitment Agent"
    ENVIRONMENT: str = "development"

    # SQLite file database. Relative paths are resolved against the backend/ folder.
    DATABASE_URL: str = "sqlite:///data/recruitment.db"

    JWT_SECRET: str = "change-me-in-env"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 60 * 8

    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    UPLOAD_DIR: Path = BASE_DIR / "uploads"
    MAX_UPLOAD_MB: int = 5
    MAX_FILES_PER_UPLOAD: int = 50

    # AI
    USE_EMBEDDINGS: bool = True
    EMBEDDING_MODEL: str = "sentence-transformers/all-MiniLM-L6-v2"
    ENABLE_OCR: bool = False  # requires Tesseract installed on the host
    # Tesseract "tessdata" folder. Leave empty to let PyMuPDF find it via TESSDATA_PREFIX or PATH.
    OCR_TESSDATA: str = ""
    OCR_LANGUAGE: str = "eng"

    # Default scoring weights (normalised at runtime)
    WEIGHT_REQUIRED_SKILLS: float = 0.40
    WEIGHT_SEMANTIC: float = 0.30
    WEIGHT_EXPERIENCE: float = 0.20
    WEIGHT_EDUCATION: float = 0.10
    WEIGHT_PREFERRED_SKILLS: float = 0.0

    LOG_LEVEL: str = "INFO"

    @field_validator("DATABASE_URL")
    @classmethod
    def _abs_sqlite_path(cls, v: str) -> str:
        """Make relative SQLite file paths independent of the current working directory."""
        prefix = "sqlite:///"
        if v.startswith(prefix):
            path = v[len(prefix):]
            if path and path != ":memory:" and not Path(path).is_absolute():
                return prefix + (BASE_DIR / path).as_posix()
        return v

    @field_validator("UPLOAD_DIR", mode="before")
    @classmethod
    def _abs_upload_dir(cls, v):
        p = Path(v)
        return p if p.is_absolute() else BASE_DIR / p

    @property
    def cors_origins_list(self) -> list[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def default_weights(self) -> dict[str, float]:
        return {
            "required_skills": self.WEIGHT_REQUIRED_SKILLS,
            "semantic": self.WEIGHT_SEMANTIC,
            "experience": self.WEIGHT_EXPERIENCE,
            "education": self.WEIGHT_EDUCATION,
            "preferred_skills": self.WEIGHT_PREFERRED_SKILLS,
        }

    @property
    def max_upload_bytes(self) -> int:
        return self.MAX_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
