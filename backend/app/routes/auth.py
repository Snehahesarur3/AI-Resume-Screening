import logging

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import Candidate, Recruiter, User, UserRole
from app.schemas.auth import LoginRequest, RegisterRequest, TokenResponse, UpdateMeRequest, UserOut
from app.services.serializers import user_out
from app.utils.deps import get_current_user
from app.utils.security import create_access_token, hash_password, verify_password

router = APIRouter(prefix="/api/auth", tags=["auth"])
logger = logging.getLogger(__name__)


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(body: RegisterRequest, db: Session = Depends(get_db)):
    email = body.email.lower()
    if db.scalar(select(User).where(User.email == email)):
        raise HTTPException(status.HTTP_409_CONFLICT, "An account with this email already exists")
    user = User(email=email, password_hash=hash_password(body.password), full_name=body.full_name, role=body.role)
    db.add(user)
    db.flush()
    if body.role == UserRole.recruiter:
        db.add(Recruiter(user_id=user.id, company_name=body.company_name, designation=body.designation))
    else:
        # Link to a profile created earlier from a recruiter upload (same email, no account yet).
        existing = db.scalar(select(Candidate).where(Candidate.email == email, Candidate.user_id.is_(None)))
        if existing:
            existing.user_id = user.id
        else:
            db.add(Candidate(user_id=user.id, full_name=body.full_name, email=email, education=[], experience=[],
                             companies=[], projects=[], certifications=[]))
    db.commit()
    db.refresh(user)
    logger.info("Registered user id=%s role=%s", user.id, user.role.value)
    return {"access_token": create_access_token(user.id, user.role.value), "user": user_out(user)}


@router.post("/login", response_model=TokenResponse)
def login(body: LoginRequest, db: Session = Depends(get_db)):
    user = db.scalar(select(User).where(User.email == body.email.lower()))
    if user is None or not verify_password(body.password, user.password_hash):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Incorrect email or password")
    if not user.is_active:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Account is disabled")
    return {"access_token": create_access_token(user.id, user.role.value), "user": user_out(user)}


@router.get("/me", response_model=UserOut)
def me(user: User = Depends(get_current_user)):
    return user_out(user)


@router.put("/me", response_model=UserOut)
def update_me(body: UpdateMeRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    if body.new_password:
        if not body.current_password or not verify_password(body.current_password, user.password_hash):
            raise HTTPException(status.HTTP_400_BAD_REQUEST, "Current password is incorrect")
        user.password_hash = hash_password(body.new_password)
    if body.full_name:
        user.full_name = body.full_name.strip()
    if user.role == UserRole.recruiter:
        rec = user.recruiter or Recruiter(user_id=user.id)
        if user.recruiter is None:
            db.add(rec)
        for f in ("company_name", "designation", "phone"):
            v = getattr(body, f)
            if v is not None:
                setattr(rec, f, v)
    db.commit()
    db.refresh(user)
    return user_out(user)
