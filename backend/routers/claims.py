from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session, joinedload
from typing import List, Optional
from datetime import datetime
from database import get_db
from auth import get_current_user, require_manager_or_above, require_finance_or_above
from services.policy_service import check_claim_against_policy, flag_bill_items
import models
import schemas

router = APIRouter(prefix="/api/claims", tags=["Claims"])


def _assert_claim_owner_or_above(claim: models.Claim, current_user: models.User):
    if current_user.role == models.UserRole.agronomist and claim.agronomist_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")


# ─── Agronomist: create / manage own claims ───────────────────────────────────

@router.post("/", response_model=schemas.ClaimOut, status_code=status.HTTP_201_CREATED)
def create_claim(
    payload: schemas.ClaimCreate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    # One claim per month per agronomist
    existing = db.query(models.Claim).filter(
        models.Claim.agronomist_id == current_user.id,
        models.Claim.month == payload.month,
        models.Claim.year == payload.year,
    ).first()
    if existing:
        raise HTTPException(
            status_code=400,
            detail=f"Claim for {payload.month}/{payload.year} already exists (ID: {existing.id})",
        )

    claim = models.Claim(
        agronomist_id=current_user.id,
        month=payload.month,
        year=payload.year,
        status=models.ClaimStatus.draft,
    )
    db.add(claim)
    db.commit()
    db.refresh(claim)
    return _enrich_claim(claim, current_user, db)


@router.get("/", response_model=List[schemas.ClaimOut])
def list_claims(
    month: Optional[int] = None,
    year: Optional[int] = None,
    status: Optional[str] = None,
    agronomist_id: Optional[int] = None,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    query = db.query(models.Claim).options(
        joinedload(models.Claim.agronomist),
        joinedload(models.Claim.bill_items),
    )

    # Agronomists only see their own
    if current_user.role == models.UserRole.agronomist:
        query = query.filter(models.Claim.agronomist_id == current_user.id)
    elif agronomist_id:
        query = query.filter(models.Claim.agronomist_id == agronomist_id)

    if month:
        query = query.filter(models.Claim.month == month)
    if year:
        query = query.filter(models.Claim.year == year)
    if status:
        query = query.filter(models.Claim.status == status)

    claims = query.order_by(models.Claim.year.desc(), models.Claim.month.desc()).all()

    owner = current_user if current_user.role == models.UserRole.agronomist else None
    return [_enrich_claim(c, owner or c.agronomist, db) for c in claims]


@router.get("/{claim_id}", response_model=schemas.ClaimOut)
def get_claim(
    claim_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    claim = _get_claim_or_404(claim_id, db)
    _assert_claim_owner_or_above(claim, current_user)
    return _enrich_claim(claim, claim.agronomist, db)


@router.post("/{claim_id}/submit", response_model=schemas.ClaimOut)
def submit_claim(
    claim_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    claim = _get_claim_or_404(claim_id, db)
    _assert_claim_owner_or_above(claim, current_user)

    if claim.status != models.ClaimStatus.draft:
        raise HTTPException(status_code=400, detail=f"Cannot submit claim in '{claim.status}' status")
    if not claim.bill_items:
        raise HTTPException(status_code=400, detail="Cannot submit a claim with no bills")

    # Flag items exceeding policy before submission
    flag_bill_items(claim, claim.agronomist, db)

    claim.status = models.ClaimStatus.submitted
    claim.submitted_at = datetime.utcnow()

    log = models.ApprovalLog(
        claim_id=claim.id,
        approver_id=current_user.id,
        action="submitted",
        comment="Claim submitted for approval",
    )
    db.add(log)
    db.commit()
    db.refresh(claim)
    return _enrich_claim(claim, claim.agronomist, db)


@router.post("/{claim_id}/recall", response_model=schemas.ClaimOut)
def recall_claim(
    claim_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Pull back a submitted claim for editing."""
    claim = _get_claim_or_404(claim_id, db)
    _assert_claim_owner_or_above(claim, current_user)

    if claim.status not in (models.ClaimStatus.submitted, models.ClaimStatus.under_review):
        raise HTTPException(status_code=400, detail="Only submitted/under_review claims can be recalled")

    claim.status = models.ClaimStatus.draft
    claim.submitted_at = None
    db.commit()
    db.refresh(claim)
    return _enrich_claim(claim, claim.agronomist, db)


# ─── Manager: approval workflow ───────────────────────────────────────────────

@router.post("/{claim_id}/action", response_model=schemas.ClaimOut)
def claim_action(
    claim_id: int,
    payload: schemas.ClaimAction,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    claim = _get_claim_or_404(claim_id, db)

    allowed_roles = {
        "approve": [models.UserRole.manager, models.UserRole.admin],
        "reject": [models.UserRole.manager, models.UserRole.admin],
        "request_info": [models.UserRole.manager, models.UserRole.admin],
        "mark_paid": [models.UserRole.finance, models.UserRole.admin],
    }

    if payload.action not in allowed_roles:
        raise HTTPException(status_code=400, detail=f"Unknown action: {payload.action}")

    if current_user.role not in allowed_roles[payload.action]:
        raise HTTPException(status_code=403, detail="You don't have permission for this action")

    valid_transitions = {
        "approve": [models.ClaimStatus.submitted, models.ClaimStatus.under_review],
        "reject": [models.ClaimStatus.submitted, models.ClaimStatus.under_review],
        "request_info": [models.ClaimStatus.submitted, models.ClaimStatus.under_review],
        "mark_paid": [models.ClaimStatus.approved],
    }

    if claim.status not in valid_transitions[payload.action]:
        raise HTTPException(
            status_code=400,
            detail=f"Cannot '{payload.action}' a claim in '{claim.status}' status",
        )

    if payload.action == "approve":
        claim.status = models.ClaimStatus.approved
        claim.approved_by_id = current_user.id
        claim.approved_at = datetime.utcnow()
    elif payload.action == "reject":
        claim.status = models.ClaimStatus.rejected
        claim.rejection_reason = payload.rejection_reason or payload.comment
    elif payload.action == "request_info":
        claim.status = models.ClaimStatus.under_review
    elif payload.action == "mark_paid":
        claim.status = models.ClaimStatus.paid
        claim.paid_at = datetime.utcnow()

    log = models.ApprovalLog(
        claim_id=claim.id,
        approver_id=current_user.id,
        action=payload.action,
        comment=payload.comment,
    )
    db.add(log)
    db.commit()
    db.refresh(claim)
    return _enrich_claim(claim, claim.agronomist, db)


@router.get("/{claim_id}/logs", response_model=List[schemas.ApprovalLogOut])
def get_approval_logs(
    claim_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    claim = _get_claim_or_404(claim_id, db)
    _assert_claim_owner_or_above(claim, current_user)
    return claim.approval_logs


# ─── Helpers ──────────────────────────────────────────────────────────────────

def _get_claim_or_404(claim_id: int, db: Session) -> models.Claim:
    claim = (
        db.query(models.Claim)
        .options(
            joinedload(models.Claim.agronomist),
            joinedload(models.Claim.bill_items),
            joinedload(models.Claim.approval_logs).joinedload(models.ApprovalLog.approver),
        )
        .filter(models.Claim.id == claim_id)
        .first()
    )
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    return claim


def _enrich_claim(
    claim: models.Claim,
    user: Optional[models.User],
    db: Session,
) -> schemas.ClaimOut:
    policy_check = None
    if user and claim.bill_items:
        policy_check = check_claim_against_policy(claim, user, db)

    out = schemas.ClaimOut.model_validate(claim)
    out.policy_check = policy_check
    if claim.agronomist:
        out.agronomist = schemas.UserOut.model_validate(claim.agronomist)
    return out
