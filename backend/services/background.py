"""
Background removal using rembg with the u2net model (explicit).
Replaces background with country-spec solid colour, resizes to exact pixel
dimensions, sets DPI, validates output size/mode, and saves as JPEG quality=95.
"""

from __future__ import annotations

import io
from typing import Any

from PIL import Image
from rembg import new_session, remove

# u2net model — explicitly specified as required by spec.
# birefnet-portrait gives better hair matting but u2net is the spec default here.
_SESSION: object | None = None


def _get_session() -> object:
    global _SESSION
    if _SESSION is None:
        _SESSION = new_session("u2net")
    return _SESSION


def remove_background(image_bytes: bytes) -> bytes:
    """
    Remove background using u2net.
    Returns RGBA PNG bytes with morphological mask cleanup applied.
    """
    try:
        return remove(
            image_bytes,
            session=_get_session(),
            post_process_mask=True,
        )
    except Exception as exc:
        raise RuntimeError(
            "Background removal failed — try again with better lighting"
        ) from exc


def process_background(
    image_bytes: bytes,
    country_config: dict[str, Any],
) -> bytes:
    """
    Full background pipeline:
      1. Remove background (rembg / u2net)
      2. Composite onto country_config background_color (RGB tuple)
      3. Resize to exact photo_width_px × photo_height_px
      4. Set DPI to country_config.dpi (default 300)
      5. Validate output size and mode
      6. Save as JPEG quality=95

    country_config fields used:
      background_color   — (R, G, B) tuple, or falls back to backgroundColorHex
      photo_width_px     — target width in pixels (or dimensions.widthPx)
      photo_height_px    — target height in pixels (or dimensions.heightPx)
      dpi                — output DPI (or dimensions.dpi, default 300)
    """
    # ── Resolve dimensions ────────────────────────────────────────────────────
    dims = country_config.get("dimensions", {})

    target_w = int(
        country_config.get("photo_width_px",
                           dims.get("widthPx", 600))
    )
    target_h = int(
        country_config.get("photo_height_px",
                           dims.get("heightPx", 600))
    )
    dpi = int(
        country_config.get("dpi",
                           dims.get("dpi", 300))
    )

    # ── Resolve background colour ─────────────────────────────────────────────
    bg_color: tuple[int, int, int]
    raw_bg = country_config.get("background_color")
    if isinstance(raw_bg, (list, tuple)) and len(raw_bg) >= 3:
        bg_color = (int(raw_bg[0]), int(raw_bg[1]), int(raw_bg[2]))
    else:
        # Fallback: parse hex string (e.g. "#FFFFFF" or "FFFFFF")
        hex_str = country_config.get("backgroundColorHex", "#FFFFFF").lstrip("#")
        bg_color = (
            int(hex_str[0:2], 16),
            int(hex_str[2:4], 16),
            int(hex_str[4:6], 16),
        )

    # ── Step 1: Remove background ─────────────────────────────────────────────
    rgba_bytes = remove_background(image_bytes)
    subject = Image.open(io.BytesIO(rgba_bytes)).convert("RGBA")

    # ── Step 2: Composite onto solid background ───────────────────────────────
    canvas = Image.new("RGBA", subject.size, (*bg_color, 255))
    composite = Image.alpha_composite(canvas, subject).convert("RGB")

    # ── Step 3: Resize to exact dimensions ───────────────────────────────────
    resized = composite.resize((target_w, target_h), Image.LANCZOS)

    # ── Step 4+5: Validate output ─────────────────────────────────────────────
    assert resized.size == (target_w, target_h), (
        f"Output size mismatch: expected ({target_w}, {target_h}), "
        f"got {resized.size}"
    )
    assert resized.mode == "RGB", (
        f"Output mode mismatch: expected RGB, got {resized.mode}"
    )

    # ── Step 6: Save as JPEG quality=95 ──────────────────────────────────────
    buf = io.BytesIO()
    resized.save(buf, format="JPEG", quality=95, dpi=(dpi, dpi))
    return buf.getvalue()
