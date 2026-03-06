from fastapi import APIRouter, Depends, HTTPException, UploadFile, File, Form, status
from sqlalchemy.orm import Session
from fastapi.responses import FileResponse
from typing import Optional
from database import get_db
from auth import get_current_user
from services import storage_service, ocr_service
from services.policy_service import recalculate_claim_totals, flag_bill_items
from datetime import datetime
import json
import os
import models
import schemas

router = APIRouter(prefix="/api/claims/{claim_id}/bills", tags=["Bills"])


def _get_claim_and_assert_owner(claim_id: int, current_user: models.User, db: Session) -> models.Claim:
    claim = db.query(models.Claim).filter(models.Claim.id == claim_id).first()
    if not claim:
        raise HTTPException(status_code=404, detail="Claim not found")
    if current_user.role == models.UserRole.agronomist and claim.agronomist_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied")
    return claim


def _assert_claim_editable(claim: models.Claim):
    if claim.status not in (models.ClaimStatus.draft, models.ClaimStatus.under_review):
        raise HTTPException(
            status_code=400,
            detail=f"Cannot modify bills in a claim with status '{claim.status}'",
        )


@router.post("/scan", response_model=schemas.OCRResult)
async def scan_bill(
    claim_id: int,
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Upload a bill image and extract data via OCR (Claude + Google Vision)."""
    claim = _get_claim_and_assert_owner(claim_id, current_user, db)
    _assert_claim_editable(claim)

    contents = await file.read()
    media_type = ocr_service.get_media_type(file.filename)

    result = await ocr_service.extract_bill_data(contents, media_type)
    return result


@router.post("/", response_model=schemas.BillItemOut, status_code=status.HTTP_201_CREATED)
async def add_bill(
    claim_id: int,
    file: Optional[UploadFile] = File(None),
    vendor_name: Optional[str] = Form(None),
    bill_number: Optional[str] = Form(None),
    bill_date: Optional[str] = Form(None),
    amount: float = Form(...),
    category: str = Form(...),
    purpose: Optional[str] = Form(None),
    from_location: Optional[str] = Form(None),
    to_location: Optional[str] = Form(None),
    distance_km: Optional[float] = Form(None),
    km_rate_applied: Optional[float] = Form(None),
    gps_lat: Optional[float] = Form(None),
    gps_lng: Optional[float] = Form(None),
    gps_accuracy: Optional[float] = Form(None),
    gps_address: Optional[str] = Form(None),
    notes: Optional[str] = Form(None),
    run_ocr: bool = Form(False),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Add a bill item to a claim, optionally with image upload and OCR."""
    claim = _get_claim_and_assert_owner(claim_id, current_user, db)
    _assert_claim_editable(claim)

    image_path = None
    ocr_data = None
    ocr_engine = None
    ocr_confidence = None

    if file and file.filename:
        image_path = await storage_service.save_bill_image(file, claim_id)

        if run_ocr:
            await file.seek(0)
            contents = await file.read()
            media_type = ocr_service.get_media_type(file.filename)
            ocr_result = await ocr_service.extract_bill_data(contents, media_type)
            ocr_data = json.dumps({
                "vendor_name": ocr_result.vendor_name,
                "bill_number": ocr_result.bill_number,
                "bill_date": ocr_result.bill_date,
                "amount": ocr_result.amount,
                "category": ocr_result.category,
                "purpose": ocr_result.purpose,
                "raw_text": ocr_result.raw_text,
            })
            ocr_engine = ocr_result.engine
            ocr_confidence = ocr_result.confidence

            # Auto-fill from OCR if not provided
            if not vendor_name and ocr_result.vendor_name:
                vendor_name = ocr_result.vendor_name
            if not bill_number and ocr_result.bill_number:
                bill_number = ocr_result.bill_number
            if not bill_date and ocr_result.bill_date:
                bill_date = ocr_result.bill_date
            if not purpose and ocr_result.purpose:
                purpose = ocr_result.purpose
            if not from_location and ocr_result.from_location:
                from_location = ocr_result.from_location
            if not to_location and ocr_result.to_location:
                to_location = ocr_result.to_location

    # Parse date
    parsed_date = None
    if bill_date:
        try:
            from datetime import date
            parsed_date = date.fromisoformat(bill_date)
        except ValueError:
            pass

    bill = models.BillItem(
        claim_id=claim_id,
        image_path=image_path,
        vendor_name=vendor_name,
        bill_number=bill_number,
        bill_date=parsed_date,
        amount=amount,
        category=category,
        purpose=purpose,
        from_location=from_location,
        to_location=to_location,
        distance_km=distance_km,
        km_rate_applied=km_rate_applied,
        gps_lat=gps_lat,
        gps_lng=gps_lng,
        gps_accuracy=gps_accuracy,
        gps_address=gps_address,
        notes=notes,
        ocr_raw_data=ocr_data,
        ocr_engine=ocr_engine,
        ocr_confidence=ocr_confidence,
    )
    db.add(bill)
    db.flush()

    recalculate_claim_totals(claim, db)
    db.refresh(bill)
    return bill


@router.put("/{bill_id}", response_model=schemas.BillItemOut)
def update_bill(
    claim_id: int,
    bill_id: int,
    payload: schemas.BillItemUpdate,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    claim = _get_claim_and_assert_owner(claim_id, current_user, db)
    _assert_claim_editable(claim)

    bill = db.query(models.BillItem).filter(
        models.BillItem.id == bill_id,
        models.BillItem.claim_id == claim_id,
    ).first()
    if not bill:
        raise HTTPException(status_code=404, detail="Bill item not found")

    for field, value in payload.model_dump(exclude_unset=True).items():
        setattr(bill, field, value)

    recalculate_claim_totals(claim, db)
    db.refresh(bill)
    return bill


@router.delete("/{bill_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_bill(
    claim_id: int,
    bill_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    claim = _get_claim_and_assert_owner(claim_id, current_user, db)
    _assert_claim_editable(claim)

    bill = db.query(models.BillItem).filter(
        models.BillItem.id == bill_id,
        models.BillItem.claim_id == claim_id,
    ).first()
    if not bill:
        raise HTTPException(status_code=404, detail="Bill item not found")

    if bill.image_path:
        storage_service.delete_bill_image(bill.image_path)

    db.delete(bill)
    db.flush()
    recalculate_claim_totals(claim, db)


@router.get("/{bill_id}/image")
def get_bill_image(
    claim_id: int,
    bill_id: int,
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Serve the bill image file."""
    claim = _get_claim_and_assert_owner(claim_id, current_user, db)
    bill = db.query(models.BillItem).filter(
        models.BillItem.id == bill_id,
        models.BillItem.claim_id == claim_id,
    ).first()
    if not bill or not bill.image_path:
        raise HTTPException(status_code=404, detail="Image not found")
    if not os.path.exists(bill.image_path):
        raise HTTPException(status_code=404, detail="Image file not found on server")

    return FileResponse(bill.image_path)
