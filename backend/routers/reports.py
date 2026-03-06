from fastapi import APIRouter, Depends, Query
from fastapi.responses import StreamingResponse
from sqlalchemy.orm import Session, joinedload
from typing import Optional, List
from database import get_db
from auth import get_current_user
import models
import schemas
from io import BytesIO
import json

router = APIRouter(prefix="/api/reports", tags=["Reports"])


@router.get("/summary")
def get_summary(
    month: Optional[int] = Query(None),
    year: Optional[int] = Query(None),
    agronomist_id: Optional[int] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Return summary statistics for claims."""
    query = db.query(models.Claim).options(
        joinedload(models.Claim.agronomist),
        joinedload(models.Claim.bill_items),
    )

    if current_user.role == models.UserRole.agronomist:
        query = query.filter(models.Claim.agronomist_id == current_user.id)
    elif agronomist_id:
        query = query.filter(models.Claim.agronomist_id == agronomist_id)

    if month:
        query = query.filter(models.Claim.month == month)
    if year:
        query = query.filter(models.Claim.year == year)

    claims = query.all()

    status_counts = {}
    for c in claims:
        status_counts[c.status] = status_counts.get(c.status, 0) + 1

    total_amount = sum(c.total_amount for c in claims)
    approved_amount = sum(
        c.total_amount for c in claims if c.status in (models.ClaimStatus.approved, models.ClaimStatus.paid)
    )

    return {
        "total_claims": len(claims),
        "status_breakdown": status_counts,
        "total_amount": round(total_amount, 2),
        "approved_amount": round(approved_amount, 2),
        "pending_amount": round(total_amount - approved_amount, 2),
        "category_totals": _aggregate_categories(claims),
    }


@router.get("/claims")
def get_claims_report(
    month: Optional[int] = Query(None),
    year: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Detailed claim list for reporting."""
    query = db.query(models.Claim).options(
        joinedload(models.Claim.agronomist),
        joinedload(models.Claim.bill_items),
    )

    if current_user.role == models.UserRole.agronomist:
        query = query.filter(models.Claim.agronomist_id == current_user.id)
    if month:
        query = query.filter(models.Claim.month == month)
    if year:
        query = query.filter(models.Claim.year == year)
    if status:
        query = query.filter(models.Claim.status == status)

    claims = query.order_by(models.Claim.year.desc(), models.Claim.month.desc()).all()

    result = []
    for c in claims:
        result.append({
            "id": c.id,
            "agronomist_name": c.agronomist.name if c.agronomist else "Unknown",
            "employee_id": c.agronomist.employee_id if c.agronomist else "",
            "month": c.month,
            "year": c.year,
            "status": c.status,
            "total_ta_own": c.total_ta_own,
            "total_ta_hired": c.total_ta_hired,
            "total_food": c.total_food,
            "total_hotel": c.total_hotel,
            "total_farmer_meeting": c.total_farmer_meeting,
            "total_other": c.total_other,
            "total_amount": c.total_amount,
            "bill_count": len(c.bill_items),
            "submitted_at": c.submitted_at.isoformat() if c.submitted_at else None,
            "approved_at": c.approved_at.isoformat() if c.approved_at else None,
            "paid_at": c.paid_at.isoformat() if c.paid_at else None,
        })

    return {"claims": result, "count": len(result)}


@router.get("/export/excel")
def export_excel(
    month: Optional[int] = Query(None),
    year: Optional[int] = Query(None),
    status: Optional[str] = Query(None),
    db: Session = Depends(get_db),
    current_user: models.User = Depends(get_current_user),
):
    """Export claims report as Excel (.xlsx)."""
    try:
        import openpyxl
        from openpyxl.styles import Font, PatternFill, Alignment
    except ImportError:
        from fastapi import HTTPException
        raise HTTPException(status_code=500, detail="openpyxl not installed")

    # Build report data
    report = get_claims_report(month, year, status, db, current_user)
    claims_data = report["claims"]

    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "TA/DA Claims"

    # Header styling
    header_fill = PatternFill("solid", fgColor="366092")
    header_font = Font(bold=True, color="FFFFFF")

    headers = [
        "Claim ID", "Agronomist", "Employee ID", "Month", "Year", "Status",
        "TA Own Vehicle (₹)", "TA Hired (₹)", "Food/DA (₹)", "Hotel (₹)",
        "Farmer Meeting (₹)", "Other (₹)", "Grand Total (₹)", "Bills #",
        "Submitted", "Approved", "Paid",
    ]

    for col, h in enumerate(headers, start=1):
        cell = ws.cell(row=1, column=col, value=h)
        cell.font = header_font
        cell.fill = header_fill
        cell.alignment = Alignment(horizontal="center")

    # Data rows
    for row_idx, c in enumerate(claims_data, start=2):
        ws.cell(row=row_idx, column=1, value=c["id"])
        ws.cell(row=row_idx, column=2, value=c["agronomist_name"])
        ws.cell(row=row_idx, column=3, value=c["employee_id"])
        ws.cell(row=row_idx, column=4, value=c["month"])
        ws.cell(row=row_idx, column=5, value=c["year"])
        ws.cell(row=row_idx, column=6, value=c["status"])
        ws.cell(row=row_idx, column=7, value=c["total_ta_own"])
        ws.cell(row=row_idx, column=8, value=c["total_ta_hired"])
        ws.cell(row=row_idx, column=9, value=c["total_food"])
        ws.cell(row=row_idx, column=10, value=c["total_hotel"])
        ws.cell(row=row_idx, column=11, value=c["total_farmer_meeting"])
        ws.cell(row=row_idx, column=12, value=c["total_other"])
        ws.cell(row=row_idx, column=13, value=c["total_amount"])
        ws.cell(row=row_idx, column=14, value=c["bill_count"])
        ws.cell(row=row_idx, column=15, value=c["submitted_at"])
        ws.cell(row=row_idx, column=16, value=c["approved_at"])
        ws.cell(row=row_idx, column=17, value=c["paid_at"])

    # Auto-size columns
    for col in ws.columns:
        max_len = max(len(str(cell.value or "")) for cell in col)
        ws.column_dimensions[col[0].column_letter].width = min(max_len + 2, 30)

    buffer = BytesIO()
    wb.save(buffer)
    buffer.seek(0)

    filename = f"tada_report_{year or 'all'}_{month or 'all'}.xlsx"
    return StreamingResponse(
        buffer,
        media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


def _aggregate_categories(claims: List[models.Claim]) -> dict:
    totals = {"ta_own": 0.0, "ta_hired": 0.0, "food": 0.0, "hotel": 0.0, "farmer_meeting": 0.0, "other": 0.0}
    for c in claims:
        totals["ta_own"] += c.total_ta_own
        totals["ta_hired"] += c.total_ta_hired
        totals["food"] += c.total_food
        totals["hotel"] += c.total_hotel
        totals["farmer_meeting"] += c.total_farmer_meeting
        totals["other"] += c.total_other
    return {k: round(v, 2) for k, v in totals.items()}
