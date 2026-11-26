"""FastAPI dependencies for authentication and role-based access control."""
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Candidate, Recruiter, User, UserRole
from app.utils.security import decode_access_token

bearer = HTTPBearer(auto_error=False)

_UNAUTHORIZED = HTTPException(
    status_code=status.HTTP_401_UNAUTHORIZED,
    detail="Invalid or expired authentication token",
    headers={"WWW-Authenticate": "Bearer"},
)


def get_current_user(
    creds: HTTPAuthorizationCredentials | None = Depends(bearer), db: Session = Depends(get_db)
) -> User:
    if creds is None or creds.scheme.lower() != "bearer":
        raise _UNAUTHORIZED
    try:
        payload = decode_access_token(creds.credentials)
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise _UNAUTHORIZED
    user = db.get(User, user_id)
    if user is None or not user.is_active:
        raise _UNAUTHORIZED
    return user


def require_recruiter(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.recruiter:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Recruiter access required")
    return user


def require_candidate(user: User = Depends(get_current_user)) -> User:
    if user.role != UserRole.candidate:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Candidate access required")
    return user


def get_recruiter_profile(user: User = Depends(require_recruiter), db: Session = Depends(get_db)) -> Recruiter:
    if user.recruiter is None:
        rec = Recruiter(user_id=user.id)
        db.add(rec)
        db.commit()
        db.refresh(user)
    return user.recruiter


def get_candidate_profile(user: User = Depends(require_candidate), db: Session = Depends(get_db)) -> Candidate:
    if user.candidate is None:
        cand = Candidate(user_id=user.id, full_name=user.full_name, email=user.email)
        db.add(cand)
        db.commit()
        db.refresh(user)
    return user.candidate
