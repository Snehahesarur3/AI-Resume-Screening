"""Secure upload validation and private file storage."""
import hashlib
import io
import os
import uuid
import zipfile
from pathlib import Path

from fastapi import HTTPException, UploadFile, status

from app.config import settings

ALLOWED_EXTENSIONS = {".pdf": "pdf", ".docx": "docx"}


def _detect_type(data: bytes, ext: str) -> str | None:
    if ext == ".pdf" and data[:5] == b"%PDF-":
        return "pdf"
    if ext == ".docx" and data[:4] == b"PK\x03\x04":
        try:
            with zipfile.ZipFile(io.BytesIO(data)) as zf:
                if "word/document.xml" in zf.namelist():
                    return "docx"
        except zipfile.BadZipFile:
            return None
    return None


async def read_and_validate(upload: UploadFile) -> tuple[bytes, str, str]:
    """Return (bytes, file_type, safe_original_name) or raise HTTP 400/413."""
    original = os.path.basename(upload.filename or "").strip()
    if not original:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File name is missing")
    ext = Path(original).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Unsupported file type '{ext}'. Only PDF and DOCX are allowed")

    data = await upload.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise HTTPException(413, f"File exceeds {settings.MAX_UPLOAD_MB} MB limit")
    if not data:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File is empty")
    file_type = _detect_type(data, ext)
    if not file_type:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "File content does not match its extension or is corrupted")
    safe_name = "".join(c for c in original if c.isalnum() or c in " ._-()")[:200] or f"resume{ext}"
    return data, file_type, safe_name


def sha256(data: bytes) -> str:
    return hashlib.sha256(data).hexdigest()


def store_file(data: bytes, file_type: str) -> str:
    settings.UPLOAD_DIR.mkdir(parents=True, exist_ok=True)
    name = f"{uuid.uuid4().hex}.{file_type}"
    (settings.UPLOAD_DIR / name).write_bytes(data)
    return name


def file_path(stored_name: str) -> Path:
    path = (settings.UPLOAD_DIR / stored_name).resolve()
    if settings.UPLOAD_DIR.resolve() not in path.parents:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Invalid file reference")
    return path


def delete_file(stored_name: str) -> None:
    try:
        file_path(stored_name).unlink(missing_ok=True)
    except Exception:
        pass
