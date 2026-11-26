"""OCR for scanned (image-only) PDFs.

Tests that need Tesseract are skipped when it isn't installed. Set TEST_TESSDATA
to the tessdata folder if Tesseract isn't on PATH.
"""
import os
from pathlib import Path

import pymupdf
import pytest

from app.ai.resume_parser import parse_resume
from app.ai.text_extraction import extract_text
from app.config import settings
from tests.conftest import SAMPLE_RESUME

PDF_MIME = "application/pdf"


def _find_tessdata() -> str | None:
    candidates = [os.getenv("TEST_TESSDATA"), settings.OCR_TESSDATA or None]
    if os.name == "nt":
        candidates += [str(Path(os.getenv("LOCALAPPDATA", "")) / "Programs/Tesseract-OCR/tessdata"),
                       r"C:\Program Files\Tesseract-OCR\tessdata"]
    for c in candidates:
        if c and (Path(c) / "eng.traineddata").exists():
            return c
    try:
        return pymupdf.get_tessdata()
    except Exception:
        return None


TESSDATA = _find_tessdata()
needs_tesseract = pytest.mark.skipif(TESSDATA is None, reason="Tesseract OCR is not installed")


def scanned_pdf(text: str) -> bytes:
    """Render a text page to a bitmap and wrap it in a new PDF: no text layer at all."""
    src = pymupdf.open()
    src.new_page().insert_textbox(pymupdf.Rect(40, 40, 560, 800), text, fontsize=11)
    jpeg = src[0].get_pixmap(dpi=200).tobytes("jpeg")  # real scanners produce compressed JPEG pages
    out = pymupdf.open()
    page = out.new_page(width=src[0].rect.width, height=src[0].rect.height)
    page.insert_image(page.rect, stream=jpeg)
    data = out.tobytes(deflate=True)
    src.close()
    out.close()
    return data


@pytest.fixture()
def ocr_on(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_OCR", True)
    monkeypatch.setattr(settings, "OCR_TESSDATA", TESSDATA or "")


def test_scanned_pdf_has_no_text_layer():
    res = extract_text(scanned_pdf(SAMPLE_RESUME), "pdf")
    assert res.status == "scanned" and not res.used_ocr


@needs_tesseract
def test_ocr_reads_scanned_resume(ocr_on):
    res = extract_text(scanned_pdf(SAMPLE_RESUME), "pdf")
    assert res.status == "parsed" and res.used_ocr
    assert "review" in res.message
    parsed = parse_resume(res.text)
    assert parsed.email == "priya.sharma@example.com"
    assert parsed.full_name == "Priya Sharma"
    assert {"Java", "Spring Boot", "MySQL"} <= parsed.skills.keys()
    assert parsed.total_experience_years == 4.0


@needs_tesseract
def test_scanned_upload_is_parsed_and_scored_via_api(client, recruiter, job, ocr_on):
    r = client.post("/api/resumes/upload", headers=recruiter, data={"job_id": str(job["id"])},
                    files=[("files", ("scan.pdf", scanned_pdf(SAMPLE_RESUME), PDF_MIME))])
    assert r.status_code == 201, r.text
    res = r.json()[0]
    assert res["parse_status"] == "parsed"
    assert res["candidate_name"] == "Priya Sharma"
    assert res["overall_score"] > 60


def test_ocr_failure_falls_back_to_scanned(monkeypatch):
    monkeypatch.setattr(settings, "ENABLE_OCR", True)
    monkeypatch.setattr(settings, "OCR_TESSDATA", "Z:/definitely/not/tessdata")
    res = extract_text(scanned_pdf(SAMPLE_RESUME), "pdf")
    assert res.status == "scanned"
    assert "OCR failed" in res.message
