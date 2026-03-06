from pydantic import BaseModel, EmailStr, field_validator
from typing import Optional, List
from datetime import date, datetime
from models import UserRole, ClaimStatus, ExpenseCategory


# ─── Auth ────────────────────────────────────────────────────────────────────

class Token(BaseModel):
    access_token: str
    token_type: str
    user: "UserOut"


class LoginRequest(BaseModel):
    email: str
    password: str


# ─── User ────────────────────────────────────────────────────────────────────

class UserCreate(BaseModel):
    name: str
    email: EmailStr
    employee_id: str
    password: str
    role: UserRole = UserRole.agronomist
    grade: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None


class UserUpdate(BaseModel):
    name: Optional[str] = None
    phone: Optional[str] = None
    department: Optional[str] = None
    grade: Optional[str] = None
    role: Optional[UserRole] = None
    is_active: Optional[bool] = None


class UserOut(BaseModel):
    id: int
    name: str
    email: str
    employee_id: str
    role: UserRole
    grade: Optional[str]
    phone: Optional[str]
    department: Optional[str]
    is_active: bool
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Policy ──────────────────────────────────────────────────────────────────

class PolicyLimitCreate(BaseModel):
    grade: str
    km_rate_own_vehicle: float = 0.0      # ₹ per km for own vehicle TA
    ta_per_trip_limit: float = 0.0        # Max TA per trip (hired)
    da_daily_limit: float = 0.0           # Daily food/DA ceiling
    hotel_limit: float = 0.0             # Hotel per night
    farmer_meeting_limit: float = 0.0    # Per farmer meeting
    monthly_total_cap: float = 0.0
    effective_from: Optional[date] = None
    effective_to: Optional[date] = None
    notes: Optional[str] = None


class PolicyLimitOut(BaseModel):
    id: int
    grade: str
    km_rate_own_vehicle: float
    ta_per_trip_limit: float
    da_daily_limit: float
    hotel_limit: float
    farmer_meeting_limit: float
    monthly_total_cap: float
    effective_from: Optional[date]
    effective_to: Optional[date]
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ─── Bill Item ───────────────────────────────────────────────────────────────

class BillItemCreate(BaseModel):
    vendor_name: Optional[str] = None
    bill_number: Optional[str] = None
    bill_date: Optional[date] = None
    amount: float
    category: ExpenseCategory
    purpose: Optional[str] = None
    from_location: Optional[str] = None
    to_location: Optional[str] = None
    distance_km: Optional[float] = None
    km_rate_applied: Optional[float] = None
    gps_lat: Optional[float] = None
    gps_lng: Optional[float] = None
    gps_accuracy: Optional[float] = None
    gps_address: Optional[str] = None
    notes: Optional[str] = None


class BillItemUpdate(BaseModel):
    vendor_name: Optional[str] = None
    bill_number: Optional[str] = None
    bill_date: Optional[date] = None
    amount: Optional[float] = None
    category: Optional[ExpenseCategory] = None
    purpose: Optional[str] = None
    from_location: Optional[str] = None
    to_location: Optional[str] = None
    distance_km: Optional[float] = None
    km_rate_applied: Optional[float] = None
    manually_verified: Optional[bool] = None
    notes: Optional[str] = None


class BillItemOut(BaseModel):
    id: int
    claim_id: int
    image_path: Optional[str]
    vendor_name: Optional[str]
    bill_number: Optional[str]
    bill_date: Optional[date]
    amount: float
    category: ExpenseCategory
    purpose: Optional[str]
    from_location: Optional[str]
    to_location: Optional[str]
    distance_km: Optional[float]
    km_rate_applied: Optional[float]
    gps_lat: Optional[float]
    gps_lng: Optional[float]
    gps_accuracy: Optional[float]
    gps_address: Optional[str]
    ocr_confidence: Optional[float]
    ocr_engine: Optional[str]
    manually_verified: bool
    is_flagged: bool
    flag_reason: Optional[str]
    exceeds_policy: bool
    notes: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


# ─── OCR Result ──────────────────────────────────────────────────────────────

class OCRResult(BaseModel):
    vendor_name: Optional[str] = None
    bill_number: Optional[str] = None
    bill_date: Optional[str] = None
    amount: Optional[float] = None
    category: Optional[str] = None
    purpose: Optional[str] = None
    from_location: Optional[str] = None
    to_location: Optional[str] = None
    confidence: float = 0.0
    engine: str = "claude"
    raw_text: Optional[str] = None


# ─── Claim ───────────────────────────────────────────────────────────────────

class ClaimCreate(BaseModel):
    month: int
    year: int

    @field_validator("month")
    @classmethod
    def validate_month(cls, v):
        if not 1 <= v <= 12:
            raise ValueError("Month must be between 1 and 12")
        return v


class ClaimUpdate(BaseModel):
    manager_notes: Optional[str] = None


class PolicyCheckResult(BaseModel):
    within_policy: bool
    violations: List[str] = []
    warnings: List[str] = []
    food_used: float
    food_limit: float
    ta_own_used: float
    km_rate: float
    ta_hired_used: float
    ta_hired_limit: float
    hotel_used: float
    hotel_limit: float
    farmer_meeting_used: float
    farmer_meeting_limit: float
    monthly_used: float
    monthly_limit: float


class ClaimOut(BaseModel):
    id: int
    agronomist_id: int
    agronomist: Optional[UserOut] = None
    month: int
    year: int
    status: ClaimStatus
    total_ta_own: float
    total_ta_hired: float
    total_food: float
    total_hotel: float
    total_farmer_meeting: float
    total_other: float
    total_amount: float
    submitted_at: Optional[datetime]
    approved_at: Optional[datetime]
    paid_at: Optional[datetime]
    rejection_reason: Optional[str]
    manager_notes: Optional[str]
    bill_items: List[BillItemOut] = []
    created_at: datetime
    policy_check: Optional[PolicyCheckResult] = None

    class Config:
        from_attributes = True


class ApprovalLogOut(BaseModel):
    id: int
    claim_id: int
    approver_id: int
    approver: Optional[UserOut] = None
    action: str
    comment: Optional[str]
    created_at: datetime

    class Config:
        from_attributes = True


class ClaimAction(BaseModel):
    action: str  # approve, reject, request_info, mark_paid
    comment: Optional[str] = None
    rejection_reason: Optional[str] = None


# ─── Report ──────────────────────────────────────────────────────────────────

class MonthlyReportFilter(BaseModel):
    month: Optional[int] = None
    year: Optional[int] = None
    agronomist_id: Optional[int] = None
    status: Optional[ClaimStatus] = None


Token.model_rebuild()
