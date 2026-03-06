from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from typing import List
from database import get_db
from auth import get_current_user, require_admin
import models
import schemas

router = APIRouter(prefix="/api/policies", tags=["Policies"])


@router.post("/", response_model=schemas.PolicyLimitOut, status_code=status.HTTP_201_CREATED)
def create_policy(
    payload: schemas.PolicyLimitCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(require_admin),
):
    policy = models.PolicyLimit(
        **payload.model_dump(),
        created_by=current_user.id,
    )
    db.add(policy)
    db.commit()
    db.refresh(policy)
    return policy


@router.get("/", response_model=List[schemas.PolicyLimitOut])
def list_policies(
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    return db.query(models.PolicyLimit).order_by(models.PolicyLimit.grade, models.PolicyLimit.id.desc()).all()


@router.get("/grade/{grade}", response_model=schemas.PolicyLimitOut)
def get_policy_by_grade(
    grade: str,
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    from datetime import date
    today = date.today()
    policy = (
        db.query(models.PolicyLimit)
        .filter(
            models.PolicyLimit.grade == grade,
            (models.PolicyLimit.effective_from == None) | (models.PolicyLimit.effective_from <= today),
            (models.PolicyLimit.effective_to == None) | (models.PolicyLimit.effective_to >= today),
        )
        .order_by(models.PolicyLimit.id.desc())
        .first()
    )
    if not policy:
        raise HTTPException(status_code=404, detail=f"No policy found for grade '{grade}'")
    return policy


@router.get("/{policy_id}", response_model=schemas.PolicyLimitOut)
def get_policy(
    policy_id: int,
    db: Session = Depends(get_db),
    _: models.User = Depends(get_current_user),
):
    policy = db.query(models.PolicyLimit).filter(models.PolicyLimit.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    return policy


@router.put("/{policy_id}", response_model=schemas.PolicyLimitOut)
def update_policy(
    policy_id: int,
    payload: schemas.PolicyLimitCreate,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    policy = db.query(models.PolicyLimit).filter(models.PolicyLimit.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(policy, field, value)

    db.commit()
    db.refresh(policy)
    return policy


@router.delete("/{policy_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_policy(
    policy_id: int,
    db: Session = Depends(get_db),
    _: models.User = Depends(require_admin),
):
    policy = db.query(models.PolicyLimit).filter(models.PolicyLimit.id == policy_id).first()
    if not policy:
        raise HTTPException(status_code=404, detail="Policy not found")
    db.delete(policy)
    db.commit()
