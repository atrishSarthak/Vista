"""
Passport photo processing pipeline — production grade.

Stages
──────
0  Tilt correction   — rotate image so eye-line is perfectly horizontal
                       (uses roll_angle returned by detect_face_bbox).
                       After rotation a fresh face bbox is computed so all
                       subsequent crop maths are in the corrected coordinate
                       system.
1  Background removal — BiRefNet-portrait (far better hair matting than u2net)
2  Solid background   — composite RGBA onto flat country colour
3  Smart crop         — face height fills faceHeightRatio ± midpoint,
                       forehead pad = topMarginRatio, canvas = country aspect
4  Resize             — LANCZOS to exact widthPx × heightPx
5  CLAHE lighting     — adaptive histogram equalization in L*a*b* space;
                       normalises uneven studio / outdoor lighting
6  Save as PNG        — at country DPI

Face pixels are never altered beyond lighting normalisation.
"""

import io
import math
from typing import Any

import cv2
import numpy as np
from PIL import Image, ImageEnhance

from .background import remove_background


# ── Auto-correction helpers ───────────────────────────────────────────────────

def check_and_fix_blur(image_bytes: bytes) -> tuple[bytes, bool, float]:
    """
    Check if image is blurry and auto-sharpen if needed.
    Returns (corrected_image_bytes, was_fixed, blur_score).
    """
    # Decode image
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return image_bytes, False, 0.0
    
    # Check blur using Laplacian variance
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    laplacian_var = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    
    # Threshold: 100 is reasonable for passport photos
    was_blurry = laplacian_var < 100
    
    if was_blurry:
        # Apply unsharp mask to sharpen
        gaussian = cv2.GaussianBlur(img, (0, 0), 3.0)
        sharpened = cv2.addWeighted(img, 1.5, gaussian, -0.5, 0)
        
        # Encode back to JPEG
        _, buffer = cv2.imencode('.jpg', sharpened, [cv2.IMWRITE_JPEG_QUALITY, 95])
        return buffer.tobytes(), True, laplacian_var
    
    return image_bytes, False, laplacian_var


def check_and_fix_face_size(
    image_bytes: bytes,
    face_bbox: dict[str, Any],
    target_face_ratio: float = 0.75
) -> tuple[bytes, dict[str, Any], bool]:
    """
    Check if face is too small and auto-crop/upscale if needed.
    Returns (corrected_image_bytes, new_face_bbox, was_fixed).
    """
    from .face_analysis import detect_face_bbox   # local import to avoid circularity
    
    # Decode image
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return image_bytes, face_bbox, False
    
    img_h, img_w = img.shape[:2]
    face_x = int(face_bbox.get("x", 0))
    face_y = int(face_bbox.get("y", 0))
    face_w = int(face_bbox.get("width", 0))
    face_h = int(face_bbox.get("height", 0))
    
    current_ratio = face_h / img_h if img_h > 0 else 0
    
    # If face is already 65% or more of image height, no fix needed
    if current_ratio >= 0.65:
        return image_bytes, face_bbox, False
    
    # Calculate crop box so face fills target_face_ratio of output height
    target_img_h = int(face_h / target_face_ratio)
    target_img_w = int(target_img_h * (img_w / img_h))  # maintain aspect ratio
    
    # Center crop around face
    crop_center_x = face_x + face_w // 2
    crop_center_y = face_y + face_h // 2
    
    crop_x1 = max(0, crop_center_x - target_img_w // 2)
    crop_y1 = max(0, crop_center_y - target_img_h // 2)
    crop_x2 = min(img_w, crop_x1 + target_img_w)
    crop_y2 = min(img_h, crop_y1 + target_img_h)
    
    # Adjust if crop extends beyond image bounds
    if crop_x2 - crop_x1 < target_img_w:
        crop_x1 = max(0, crop_x2 - target_img_w)
    if crop_y2 - crop_y1 < target_img_h:
        crop_y1 = max(0, crop_y2 - target_img_h)
    
    cropped = img[crop_y1:crop_y2, crop_x1:crop_x2]
    
    # Encode back to JPEG
    _, buffer = cv2.imencode('.jpg', cropped, [cv2.IMWRITE_JPEG_QUALITY, 95])
    cropped_bytes = buffer.tobytes()
    
    # Re-detect face bbox in cropped image
    try:
        new_bbox = detect_face_bbox(cropped_bytes)
        return cropped_bytes, new_bbox, True
    except Exception:
        # If re-detection fails, return original
        return image_bytes, face_bbox, False


# ── Helpers ───────────────────────────────────────────────────────────────────

def _hex_to_rgb(hex_color: str) -> tuple[int, int, int]:
    h = hex_color.lstrip("#")
    return int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16)


def _apply_clahe(img_pil: Image.Image) -> Image.Image:
    """
    Adaptive histogram equalisation in L*a*b* colour space.
    clipLimit=1.5 avoids over-amplifying noise while still levelling
    shadows and hotspots.  Only the luminance channel is touched.
    """
    bgr  = cv2.cvtColor(np.array(img_pil.convert("RGB")), cv2.COLOR_RGB2BGR)
    lab  = cv2.cvtColor(bgr, cv2.COLOR_BGR2LAB)
    l, a, b = cv2.split(lab)
    clahe = cv2.createCLAHE(clipLimit=1.5, tileGridSize=(8, 8))
    l_eq = clahe.apply(l)
    merged = cv2.merge([l_eq, a, b])
    result = cv2.cvtColor(merged, cv2.COLOR_LAB2BGR)
    return Image.fromarray(cv2.cvtColor(result, cv2.COLOR_BGR2RGB))


def _correct_tilt(image_bytes: bytes, roll_deg: float) -> tuple[bytes, dict[str, Any]]:
    """
    Rotate image by -roll_deg so the eye-line becomes horizontal, then
    re-detect the face bbox in the corrected coordinate system.

    Returns (rotated_jpeg_bytes, new_face_bbox).
    """
    from .face_analysis import detect_face_bbox   # local import to avoid circularity

    pil = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    # PIL.rotate: positive = CCW.  roll>0 → right eye lower → rotate CCW to fix.
    rotated = pil.rotate(-roll_deg, expand=True, resample=Image.BICUBIC,
                          fillcolor=(255, 255, 255))
    buf = io.BytesIO()
    rotated.save(buf, format="JPEG", quality=95)
    rotated_bytes = buf.getvalue()

    new_bbox = detect_face_bbox(rotated_bytes)
    return rotated_bytes, new_bbox


# ── Main pipeline ─────────────────────────────────────────────────────────────

def process_passport_photo(
    image_bytes: bytes,
    country: dict[str, Any],
    face_bbox: dict[str, Any],
) -> bytes:
    """
    Return the final passport photo as PNG bytes.
    """
    dims = country["dimensions"]
    target_w = int(dims["widthPx"])
    target_h = int(dims["heightPx"])
    dpi      = int(dims["dpi"])

    # ── Stage 0: Tilt correction ──────────────────────────────────────────────
    roll = float(face_bbox.get("roll_angle", 0.0))
    if abs(roll) >= 1.0:            # skip sub-degree corrections
        image_bytes, face_bbox = _correct_tilt(image_bytes, roll)

    fx = int(face_bbox["x"])
    fy = int(face_bbox["y"])
    fw = int(face_bbox["width"])
    fh = int(face_bbox["height"])

    # Guard: reject implausibly small bboxes (indicates wrong orientation or
    # failed detection after tilt correction).
    if fh < 40 or fw < 30:
        raise RuntimeError(
            f"Face bounding box too small ({fw}×{fh}px) — "
            "the image may have an unexpected orientation or the face is not visible."
        )

    # ── Stage 1: Background removal (BiRefNet-portrait) ───────────────────────
    bg_removed = remove_background(image_bytes)
    img        = Image.open(io.BytesIO(bg_removed)).convert("RGBA")
    img_w, img_h = img.size

    # ── Stage 2: Composite onto solid country background ─────────────────────
    bg_rgb    = _hex_to_rgb(country["backgroundColorHex"])
    canvas    = Image.new("RGBA", img.size, (*bg_rgb, 255))
    composite = Image.alpha_composite(canvas, img).convert("RGB")

    # ── Stage 3: Smart crop ───────────────────────────────────────────────────
    aspect     = dims["widthMM"] / dims["heightMM"]
    fhr_target = (float(country["faceHeightRatio"]["min"])
                  + float(country["faceHeightRatio"]["max"])) / 2
    top_margin = float(country["topMarginRatio"])

    # Crop height so face fills fhr_target of it
    crop_h = fh / fhr_target
    crop_w = crop_h * aspect

    face_cx  = fx + fw / 2
    crop_top  = fy - top_margin * crop_h
    crop_left = face_cx - crop_w / 2

    # Clamp, then slide rather than shrink if clamped
    crop_top  = max(0, int(crop_top))
    crop_left = max(0, int(crop_left))
    crop_right  = min(img_w, int(crop_left + crop_w))
    crop_bottom = min(img_h, int(crop_top  + crop_h))

    if crop_right - crop_left < int(crop_w):
        crop_left = max(0, crop_right - int(crop_w))
    if crop_bottom - crop_top < int(crop_h):
        crop_top  = max(0, crop_bottom - int(crop_h))

    cropped = composite.crop((crop_left, crop_top, crop_right, crop_bottom))

    # ── Stage 4: Resize to exact country dimensions ───────────────────────────
    resized = cropped.resize((target_w, target_h), Image.LANCZOS)

    # ── Stage 5: CLAHE lighting normalisation ─────────────────────────────────
    resized = _apply_clahe(resized)

    # Secondary brightness pass (gentle, max ×1.15) driven by face region
    arr      = np.array(resized)
    sx       = target_w / max(crop_right - crop_left, 1)
    sy       = target_h / max(crop_bottom - crop_top, 1)
    rface_x  = max(0, min(int((fx - crop_left) * sx), target_w))
    rface_y  = max(0, min(int((fy - crop_top ) * sy), target_h))
    rface_w  = min(int(fw * sx), target_w - rface_x)
    rface_h  = min(int(fh * sy), target_h - rface_y)
    face_roi = arr[rface_y: rface_y + rface_h, rface_x: rface_x + rface_w]
    brightness = float(np.mean(face_roi)) if face_roi.size > 0 else 128.0
    min_b    = float(country["validations"]["minBrightness"])
    if brightness < min_b:
        factor  = min(1.15, min_b / brightness)
        resized = ImageEnhance.Brightness(resized).enhance(factor)

    # ── Stage 6: Save as PNG ──────────────────────────────────────────────────
    output = io.BytesIO()
    resized.save(output, format="PNG", dpi=(dpi, dpi))
    return output.getvalue()
