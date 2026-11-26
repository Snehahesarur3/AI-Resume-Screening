"""Generate database/schema.sql (SQLite DDL) from the SQLAlchemy models.

Usage:  python -m scripts.export_schema
The preferred way to create the database is `alembic upgrade head`; this file is
reference documentation and can also be applied with:  sqlite3 recruitment.db < schema.sql
"""
from pathlib import Path

from sqlalchemy.dialects import sqlite
from sqlalchemy.schema import CreateIndex, CreateTable

import app.models  # noqa: F401
from app.database import Base

OUT = Path(__file__).resolve().parents[2] / "database" / "schema.sql"


def main() -> None:
    dialect = sqlite.dialect()
    parts = [
        "-- AI Resume Screening & Recruitment Agent — SQLite schema",
        "-- Generated from SQLAlchemy models by backend/scripts/export_schema.py. Prefer `alembic upgrade head`.",
        "-- Foreign keys are only enforced when enabled per connection (the app does this automatically).",
        "PRAGMA foreign_keys = ON;",
        "",
    ]
    for table in Base.metadata.sorted_tables:
        parts.append(str(CreateTable(table).compile(dialect=dialect)).strip() + ";\n")
        for index in sorted(table.indexes, key=lambda i: i.name or ""):
            parts.append(str(CreateIndex(index).compile(dialect=dialect)).strip() + ";")
        parts.append("")
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text("\n".join(parts), encoding="utf-8")
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
