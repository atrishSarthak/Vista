"""
Validation routes for VisaSnap.

POST /validate/{country_code}
    Full pipeline: face detection → landmark checks → hard-stop evaluation →
    (if all pass) background replacement → return processed image + metadata.

POST /validate/live/{country_code}
    Speed-optimised live preview: face count + smile + tilt + accessories +
    eyes only. NO rembg. Target < 200 ms.
"""

from __future__ import annotations

import base64
import io
from dataclasses import dataclass, field
from enum import Enum
from typing import Any

import numpy as np
from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import JSONResponse

from services.background import process_background
from services.convex_client import get_country_by_id
from services.face_analysis import analyze_face, analyze_face_live
from services.image_utils import auto_orient_jpeg, check_lighting, strip_exif

from PIL import Image

router = APIRouter()

_MAX_FILE_SIZE = 10 * 1024 * 1024   # 10 MB


# ── Structured flag types ─────────────────────────────────────────────────────

class ValidationSeverity(Enum):
    ERROR   = "error"
    WARNING = "warning"
    INFO    = "info"


@dataclass
class ValidationFlag:
    code:     str
    severity: ValidationSeverity
    message:  str
    details:  dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return {
            "code":     self.code,
            "severity": self.severity.value,
            "message":  self.message,
            "details":  self.details,
        }


# ── Helpers ───────────────────────────────────────────────────────────────────

def _flags_from_checks(checks: dict[str, Any]) -> list[dict]:
    """Convert check dict into a list of ValidationFlag dicts."""
    flags: list[ValidationFlag] = []
    for code, result in checks.items():
        if not result.get("pass"):
            msg = result.get("message") or f"{code} check failed"
            flags.append(ValidationFlag(
                code=code,
                severity=ValidationSeverity.ERROR,
                message=msg,
                details={k: v for k, v in result.items()
                         if k not in ("pass", "message")},
            ))
    return [f.to_dict() for f in flags]


def _country_spec(country: dict[str, Any]) -> dict:
    """Extract country spec for the response payload."""
    dims = country.get("dimensions", {})
    return {
        "name":              country.get("name"),
        "photo_width_px":    dims.get("widthPx"),
        "photo_height_px":   dims.get("heightPx"),
        "dpi":               dims.get("dpi"),
        "background_color":  country.get("backgroundColorHex"),
        "face_height_ratio": country.get("faceHeightRatio"),
    }


async def _read_and_guard(image: UploadFile) -> bytes:
    """Read upload, enforce 10 MB limit."""
    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image file")
    if len(image_bytes) > _MAX_FILE_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"File too large — maximum size is 10 MB "
                   f"(received {len(image_bytes) / 1_048_576:.1f} MB)",
        )
    return image_bytes


async def _fetch_country(country_code: str) -> dict[str, Any]:
    country = await get_country_by_id(country_code)
    if not country:
        raise HTTPException(
            status_code=404,
            detail=f"Country '{country_code}' not found in database",
        )
    return country


# ── Full validation endpoint ──────────────────────────────────────────────────

@router.post("/validate/{country_code}")
async def validate_photo(
    country_code: str,
    image: UploadFile = File(...),
):
    """
    Full compliance validation pipeline.

    Steps (in order):
      1. File size guard (10 MB)
      2. Fetch country config from Convex
      3. Decode + EXIF orient
      4. Face detection (FaceDetector, confidence > 0.75)
      5. Landmark-based checks (MAR, EAR, ears, head pose, accessories,
         face size, centering, lighting)
      6. Evaluate hard-stop flags — if any ERROR → return retake_required
      7. Background replacement (rembg / u2net + country colour + resize)
      8. Strip EXIF from processed image
      9. Return success with base64 processed image

    Response (retake required):
      {status: "retake_required", flags: [...], validation_details: {}}

    Response (success):
      {status: "success", processed_image: <base64 JPEG>,
       applied_fixes: [...], country_spec: {}, validation_details: {}}
    """
    # ── 1. File size guard ────────────────────────────────────────────────────
    image_bytes = await _read_and_guard(image)

    # ── 2. Country config ─────────────────────────────────────────────────────
    country = await _fetch_country(country_code)

    # ── 3. Decode + orient ───────────────────────────────────────────────────
    try:
        image_bytes = auto_orient_jpeg(image_bytes)
    except Exception as exc:
        raise HTTPException(status_code=422, detail=f"Invalid image: {exc}") from exc

    # ── 3.5. Auto-corrections (blur sharpening + face size crop) ─────────────
    applied_fixes: list[str] = []
    
    # Import auto-correction functions
    from services.image_processing import check_and_fix_blur, check_and_fix_face_size
    
    # Auto-fix blur
    try:
        image_bytes, blur_fixed, blur_score = check_and_fix_blur(image_bytes)
        if blur_fixed:
            applied_fixes.append("image_sharpened")
            print(f"[validate_photo] Auto-sharpened blurry image (score: {blur_score:.2f})")
    except Exception as exc:
        print(f"[validate_photo] Blur correction failed: {exc}")
        # Continue without blur fix
    
    # Get initial face bbox for size check
    from services.face_analysis import detect_face_bbox
    try:
        initial_bbox = detect_face_bbox(image_bytes)
    except Exception:
        initial_bbox = None
    
    # Auto-fix face size if bbox was detected
    if initial_bbox:
        try:
            image_bytes, face_bbox_updated, size_fixed = check_and_fix_face_size(
                image_bytes, initial_bbox, target_face_ratio=0.75
            )
            if size_fixed:
                applied_fixes.append("face_cropped_to_size")
                print(f"[validate_photo] Auto-cropped to enlarge face")
        except Exception as exc:
            print(f"[validate_photo] Face size correction failed: {exc}")
            # Continue without size fix

    # ── 4+5. Face analysis ────────────────────────────────────────────────────
    try:
        analysis = analyze_face(image_bytes, country)
    except Exception as exc:
        import traceback
        print(f"[validate_photo] ERROR in face analysis:")
        print(traceback.format_exc())
        raise HTTPException(
            status_code=422,
            detail=f"Face analysis failed: {exc}",
        ) from exc

    checks   = analysis.get("checks", {})
    face_bbox = analysis.get("face_bbox", {})

    # Supplement with lighting check from image_utils
    try:
        pil_img = Image.open(io.BytesIO(image_bytes))
        lighting_extra = check_lighting(pil_img, face_bbox)
        # Merge into checks — only override if analysis didn't already run it
        if "lighting" not in checks:
            checks["lighting"] = lighting_extra
        else:
            # Augment existing lighting check with background uniformity data
            checks["lighting"].update({
                k: v for k, v in lighting_extra.items()
                if k not in ("pass", "message")
            })
    except Exception:
        pass   # lighting augmentation is best-effort

    # ── 6. Hard-stop evaluation ───────────────────────────────────────────────
    flags = _flags_from_checks(checks)
    has_errors = any(f["severity"] == ValidationSeverity.ERROR.value for f in flags)

    # Convert numpy types to native Python types for JSON serialization
    def convert_to_native(obj):
        """Recursively convert numpy types to native Python types."""
        if isinstance(obj, dict):
            return {k: convert_to_native(v) for k, v in obj.items()}
        elif isinstance(obj, list):
            return [convert_to_native(item) for item in obj]
        elif isinstance(obj, (np.bool_, np.integer)):
            return bool(obj) if isinstance(obj, np.bool_) else int(obj)
        elif isinstance(obj, np.floating):
            return float(obj)
        elif isinstance(obj, np.ndarray):
            return obj.tolist()
        return obj

    validation_details = {
        "overall_valid":    bool(analysis.get("overall_valid", False)),
        "confidence_score": float(analysis.get("confidence_score", 0)),
        "blocking_issue":   analysis.get("blocking_issue"),
        "checks":           convert_to_native(checks),
        "face_bbox":        convert_to_native(face_bbox),
    }

    if has_errors or not analysis.get("overall_valid", False):
        return JSONResponse(
            status_code=200,
            content={
                "status":             "retake_required",
                "flags":              flags,
                "validation_details": validation_details,
            },
        )

    # ── 7. Background replacement ─────────────────────────────────────────────
    try:
        processed_bytes = process_background(image_bytes, country)
        applied_fixes.append("background_replaced")
        applied_fixes.append("resized_to_spec")
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Background processing failed: {exc}",
        ) from exc

    # ── 8. Strip EXIF ─────────────────────────────────────────────────────────
    try:
        pil_out = Image.open(io.BytesIO(processed_bytes))
        pil_out = strip_exif(pil_out)
        buf = io.BytesIO()
        pil_out.save(buf, format="JPEG", quality=95)
        processed_bytes = buf.getvalue()
        applied_fixes.append("exif_stripped")
    except Exception:
        pass   # non-fatal — proceed with unstripped bytes

    # ── 9. Return success ─────────────────────────────────────────────────────
    processed_b64 = base64.b64encode(processed_bytes).decode("utf-8")

    return JSONResponse(
        status_code=200,
        content={
            "status":             "success",
            "processed_image":    processed_b64,
            "applied_fixes":      applied_fixes,
            "country_spec":       _country_spec(country),
            "validation_details": validation_details,
        },
    )


# ── Live flag helpers ─────────────────────────────────────────────────────────

# Checks that block capture (hard) vs warnings only (soft)
_HARD_CHECKS = {"face_detected", "single_face", "smile", "eyes_open",
                "glasses", "hat", "head_pose", "ears"}
_SOFT_CHECKS = {"lighting"}  # blur and face_size removed - now auto-corrected

_RULE_MESSAGES: dict[str, str] = {
    "face_detected": "No face detected",
    "single_face":   "Multiple faces detected — only one person allowed",
    "smile":         "Relax your mouth — no smiling for passport photos",
    "eyes_open":     "Open your eyes fully",
    "glasses":       "Remove your glasses",
    "hat":           "Remove your hat or head covering",
    "head_pose":     "Straighten your head",
    "ears":          "Ensure both ears are visible",
    "lighting":      "Improve lighting — find a brighter, evenly lit area",
    # blur and face_size removed - now auto-corrected
}


def _live_flags_from_checks(checks: dict[str, Any]) -> tuple[list[dict], list[dict]]:
    """Split failing checks into hard and soft flag lists."""
    hard_flags: list[dict] = []
    soft_flags: list[dict] = []
    
    for rule, result in checks.items():
        if result.get("pass"):
            continue

        # Use check's own message as a supplement for head_pose direction
        check_msg = result.get("message") or ""
        if rule == "head_pose" and check_msg:
            message = f"{_RULE_MESSAGES.get(rule, rule)} — {check_msg}"
        else:
            message = _RULE_MESSAGES.get(rule) or check_msg or f"{rule} check failed"

        if rule in _SOFT_CHECKS:
            soft_flags.append({"rule": rule, "message": message, "severity": "soft"})
        else:
            # Anything not explicitly soft is treated as hard
            hard_flags.append({"rule": rule, "message": message, "severity": "hard"})
    
    return hard_flags, soft_flags


# ── Live preview endpoint ─────────────────────────────────────────────────────

@router.post("/validate/live/{country_code}")
async def validate_live(
    country_code: str,
    frame_b64: str = Form(...),
):
    """
    Speed-optimised live preview validation.

    Accepts a base64-encoded JPEG/PNG frame.
    Runs only: face count, smile (MAR), head tilt, accessories, eyes open.
    No background removal — optimised for < 200 ms end-to-end.

    Response:
      {
        "hard_flags": [...],
        "soft_flags": [...],
        "head_tilt_degrees": 4.2,
        "face_centered": true,
        "face_size_ratio": 0.74,
        "capture_allowed": true
      }
    """
    # ── Decode base64 frame ───────────────────────────────────────────────────
    try:
        image_bytes = base64.b64decode(frame_b64)
    except Exception as exc:
        raise HTTPException(status_code=400, detail=f"Invalid base64 frame: {exc}") from exc

    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty frame")

    if len(image_bytes) > _MAX_FILE_SIZE:
        raise HTTPException(status_code=413, detail="Frame too large — maximum 10 MB")

    # ── Country config ────────────────────────────────────────────────────────
    country = await _fetch_country(country_code)

    # ── Live analysis (no rembg) ──────────────────────────────────────────────
    try:
        analysis = analyze_face_live(image_bytes, country)
    except Exception as exc:
        raise HTTPException(
            status_code=422,
            detail=f"Live analysis failed: {exc}",
        ) from exc

    checks = analysis.get("checks", {})

    # ── Split flags into hard / soft ──────────────────────────────────────────
    hard_flags, soft_flags = _live_flags_from_checks(checks)

    # ── Extract scalar guidance values ────────────────────────────────────────
    head_pose_check = checks.get("head_pose", {})
    head_tilt_degrees: float = float(head_pose_check.get("roll", 0.0))

    face_centered_check = checks.get("face_centered", {})
    face_centered: bool = bool(face_centered_check.get("pass", True))

    face_size_check = checks.get("face_size", {})
    face_size_ratio: float = float(face_size_check.get("ratio", 0.0))

    capture_allowed: bool = len(hard_flags) == 0

    return JSONResponse(
        status_code=200,
        content={
            "hard_flags":        hard_flags,
            "soft_flags":        soft_flags,
            "head_tilt_degrees": head_tilt_degrees,
            "face_centered":     face_centered,
            "face_size_ratio":   face_size_ratio,
            "capture_allowed":   capture_allowed,
        },
    )
