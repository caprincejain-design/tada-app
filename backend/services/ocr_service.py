"""
OCR Service — extracts structured bill data from images.
Primary: Claude Opus 4.6 vision
Fallback: Google Cloud Vision API
"""

import base64
import json
import os
import re
from typing import Optional
from datetime import date

import anthropic
from schemas import OCRResult
from config import settings

_anthropic_client: Optional[anthropic.Anthropic] = None


def _get_anthropic_client() -> anthropic.Anthropic:
    global _anthropic_client
    if _anthropic_client is None:
        _anthropic_client = anthropic.Anthropic(api_key=settings.ANTHROPIC_API_KEY)
    return _anthropic_client


OCR_SYSTEM_PROMPT = """You are an expert OCR assistant specializing in extracting structured data from bills, receipts, and invoices for agricultural field staff expense reimbursements.

Extract all available information accurately. If a field is not clearly visible, return null for that field.
Always return valid JSON — nothing else."""

OCR_USER_PROMPT = """Analyze this bill/receipt image and extract the following information in JSON format:

{
  "vendor_name": "Name of the shop/vendor/restaurant/hotel/fuel station",
  "bill_number": "Bill or invoice number (if visible)",
  "bill_date": "Date in YYYY-MM-DD format (if visible)",
  "amount": 0.00,  // Total amount as a number (in rupees)
  "category": "One of: da, ta, fuel, food, lodging, other",
  "purpose": "Brief description of what this expense was for",
  "from_location": "Origin location (for travel bills)",
  "to_location": "Destination location (for travel bills)",
  "confidence": 0.95  // Your confidence in the extraction (0.0 to 1.0)
}

Category guidelines:
- "fuel": petrol/diesel/CNG receipts
- "food": restaurant bills, meal receipts
- "lodging": hotel bills, accommodation receipts
- "ta": vehicle hire, taxi, auto, bus tickets
- "da": daily allowance (usually no specific bill)
- "other": miscellaneous expenses

Return ONLY the JSON object, no other text."""


async def extract_bill_data_claude(image_bytes: bytes, media_type: str = "image/jpeg") -> OCRResult:
    """Use Claude Opus 4.6 vision to extract bill data."""
    client = _get_anthropic_client()
    image_b64 = base64.standard_b64encode(image_bytes).decode("utf-8")

    with client.messages.stream(
        model="claude-opus-4-6",
        max_tokens=1024,
        thinking={"type": "adaptive"},
        system=OCR_SYSTEM_PROMPT,
        messages=[
            {
                "role": "user",
                "content": [
                    {
                        "type": "image",
                        "source": {
                            "type": "base64",
                            "media_type": media_type,
                            "data": image_b64,
                        },
                    },
                    {"type": "text", "text": OCR_USER_PROMPT},
                ],
            }
        ],
    ) as stream:
        response = stream.get_final_message()

    # Extract text content from response
    raw_text = ""
    for block in response.content:
        if block.type == "text":
            raw_text = block.text
            break

    return _parse_ocr_response(raw_text, engine="claude")


def _parse_ocr_response(raw_text: str, engine: str) -> OCRResult:
    """Parse the JSON response from OCR engines."""
    try:
        # Strip markdown code blocks if present
        text = raw_text.strip()
        if text.startswith("```"):
            text = re.sub(r"^```(?:json)?\n?", "", text)
            text = re.sub(r"\n?```$", "", text)

        data = json.loads(text)
        return OCRResult(
            vendor_name=data.get("vendor_name"),
            bill_number=data.get("bill_number"),
            bill_date=data.get("bill_date"),
            amount=float(data["amount"]) if data.get("amount") is not None else None,
            category=data.get("category"),
            purpose=data.get("purpose"),
            from_location=data.get("from_location"),
            to_location=data.get("to_location"),
            confidence=float(data.get("confidence", 0.7)),
            engine=engine,
            raw_text=raw_text,
        )
    except (json.JSONDecodeError, KeyError, ValueError):
        return OCRResult(
            confidence=0.1,
            engine=engine,
            raw_text=raw_text,
        )


async def extract_bill_data_google_vision(image_bytes: bytes) -> OCRResult:
    """Use Google Cloud Vision API as fallback OCR."""
    try:
        from google.cloud import vision

        client = vision.ImageAnnotatorClient()
        image = vision.Image(content=image_bytes)
        response = client.text_detection(image=image)

        if response.error.message:
            raise RuntimeError(f"Google Vision error: {response.error.message}")

        full_text = response.full_text_annotation.text if response.full_text_annotation else ""

        # Use Claude to parse the raw OCR text into structured data
        anthropic_client = _get_anthropic_client()
        parse_response = anthropic_client.messages.create(
            model="claude-opus-4-6",
            max_tokens=512,
            messages=[
                {
                    "role": "user",
                    "content": f"""Parse this raw OCR text from a bill/receipt and extract structured data as JSON:

Raw text:
{full_text}

Return JSON with keys: vendor_name, bill_number, bill_date (YYYY-MM-DD), amount (number),
category (one of: da/ta/fuel/food/lodging/other), purpose, from_location, to_location, confidence (0.0-1.0).
Return ONLY JSON.""",
                }
            ],
        )
        raw = parse_response.content[0].text
        result = _parse_ocr_response(raw, engine="google_vision")
        result.raw_text = full_text
        return result

    except Exception as e:
        return OCRResult(confidence=0.0, engine="google_vision_failed", raw_text=str(e))


async def extract_bill_data(image_bytes: bytes, media_type: str = "image/jpeg") -> OCRResult:
    """
    Main OCR entry point.
    Tries Claude first; falls back to Google Vision on failure.
    """
    if not settings.ANTHROPIC_API_KEY:
        return OCRResult(confidence=0.0, raw_text="ANTHROPIC_API_KEY not configured")

    try:
        result = await extract_bill_data_claude(image_bytes, media_type)
        if result.confidence >= 0.5:
            return result
    except Exception as e:
        print(f"[OCR] Claude failed: {e}")

    # Fallback to Google Vision
    if settings.GOOGLE_APPLICATION_CREDENTIALS and os.path.exists(
        settings.GOOGLE_APPLICATION_CREDENTIALS
    ):
        try:
            return await extract_bill_data_google_vision(image_bytes)
        except Exception as e:
            print(f"[OCR] Google Vision fallback failed: {e}")

    return OCRResult(confidence=0.0, raw_text="All OCR engines failed")


def get_media_type(filename: str) -> str:
    ext = os.path.splitext(filename)[1].lower()
    mapping = {
        ".jpg": "image/jpeg",
        ".jpeg": "image/jpeg",
        ".png": "image/png",
        ".pdf": "application/pdf",
        ".webp": "image/webp",
        ".heic": "image/heic",
    }
    return mapping.get(ext, "image/jpeg")
