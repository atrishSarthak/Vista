from fastapi import APIRouter, File, Form, HTTPException, UploadFile
from fastapi.responses import Response

from services.convex_client import get_country_by_id
from services.face_analysis import detect_face_bbox
from services.image_processing import process_passport_photo
from services.image_utils import auto_orient_jpeg

router = APIRouter()


@router.post("/process")
async def process_photo(
    image: UploadFile = File(...),
    country_id: str = Form(...),
):
    """
    Full processing pipeline:
      - Background removal
      - Solid background composite
      - Smart crop to country spec
      - Resize to exact dimensions
      - Brightness normalisation
    Returns image/png binary.
    """
    if not image or not country_id:
        raise HTTPException(status_code=400, detail="Missing image or country_id")

    country = await get_country_by_id(country_id)
    if not country:
        raise HTTPException(
            status_code=404, detail=f"Country '{country_id}' not found in database"
        )

    image_bytes = await image.read()
    if not image_bytes:
        raise HTTPException(status_code=400, detail="Empty image file")

    # Fix EXIF orientation (iPhone portraits arrive as landscape + rotation tag)
    image_bytes = auto_orient_jpeg(image_bytes)

    try:
        face_bbox = detect_face_bbox(image_bytes)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc

    try:
        result_png = process_passport_photo(image_bytes, country, face_bbox)
        return Response(content=result_png, media_type="image/png")
    except RuntimeError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
    except Exception as exc:
        raise HTTPException(
            status_code=422, detail=f"Processing failed: {str(exc)}"
        ) from exc
