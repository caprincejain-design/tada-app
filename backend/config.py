from pydantic_settings import BaseSettings
from functools import lru_cache
import os


class Settings(BaseSettings):
    SECRET_KEY: str = "change-this-secret-key-in-production"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 10080  # 7 days

    DATABASE_URL: str = "sqlite:///./tada.db"

    ANTHROPIC_API_KEY: str = ""
    GOOGLE_APPLICATION_CREDENTIALS: str = ""

    UPLOAD_DIR: str = "./uploads"
    APP_NAME: str = "TA/DA Tracker - Agromonist"
    ORGANIZATION_NAME: str = "Your Organization"

    class Config:
        env_file = ".env"


@lru_cache()
def get_settings():
    return Settings()


settings = get_settings()

# Ensure upload directory exists
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)
