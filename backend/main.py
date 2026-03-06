"""
TA/DA Tracker — Agromonist
FastAPI backend with Claude AI-powered bill scanning.
"""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from contextlib import asynccontextmanager
import os

from database import Base, engine
from config import settings

# Import all routers
from routers import auth, users, claims, bills, policies, reports

# Seed initial admin user on first run
def seed_admin(db):
    from models import User, UserRole
    from auth import hash_password

    admin = db.query(User).filter(User.email == "admin@agromonist.com").first()
    if not admin:
        admin = User(
            name="System Admin",
            email="admin@agromonist.com",
            employee_id="ADMIN001",
            password_hash=hash_password("Admin@1234"),
            role=UserRole.admin,
            grade="Admin",
        )
        db.add(admin)
        db.commit()
        print("✅ Default admin created: admin@agromonist.com / Admin@1234")
        print("   ⚠️  Please change the password immediately after first login!")


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all tables
    Base.metadata.create_all(bind=engine)

    # Seed admin
    from database import SessionLocal
    db = SessionLocal()
    try:
        seed_admin(db)
    finally:
        db.close()

    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="TA/DA Tracking & Approval System with AI-powered bill scanning for Agronomists",
    version="1.0.0",
    lifespan=lifespan,
)

# CORS — allow mobile app and local development
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Restrict to specific origins in production
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Serve uploaded bill images
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Register routers
app.include_router(auth.router)
app.include_router(users.router)
app.include_router(claims.router)
app.include_router(bills.router)
app.include_router(policies.router)
app.include_router(reports.router)


@app.get("/")
def root():
    return {
        "app": settings.APP_NAME,
        "organization": settings.ORGANIZATION_NAME,
        "version": "1.0.0",
        "docs": "/docs",
    }


@app.get("/health")
def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
