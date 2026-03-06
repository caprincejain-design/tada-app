"""
Policy enforcement service — checks claim amounts against configured limits.
"""

from sqlalchemy.orm import Session
from datetime import date
import models
import schemas


def get_policy_for_user(db: Session, user: models.User) -> models.PolicyLimit | None:
    if not user.grade:
        return None
    today = date.today()
    return (
        db.query(models.PolicyLimit)
        .filter(
            models.PolicyLimit.grade == user.grade,
            (models.PolicyLimit.effective_from == None) | (models.PolicyLimit.effective_from <= today),
            (models.PolicyLimit.effective_to == None) | (models.PolicyLimit.effective_to >= today),
        )
        .order_by(models.PolicyLimit.id.desc())
        .first()
    )


def check_claim_against_policy(
    claim: models.Claim,
    user: models.User,
    db: Session,
) -> schemas.PolicyCheckResult:
    policy = get_policy_for_user(db, user)

    if not policy:
        return schemas.PolicyCheckResult(
            within_policy=True,
            warnings=["No policy configured for this grade — claim will be manually reviewed."],
            food_used=claim.total_food,
            food_limit=0,
            ta_own_used=claim.total_ta_own,
            km_rate=0,
            ta_hired_used=claim.total_ta_hired,
            ta_hired_limit=0,
            hotel_used=claim.total_hotel,
            hotel_limit=0,
            farmer_meeting_used=claim.total_farmer_meeting,
            farmer_meeting_limit=0,
            monthly_used=claim.total_amount,
            monthly_limit=0,
        )

    violations, warnings = [], []

    # Food / DA: per-bill daily limit
    if policy.da_daily_limit > 0:
        for b in claim.bill_items:
            if b.category == "food" and b.amount > policy.da_daily_limit:
                violations.append(
                    f"Food bill #{b.id} ₹{b.amount:.0f} > daily DA limit ₹{policy.da_daily_limit:.0f}"
                )

    # Own vehicle: verify km rate matches policy
    for b in claim.bill_items:
        if b.category == "ta_own" and b.km_rate_applied and policy.km_rate_own_vehicle:
            if abs(b.km_rate_applied - policy.km_rate_own_vehicle) > 0.01:
                warnings.append(
                    f"TA (own vehicle) bill #{b.id}: rate ₹{b.km_rate_applied}/km differs from policy ₹{policy.km_rate_own_vehicle}/km"
                )

    # Hired TA: per-trip limit
    if policy.ta_per_trip_limit > 0:
        for b in claim.bill_items:
            if b.category == "ta_hired" and b.amount > policy.ta_per_trip_limit:
                violations.append(
                    f"TA (hired) bill #{b.id} ₹{b.amount:.0f} > per-trip limit ₹{policy.ta_per_trip_limit:.0f}"
                )

    # Hotel: per-night limit
    if policy.hotel_limit > 0:
        for b in claim.bill_items:
            if b.category == "hotel" and b.amount > policy.hotel_limit:
                violations.append(
                    f"Hotel bill #{b.id} ₹{b.amount:.0f} > per-night limit ₹{policy.hotel_limit:.0f}"
                )

    # Farmer meeting: per-event limit
    if policy.farmer_meeting_limit > 0:
        for b in claim.bill_items:
            if b.category == "farmer_meeting" and b.amount > policy.farmer_meeting_limit:
                violations.append(
                    f"Farmer meeting bill #{b.id} ₹{b.amount:.0f} > per-meeting limit ₹{policy.farmer_meeting_limit:.0f}"
                )

    # Monthly total cap
    if policy.monthly_total_cap > 0 and claim.total_amount > policy.monthly_total_cap:
        violations.append(
            f"Monthly total ₹{claim.total_amount:.0f} exceeds cap ₹{policy.monthly_total_cap:.0f}"
        )

    return schemas.PolicyCheckResult(
        within_policy=len(violations) == 0,
        violations=violations,
        warnings=warnings,
        food_used=claim.total_food,
        food_limit=policy.da_daily_limit,
        ta_own_used=claim.total_ta_own,
        km_rate=policy.km_rate_own_vehicle,
        ta_hired_used=claim.total_ta_hired,
        ta_hired_limit=policy.ta_per_trip_limit,
        hotel_used=claim.total_hotel,
        hotel_limit=policy.hotel_limit,
        farmer_meeting_used=claim.total_farmer_meeting,
        farmer_meeting_limit=policy.farmer_meeting_limit,
        monthly_used=claim.total_amount,
        monthly_limit=policy.monthly_total_cap,
    )


def flag_bill_items(claim: models.Claim, user: models.User, db: Session) -> None:
    policy = get_policy_for_user(db, user)
    if not policy:
        return

    limits = {
        "food":           policy.da_daily_limit,
        "ta_hired":       policy.ta_per_trip_limit,
        "hotel":          policy.hotel_limit,
        "farmer_meeting": policy.farmer_meeting_limit,
    }

    for bill in claim.bill_items:
        limit = limits.get(bill.category, 0)
        if limit > 0 and bill.amount > limit:
            bill.is_flagged = True
            bill.flag_reason = f"Exceeds {bill.category.replace('_',' ')} limit of ₹{limit:.0f}"
            bill.exceeds_policy = True
        else:
            bill.is_flagged = False
            bill.flag_reason = None
            bill.exceeds_policy = False

    db.commit()


def recalculate_claim_totals(claim: models.Claim, db: Session) -> None:
    cats = ["ta_own", "ta_hired", "food", "hotel", "farmer_meeting", "other"]
    totals = {c: 0.0 for c in cats}

    for bill in claim.bill_items:
        cat = bill.category if bill.category in totals else "other"
        totals[cat] += bill.amount

    claim.total_ta_own         = totals["ta_own"]
    claim.total_ta_hired       = totals["ta_hired"]
    claim.total_food           = totals["food"]
    claim.total_hotel          = totals["hotel"]
    claim.total_farmer_meeting = totals["farmer_meeting"]
    claim.total_other          = totals["other"]
    claim.total_amount         = sum(totals.values())

    db.commit()
