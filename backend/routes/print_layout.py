import io

from fastapi import APIRouter, File, HTTPException, UploadFile
from fastapi.responses import Response
from PIL import Image, ImageDraw

router = APIRouter()

# 4×6 inch canvas at 300 DPI
CANVAS_W = 1200  # 4in × 300dpi
CANVAS_H = 1800  # 6in × 300dpi
MARGIN = 36      # px between photos and edges
CROP_LEN = 24    # crop mark tick length in px
CROP_COLOR = (180, 180, 180)


@router.post("/print-layout")
async def print_layout(image: UploadFile = File(...)):
    """
    Tile the processed passport photo in a 2×2 grid on a 4×6 inch 300-DPI canvas.
    Adds crop marks at each photo corner.
    Returns image/png binary.
    """
    if not image:
        raise HTTPException(status_code=400, detail="Missing image")

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image file")

    try:
        src = Image.open(io.BytesIO(image_bytes)).convert("RGB")
    except Exception as exc:
        raise HTTPException(
            status_code=422, detail=f"Invalid image input: {str(exc)}"
        ) from exc

    # Slot size: two photos across with three margin gaps (left, middle, right)
    slot_w = (CANVAS_W - MARGIN * 3) // 2
    slot_h = (CANVAS_H - MARGIN * 3) // 2

    photo = src.resize((slot_w, slot_h), Image.LANCZOS)

    canvas = Image.new("RGB", (CANVAS_W, CANVAS_H), (255, 255, 255))
    draw = ImageDraw.Draw(canvas)

    positions = [
        (MARGIN, MARGIN),
        (MARGIN * 2 + slot_w, MARGIN),
        (MARGIN, MARGIN * 2 + slot_h),
        (MARGIN * 2 + slot_w, MARGIN * 2 + slot_h),
    ]

    for px, py in positions:
        canvas.paste(photo, (px, py))
        _draw_crop_marks(draw, px, py, slot_w, slot_h)

    output = io.BytesIO()
    canvas.save(output, format="PNG", dpi=(300, 300))
    return Response(content=output.getvalue(), media_type="image/png")


def _draw_crop_marks(
    draw: ImageDraw.ImageDraw,
    x: int,
    y: int,
    w: int,
    h: int,
) -> None:
    """Draw four L-shaped crop marks around a photo slot."""
    corners = [
        # (start_x, start_y, end_x, end_y) pairs for H and V lines
        ((x - CROP_LEN, y, x, y), (x, y - CROP_LEN, x, y)),                    # TL
        ((x + w, y, x + w + CROP_LEN, y), (x + w, y - CROP_LEN, x + w, y)),   # TR
        ((x - CROP_LEN, y + h, x, y + h), (x, y + h, x, y + h + CROP_LEN)),   # BL
        ((x + w, y + h, x + w + CROP_LEN, y + h), (x + w, y + h, x + w, y + h + CROP_LEN)),  # BR
    ]
    for h_line, v_line in corners:
        draw.line([h_line[:2], h_line[2:]], fill=CROP_COLOR, width=1)
        draw.line([v_line[:2], v_line[2:]], fill=CROP_COLOR, width=1)
