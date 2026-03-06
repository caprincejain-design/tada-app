import os
import uuid
import aiofiles
from pathlib import Path
from fastapi import UploadFile
from config import settings


ALLOWED_EXTENSIONS = {".jpg", ".jpeg", ".png", ".pdf", ".heic", ".webp"}


def get_file_extension(filename: str) -> str:
    return Path(filename).suffix.lower()


def validate_file(filename: str) -> bool:
    return get_file_extension(filename) in ALLOWED_EXTENSIONS


async def save_bill_image(file: UploadFile, claim_id: int) -> str:
    """Save uploaded bill image to local storage. Returns relative file path."""
    if not validate_file(file.filename):
        raise ValueError(f"File type not allowed. Allowed: {ALLOWED_EXTENSIONS}")

    ext = get_file_extension(file.filename)
    unique_name = f"{uuid.uuid4().hex}{ext}"
    claim_dir = os.path.join(settings.UPLOAD_DIR, f"claim_{claim_id}")
    os.makedirs(claim_dir, exist_ok=True)

    file_path = os.path.join(claim_dir, unique_name)

    contents = await file.read()
    async with aiofiles.open(file_path, "wb") as f:
        await f.write(contents)

    return file_path


def delete_bill_image(file_path: str) -> None:
    """Delete a bill image from local storage."""
    if file_path and os.path.exists(file_path):
        os.remove(file_path)


def get_image_bytes(file_path: str) -> bytes:
    """Read image bytes from local storage."""
    with open(file_path, "rb") as f:
        return f.read()


def get_image_url(file_path: str, base_url: str) -> str:
    """Convert local file path to a URL for serving."""
    relative = os.path.relpath(file_path, settings.UPLOAD_DIR)
    return f"{base_url}/uploads/{relative}"
