"""Extract plain text from PDF and DOCX resumes."""
from __future__ import annotations

import io
import logging
from dataclasses import dataclass

from app.config import settings

logger = logging.getLogger(__name__)

MIN_TEXT_CHARS = 40


class ExtractionError(Exception):
    """Raised when a file cannot be opened or read."""


@dataclass
class ExtractionResult:
    text: str
    status: str  # parsed | empty | scanned
    pages: int = 0
    used_ocr: bool = False
    message: str | None = None


MAX_OCR_PAGES = 10  # OCR is slow (~1–3 s/page); resumes rarely exceed this


def _ocr_pdf(doc) -> str:
    """OCR every page with Tesseract via PyMuPDF. Raises if Tesseract is unavailable."""
    import pymupdf

    tessdata = pymupdf.get_tessdata(settings.OCR_TESSDATA or None)
    parts = []
    for page in list(doc)[:MAX_OCR_PAGES]:
        tp = page.get_textpage_ocr(full=True, dpi=300, language=settings.OCR_LANGUAGE, tessdata=tessdata)
        parts.append(page.get_text("text", textpage=tp, sort=True))
    return "\n".join(parts).strip()


def _extract_pdf(data: bytes) -> ExtractionResult:
    import pymupdf

    try:
        doc = pymupdf.open(stream=data, filetype="pdf")
    except Exception as exc:  # corrupted / not a PDF
        raise ExtractionError(f"Could not open PDF: {exc}") from exc

    if doc.needs_pass:
        raise ExtractionError("PDF is password protected")

    with doc:
        pages = doc.page_count
        text = "\n".join(page.get_text("text", sort=True) for page in doc).strip()
        has_images = any(page.get_images(full=False) for page in doc)

        if len(text) >= MIN_TEXT_CHARS:
            return ExtractionResult(text=text, status="parsed", pages=pages)

        if has_images:
            if settings.ENABLE_OCR:
                try:
                    ocr_text = _ocr_pdf(doc)
                    if len(ocr_text) >= MIN_TEXT_CHARS:
                        return ExtractionResult(text=ocr_text, status="parsed", pages=pages, used_ocr=True,
                                                message="Text was read with OCR from a scanned PDF; please review it.")
                except Exception as exc:  # Tesseract missing or failed
                    logger.warning("OCR failed: %s", exc)
                    return ExtractionResult(text=text, status="scanned", pages=pages,
                                            message="Scanned PDF detected and OCR failed. Upload a text-based PDF or DOCX.")
            return ExtractionResult(text=text, status="scanned", pages=pages,
                                    message="Scanned/image-only PDF detected. Enable OCR or upload a text-based file.")

        return ExtractionResult(text=text, status="empty", pages=pages, message="The resume contains no readable text.")


def _extract_docx(data: bytes) -> ExtractionResult:
    import docx

    try:
        document = docx.Document(io.BytesIO(data))
    except Exception as exc:
        raise ExtractionError(f"Could not open DOCX: {exc}") from exc

    parts: list[str] = [p.text for p in document.paragraphs]
    for table in document.tables:
        for row in table.rows:
            cells = []
            for cell in row.cells:
                t = cell.text.strip()
                if t and t not in cells:
                    cells.append(t)
            if cells:
                parts.append(" | ".join(cells))
    for section in document.sections:
        for p in section.header.paragraphs:
            if p.text.strip():
                parts.insert(0, p.text)
    text = "\n".join(parts).strip()
    if len(text) < MIN_TEXT_CHARS:
        return ExtractionResult(text=text, status="empty", message="The resume contains no readable text.")
    return ExtractionResult(text=text, status="parsed")


def extract_text(data: bytes, file_type: str) -> ExtractionResult:
    if file_type == "pdf":
        return _extract_pdf(data)
    if file_type == "docx":
        return _extract_docx(data)
    raise ExtractionError(f"Unsupported file type: {file_type}")
