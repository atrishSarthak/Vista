"""
Shared image utilities used by both /validate and /process routes.
"""

from __future__ import annotations

import io
from typing import Any

import numpy as np
from PIL import Image, ImageOps


def auto_orient_jpeg(image_bytes: bytes) -> bytes:
    """
    Apply EXIF orientation metadata so the image is correctly upright.

    iPhone (and most Android) cameras embed an EXIF 'Orientation' tag
    instead of rotating the actual pixel data. OpenCV, PIL, and rembg
    all read raw bytes by default — so a portrait selfie arrives at the
    backend stored as landscape with a rotation tag, causing face
    detection to receive a sideways image and return a completely wrong
    bounding box.

    ImageOps.exif_transpose() reads the tag and physically rotates /
    flips the pixel data to match, then strips the tag so downstream
    libraries see a correctly-oriented image.

    The output is always a fresh JPEG at quality=95 with no EXIF
    orientation tag (orientation = 1 / normal after transpose).
    """
    img = Image.open(io.BytesIO(image_bytes))
    img = ImageOps.exif_transpose(img)   # honour EXIF rotation
    img = img.convert("RGB")             # drop alpha if any

    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=95)
    return buf.getvalue()


def strip_exif(image: Image.Image) -> Image.Image:
    """
    Return a copy of the PIL image with all EXIF/metadata stripped.

    Creates a fresh image from pixel data only — no metadata blocks are
    carried over. This is required before saving passport photos to avoid
    leaking device/location metadata in the output file.
    """
    clean = Image.new(image.mode, image.size)
    clean.putdata(list(image.getdata()))
    return clean


def check_lighting(
    image: Image.Image,
    face_bbox: dict[str, Any],
) -> dict[str, Any]:
    """
    Validate lighting conditions for passport compliance.

    Checks:
      1. Average background brightness > 200  (bright, even background)
      2. Face region pixel variance < 40       (no harsh shadows on face)
      3. Background standard deviation < 15   (uniform, not patchy)

    Parameters
    ----------
    image    : PIL Image (RGB or RGBA)
    face_bbox: dict with keys x, y, width, height (pixel coordinates)

    Returns
    -------
    dict with keys:
      pass                  bool
      background_brightness float   (mean of non-face area)
      face_variance         float   (variance of face-region grayscale)
      background_std        float   (std-dev of background grayscale)
      message               str | None
    """
    gray = np.array(image.convert("L"), dtype=np.float32)
    img_h, img_w = gray.shape

    x  = int(face_bbox.get("x",      0))
    y  = int(face_bbox.get("y",      0))
    bw = int(face_bbox.get("width",  0))
    bh = int(face_bbox.get("height", 0))

    # Clamp face region to image bounds
    x1 = max(0, x);          y1 = max(0, y)
    x2 = min(img_w, x + bw); y2 = min(img_h, y + bh)

    # Face region
    face_region = gray[y1:y2, x1:x2] if y2 > y1 and x2 > x1 else gray

    # Background mask — everything outside the face bbox
    mask = np.ones_like(gray, dtype=bool)
    if y2 > y1 and x2 > x1:
        mask[y1:y2, x1:x2] = False
    bg_pixels = gray[mask]

    face_variance     = float(np.var(face_region))
    bg_brightness     = float(np.mean(bg_pixels)) if bg_pixels.size > 0 else 255.0
    bg_std            = float(np.std(bg_pixels))  if bg_pixels.size > 0 else 0.0

    bg_bright_ok  = bg_brightness > 200
    face_var_ok   = face_variance  < 40
    bg_std_ok     = bg_std         < 15

    ok = bg_bright_ok and face_var_ok and bg_std_ok

    if not bg_bright_ok:
        msg = (
            f"Background too dark (brightness={bg_brightness:.0f}) — "
            "use a plain white/light background"
        )
    elif not face_var_ok:
        msg = (
            f"Uneven lighting on face (variance={face_variance:.1f}) — "
            "avoid harsh shadows or direct flash"
        )
    elif not bg_std_ok:
        msg = (
            f"Background is not uniform (std={bg_std:.1f}) — "
            "use a plain, evenly lit background"
        )
    else:
        msg = None

    return {
        "pass":                   ok,
        "background_brightness":  round(bg_brightness, 1),
        "face_variance":          round(face_variance, 2),
        "background_std":         round(bg_std, 2),
        "message":                msg,
    }
