from sqlalchemy import Column, Integer, String, Float, Date, DateTime, Boolean, Text, ForeignKey, Enum
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base
import enum


class UserRole(str, enum.Enum):
    agronomist = "agronomist"
    manager = "manager"
    admin = "admin"
    finance = "finance"


class ClaimStatus(str, enum.Enum):
    draft = "draft"
    submitted = "submitted"
    under_review = "under_review"
    approved = "approved"
    rejected = "rejected"
    paid = "paid"


class ExpenseCategory(str, enum.Enum):
    ta_own   = "ta_own"        # Own vehicle — km-based reimbursement
    ta_hired = "ta_hired"      # Hired/public vehicle — bill-based
    food     = "food"          # Food / Daily Allowance (DA)
    hotel    = "hotel"         # Hotel / lodging bill
    farmer_meeting = "farmer_meeting"  # Farmer meeting expenses
    other    = "other"


class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), unique=True, index=True, nullable=False)
    employee_id = Column(String(50), unique=True, index=True, nullable=False)
    password_hash = Column(String(255), nullable=False)
    role = Column(String(20), default=UserRole.agronomist, nullable=False)
    grade = Column(String(20), nullable=True)  # e.g., Grade-A, Grade-B
    phone = Column(String(20), nullable=True)
    department = Column(String(100), nullable=True)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    claims = relationship("Claim", back_populates="agronomist", foreign_keys="Claim.agronomist_id")
    approvals = relationship("ApprovalLog", back_populates="approver")


class PolicyLimit(Base):
    __tablename__ = "policy_limits"

    id = Column(Integer, primary_key=True, index=True)
    grade = Column(String(20), nullable=False)               # e.g., Grade-A
    # TA
    km_rate_own_vehicle = Column(Float, default=0.0)         # ₹ per km for own vehicle
    ta_per_trip_limit = Column(Float, default=0.0)           # Max TA per trip (hired vehicle)
    # DA / Food
    da_daily_limit = Column(Float, default=0.0)              # Daily food/DA limit
    # Accommodation
    hotel_limit = Column(Float, default=0.0)                 # Hotel per night limit
    # Farmer meeting
    farmer_meeting_limit = Column(Float, default=0.0)        # Per meeting limit
    # Monthly cap
    monthly_total_cap = Column(Float, default=0.0)           # Overall monthly ceiling
    effective_from = Column(Date, nullable=True)
    effective_to = Column(Date, nullable=True)
    notes = Column(Text, nullable=True)
    created_by = Column(Integer, ForeignKey("users.id"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())


class Claim(Base):
    __tablename__ = "claims"

    id = Column(Integer, primary_key=True, index=True)
    agronomist_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    month = Column(Integer, nullable=False)      # 1-12
    year = Column(Integer, nullable=False)
    status = Column(String(20), default=ClaimStatus.draft)

    # Computed totals (updated when bills are added/removed)
    total_ta_own    = Column(Float, default=0.0)   # Own vehicle km-based
    total_ta_hired  = Column(Float, default=0.0)   # Hired vehicle bill-based
    total_food      = Column(Float, default=0.0)   # Food / DA
    total_hotel     = Column(Float, default=0.0)   # Hotel / lodging
    total_farmer_meeting = Column(Float, default=0.0)
    total_other     = Column(Float, default=0.0)
    total_amount    = Column(Float, default=0.0)

    # Approval info
    submitted_at = Column(DateTime(timezone=True), nullable=True)
    approved_by_id = Column(Integer, ForeignKey("users.id"), nullable=True)
    approved_at = Column(DateTime(timezone=True), nullable=True)
    paid_at = Column(DateTime(timezone=True), nullable=True)
    rejection_reason = Column(Text, nullable=True)
    manager_notes = Column(Text, nullable=True)

    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    agronomist = relationship("User", back_populates="claims", foreign_keys=[agronomist_id])
    approved_by = relationship("User", foreign_keys=[approved_by_id])
    bill_items = relationship("BillItem", back_populates="claim", cascade="all, delete-orphan")
    approval_logs = relationship("ApprovalLog", back_populates="claim", cascade="all, delete-orphan")


class BillItem(Base):
    __tablename__ = "bill_items"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=False)

    # Bill image
    image_path = Column(String(500), nullable=True)   # Local file path

    # Extracted via OCR
    vendor_name = Column(String(200), nullable=True)
    bill_number = Column(String(100), nullable=True)
    bill_date = Column(Date, nullable=True)
    amount = Column(Float, nullable=False, default=0.0)
    category = Column(String(20), nullable=False, default=ExpenseCategory.other)
    purpose = Column(Text, nullable=True)
    from_location = Column(String(200), nullable=True)
    to_location = Column(String(200), nullable=True)

    # Own-vehicle TA: km-based reimbursement
    distance_km = Column(Float, nullable=True)
    km_rate_applied = Column(Float, nullable=True)   # ₹/km rate used at time of entry

    # GPS coordinates captured at time of bill scan
    gps_lat = Column(Float, nullable=True)
    gps_lng = Column(Float, nullable=True)
    gps_accuracy = Column(Float, nullable=True)      # metres
    gps_address = Column(Text, nullable=True)        # reverse-geocoded address

    # OCR metadata
    ocr_raw_data = Column(Text, nullable=True)        # JSON string of raw OCR output
    ocr_confidence = Column(Float, nullable=True)
    ocr_engine = Column(String(50), nullable=True)    # "claude" or "google_vision"
    manually_verified = Column(Boolean, default=False)

    # Approval flags
    is_flagged = Column(Boolean, default=False)
    flag_reason = Column(Text, nullable=True)
    exceeds_policy = Column(Boolean, default=False)

    notes = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    # Relationships
    claim = relationship("Claim", back_populates="bill_items")


class ApprovalLog(Base):
    __tablename__ = "approval_logs"

    id = Column(Integer, primary_key=True, index=True)
    claim_id = Column(Integer, ForeignKey("claims.id"), nullable=False)
    approver_id = Column(Integer, ForeignKey("users.id"), nullable=False)
    action = Column(String(30), nullable=False)  # submitted, approved, rejected, info_requested, paid
    comment = Column(Text, nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    # Relationships
    claim = relationship("Claim", back_populates="approval_logs")
    approver = relationship("User", back_populates="approvals")
