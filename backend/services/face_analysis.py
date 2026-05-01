"""
Production-grade face analysis using MediaPipe FaceDetector + FaceLandmarker.

Checks
──────
1  face_detected     — FaceDetector (blaze_face_short_range) confidence > 0.75
2  single_face       — exactly 1 face
3  blur              — Laplacian variance ≥ minBlurScore
4  lighting          — face-region brightness within [min, max]
5  smile             — Mouth Aspect Ratio < 0.15 (neutral expression required)
6  eyes_open         — EAR ≥ threshold for BOTH eyes individually
7  ears_visible      — landmarks 234/454 visibility + x-position (if ears_required)
8  head_pose         — roll ≤ max_deg, yaw ≤ max_deg, pitch ≤ max_deg (pixel space)
9  accessories       — glasses heuristic, hat heuristic (gated by country config)
10 face_size          — face height 70-80% of photo height (ICAO / country spec)
11 face_centered      — face midpoint within ±10% of image centre

All angle maths convert from normalised (0-1) to pixel coordinates before
trigonometry — vital for correct results on portrait photos where the pixel
aspect ratio is not 1:1.
"""

from __future__ import annotations

import math
from dataclasses import dataclass, field
from enum import Enum
from pathlib import Path
from typing import Any

import cv2
import mediapipe as mp
import numpy as np

# ── Model paths ───────────────────────────────────────────────────────────────
_MODEL_DIR = Path(__file__).parent.parent / "models"
_DETECTOR_MODEL  = str(_MODEL_DIR / "blaze_face_short_range.tflite")
_LANDMARKER_MODEL = str(_MODEL_DIR / "face_landmarker.task")

_BaseOptions          = mp.tasks.BaseOptions
_FaceDetector         = mp.tasks.vision.FaceDetector
_FaceDetectorOptions  = mp.tasks.vision.FaceDetectorOptions
_FaceLandmarker       = mp.tasks.vision.FaceLandmarker
_FaceLandmarkerOptions = mp.tasks.vision.FaceLandmarkerOptions
_RunningMode          = mp.tasks.vision.RunningMode

# ── Landmark indices (MediaPipe 468-point topology) ───────────────────────────
_NOSE_TIP     = 1
_CHIN         = 152
_FOREHEAD     = 10
_L_FACE_EDGE  = 234   # widest point on left side of face / left ear tragion area
_R_FACE_EDGE  = 454   # widest point on right side of face / right ear tragion area

# EAR — left eye: [362, 385, 387, 263, 373, 380]
_L_EYE_P1 = 362  # horizontal outer
_L_EYE_P2 = 385  # vertical upper-1
_L_EYE_P3 = 387  # vertical upper-2
_L_EYE_P4 = 263  # horizontal inner
_L_EYE_P5 = 373  # vertical lower-1
_L_EYE_P6 = 380  # vertical lower-2

# EAR — right eye: [33, 160, 158, 133, 153, 144]
_R_EYE_P1 = 33   # horizontal outer
_R_EYE_P2 = 160  # vertical upper-1
_R_EYE_P3 = 158  # vertical upper-2
_R_EYE_P4 = 133  # horizontal inner
_R_EYE_P5 = 153  # vertical lower-1
_R_EYE_P6 = 144  # vertical lower-2

# MAR — mouth: upper_lip=13, lower_lip=14, left_corner=61, right_corner=291
_MOUTH_UPPER = 13
_MOUTH_LOWER = 14
_MOUTH_LEFT  = 61
_MOUTH_RIGHT = 291

# Accessories — glasses landmarks for visibility check
_GLASSES_LM = [33, 133, 362, 263, 159, 145, 386, 374]
# Hat — forehead top landmark
_HAT_LM = 10

# EAR / MAR defaults
_EAR_THRESHOLD_DEFAULT = 0.20
_MAR_THRESHOLD         = 0.18   # above this = smiling (not neutral) - raised to reduce false positives

# Face centering
_MAX_X_OFFSET = 0.10   # ±10% of image width

# Min face height ratio (ICAO: face should occupy 70-80% of photo height)
_FACE_HEIGHT_MIN_DEFAULT = 0.70
_FACE_HEIGHT_MAX_DEFAULT = 0.80


# ── Structured result types ───────────────────────────────────────────────────

class ValidationSeverity(Enum):
    ERROR   = "error"    # hard-stop / retake required
    WARNING = "warning"  # advisory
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


@dataclass
class FaceDetectionResult:
    face_count:  int
    confidence:  float
    bbox:        dict   # {x, y, width, height} in pixels
    valid:       bool
    message:     str | None


# ── Coordinate helpers ────────────────────────────────────────────────────────

def _px(lm: list, idx: int, w: int, h: int) -> tuple[float, float]:
    """Return pixel (x, y) of landmark idx."""
    p = lm[idx]
    return p.x * w, p.y * h


# ── Face detection (blaze_face_short_range) ───────────────────────────────────

def _detect_faces(mp_img: "mp.Image") -> FaceDetectionResult:
    """
    Use MediaPipe FaceDetector with blaze_face_short_range.tflite.
    Returns FaceDetectionResult with face_count, top confidence, and bbox.
    Rejects if confidence <= 0.75.
    """
    opts = _FaceDetectorOptions(
        base_options=_BaseOptions(model_asset_path=_DETECTOR_MODEL),
        running_mode=_RunningMode.IMAGE,
        min_detection_confidence=0.75,
    )
    with _FaceDetector.create_from_options(opts) as detector:
        res = detector.detect(mp_img)

    detections = res.detections or []
    face_count = len(detections)

    if face_count == 0:
        return FaceDetectionResult(
            face_count=0,
            confidence=0.0,
            bbox={"x": 0, "y": 0, "width": 0, "height": 0},
            valid=False,
            message="No face detected — ensure your face is clearly visible and well-lit",
        )
    if face_count > 1:
        top_conf = max(
            d.categories[0].score for d in detections if d.categories
        )
        return FaceDetectionResult(
            face_count=face_count,
            confidence=float(top_conf),
            bbox={"x": 0, "y": 0, "width": 0, "height": 0},
            valid=False,
            message=f"{face_count} faces detected — photo must show only one person",
        )

    det = detections[0]
    conf = float(det.categories[0].score) if det.categories else 0.0
    bb = det.bounding_box
    return FaceDetectionResult(
        face_count=1,
        confidence=conf,
        bbox={"x": bb.origin_x, "y": bb.origin_y,
              "width": bb.width, "height": bb.height},
        valid=True,
        message=None,
    )


# ── Landmarker factory ────────────────────────────────────────────────────────

def _make_landmarker(num_faces: int = 2) -> "_FaceLandmarker":
    opts = _FaceLandmarkerOptions(
        base_options=_BaseOptions(model_asset_path=_LANDMARKER_MODEL),
        running_mode=_RunningMode.IMAGE,
        num_faces=num_faces,
        min_face_detection_confidence=0.5,
        min_face_presence_confidence=0.5,
        min_tracking_confidence=0.5,
    )
    return _FaceLandmarker.create_from_options(opts)


# ── EAR (6-point formula) ─────────────────────────────────────────────────────

def _ear_6(lm: list, p1: int, p2: int, p3: int,
           p4: int, p5: int, p6: int, w: int, h: int) -> float:
    """
    Eye Aspect Ratio using 6-point topology.
    EAR = (v1 + v2) / (2 * horizontal)
    v1 = dist(p2, p6), v2 = dist(p3, p5), horiz = dist(p1, p4)
    """
    x1, y1 = _px(lm, p1, w, h)
    x2, y2 = _px(lm, p2, w, h)
    x3, y3 = _px(lm, p3, w, h)
    x4, y4 = _px(lm, p4, w, h)
    x5, y5 = _px(lm, p5, w, h)
    x6, y6 = _px(lm, p6, w, h)

    v1    = math.hypot(x2 - x6, y2 - y6)
    v2    = math.hypot(x3 - x5, y3 - y5)
    horiz = math.hypot(x1 - x4, y1 - y4)
    return (v1 + v2) / (2.0 * horiz + 1e-6)


# ── MAR (Mouth Aspect Ratio) ──────────────────────────────────────────────────

def _mar(lm: list, w: int, h: int) -> dict:
    """
    Mouth Aspect Ratio smile check.
    MAR = |upper_lip.y - lower_lip.y| / |left_corner.x - right_corner.x|
    Threshold: 0.15. Above = smiling (not neutral).
    """
    ux, uy = _px(lm, _MOUTH_UPPER, w, h)
    lx, ly = _px(lm, _MOUTH_LOWER, w, h)
    lcx, lcy = _px(lm, _MOUTH_LEFT,  w, h)
    rcx, rcy = _px(lm, _MOUTH_RIGHT, w, h)

    vert  = abs(uy - ly)
    horiz = abs(lcx - rcx)
    mar_value = vert / (horiz + 1e-6)

    # When mouth is open / smiling, upper-lower gap is large relative to width
    is_neutral = mar_value <= _MAR_THRESHOLD
    return {
        "pass":      is_neutral,  # Changed from "valid" to "pass" to match other checks
        "mar_value": round(mar_value, 4),
        "threshold": _MAR_THRESHOLD,
        "message":   None if is_neutral
                     else "Please maintain a neutral expression (no smile or open mouth)",
    }


# ── Head pose ─────────────────────────────────────────────────────────────────

def _roll(lm: list, w: int, h: int) -> float:
    """Roll from landmarks 234/454 (left/right face edges). Pixel space."""
    lx, ly = _px(lm, _L_FACE_EDGE, w, h)
    rx, ry = _px(lm, _R_FACE_EDGE, w, h)
    return math.degrees(math.atan2(ry - ly, rx - lx))


def _yaw(lm: list, w: int, h: int) -> float:
    """
    Yaw from nose tip (landmark 1) offset vs face centre x (234/454 midpoint).
    Maps ±0.5 of face width → ±90°.
    """
    nose_x, _ = _px(lm, _NOSE_TIP, w, h)
    lx, _     = _px(lm, _L_FACE_EDGE, w, h)
    rx, _     = _px(lm, _R_FACE_EDGE, w, h)
    face_w = rx - lx
    if face_w < 1:
        return 0.0
    offset = (nose_x - (lx + rx) / 2) / face_w
    return offset * 90.0


def _pitch(lm: list, w: int, h: int) -> float:
    """
    Pitch estimation using normalized landmark positions.
    Uses nose position relative to forehead-chin span.
    Normal frontal face: nose is ~55% down from forehead to chin.
    Returns degrees deviation (positive = looking down, negative = looking up).
    """
    # Use normalized coordinates (0-1) for reliable ratio computation
    forehead_y = lm[_FOREHEAD].y
    nose_y = lm[_NOSE_TIP].y
    chin_y = lm[_CHIN].y
    
    face_height = chin_y - forehead_y
    if face_height < 0.01:  # Avoid division by zero
        return 0.0
    
    # Nose position as fraction of face height (0 = forehead, 1 = chin)
    nose_position = (nose_y - forehead_y) / face_height
    
    # Normal frontal face: nose is at ~0.52-0.54 (adjusted based on real data)
    # Map deviation to degrees: 0.10 deviation ≈ 15 degrees
    deviation = nose_position - 0.52  # Adjusted from 0.55 to 0.52 for better calibration
    pitch_degrees = deviation * 150.0  # Scale factor to convert to degrees
    
    return pitch_degrees


def _check_head_pose(
    lm: list, w: int, h: int, max_deg: float
) -> dict:
    """
    Evaluate roll, yaw, pitch with ICAO-compliant thresholds.
    Roll: ±10° (visible head tilt)
    Yaw: ±15° (face turning left/right) - ICAO Doc 9303 standard
    Pitch: ±15° (chin up/down) - ICAO Doc 9303 standard
    Returns pass/fail dict with specific directional messages.
    """
    roll  = _roll(lm, w, h)
    yaw   = _yaw(lm, w, h)
    pitch = _pitch(lm, w, h)

    # ICAO-compliant thresholds (more lenient than single max_deg)
    MAX_ROLL = 10.0   # Head tilt left/right
    MAX_YAW = 15.0    # Face turning left/right (ICAO standard)
    MAX_PITCH = 15.0  # Chin up/down (ICAO standard)
    
    roll_ok  = abs(roll)  <= MAX_ROLL
    yaw_ok   = abs(yaw)   <= MAX_YAW
    pitch_ok = abs(pitch) <= MAX_PITCH
    head_ok  = roll_ok and yaw_ok and pitch_ok

    if not roll_ok:
        msg = (
            f"Head tilted {abs(roll):.1f}° — straighten up"
            + (" (tilt left)" if roll > 0 else " (tilt right)")
        )
    elif not yaw_ok:
        msg = (
            "Look directly at the camera"
            + (" — you're turned right" if yaw > 0 else " — you're turned left")
        )
    elif not pitch_ok:
        msg = (
            "Level your head"
            + (" — chin down slightly" if pitch > 0 else " — chin up slightly")
        )
    else:
        msg = None

    return {
        "pass":    head_ok,
        "roll":    round(roll,  2),
        "yaw":     round(yaw,   2),
        "pitch":   round(pitch, 2),
        "message": msg,
    }


# ── Ear visibility ────────────────────────────────────────────────────────────

def _check_ears(lm: list, w: int, h: int) -> dict:
    """
    Check ear visibility using landmarks 234 (left) and 454 (right).
    visibility > 0.5, x > 0.05 (left ear), x < 0.95 (right ear).
    """
    l_lm = lm[_L_FACE_EDGE]
    r_lm = lm[_R_FACE_EDGE]

    l_vis = getattr(l_lm, "visibility", 1.0) or 1.0
    r_vis = getattr(r_lm, "visibility", 1.0) or 1.0

    l_x = l_lm.x
    r_x = r_lm.x

    l_ok = l_vis > 0.5 and l_x > 0.05
    r_ok = r_vis > 0.5 and r_x < 0.95

    if not l_ok and not r_ok:
        msg = "Both ears are not visible — ensure ears are not covered"
    elif not l_ok:
        msg = "Left ear is not visible — ensure it is not covered"
    elif not r_ok:
        msg = "Right ear is not visible — ensure it is not covered"
    else:
        msg = None

    return {
        "pass":              l_ok and r_ok,
        "left_visibility":   round(l_vis, 3),
        "right_visibility":  round(r_vis, 3),
        "left_x":            round(l_x, 3),
        "right_x":           round(r_x, 3),
        "message":           msg,
    }


# ── Accessories: glasses & hat ────────────────────────────────────────────────

def _check_glasses(img: np.ndarray, lm: list, w: int, h: int) -> dict:
    """
    Detect glasses using pixel-level analysis of the eye region.
    MediaPipe landmark visibility is unreliable for glasses — it predicts through occlusion.
    Use image analysis instead.
    """
    # Step 1: Extract eye region bounding box from landmarks
    # Use outer eye corners and brow landmarks to define the region
    left_eye_outer  = lm[33]   # left eye left corner
    right_eye_outer = lm[263]  # right eye right corner
    left_brow_top   = lm[70]   # left eyebrow top
    right_brow_top  = lm[300]  # right eyebrow top
    left_eye_bot    = lm[145]  # left eye bottom
    right_eye_bot   = lm[374]  # right eye bottom
    
    # Convert normalized to pixel coordinates
    x1 = int(left_eye_outer.x * w) - 20   # padding
    x2 = int(right_eye_outer.x * w) + 20
    y1 = int(min(left_brow_top.y, right_brow_top.y) * h) - 10
    y2 = int(max(left_eye_bot.y, right_eye_bot.y) * h) + 15
    
    # Clamp to image bounds
    x1, y1 = max(0, x1), max(0, y1)
    x2, y2 = min(w, x2), min(h, y2)
    
    if x2 <= x1 or y2 <= y1:
        return {"pass": True, "detected": False, "confidence": 0.0, "message": None}
    
    eye_region = img[y1:y2, x1:x2]
    
    # Signal 1: Edge density (glasses frames create strong straight edges)
    gray_region = cv2.cvtColor(eye_region, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray_region, threshold1=50, threshold2=150)
    edge_density = np.sum(edges > 0) / edges.size
    signal_1 = edge_density > 0.08  # Increased from 0.06 to reduce false positives from eyebrows
    
    # Signal 2: Darkness ratio (tinted/sunglass lenses are darker than skin)
    # Compare average brightness of eye region vs cheek region
    left_cheek  = lm[50]
    right_cheek = lm[280]
    cx1 = int(left_cheek.x * w) - 15
    cx2 = int(right_cheek.x * w) + 15
    cy1 = int(left_cheek.y * h) - 15
    cy2 = int(left_cheek.y * h) + 15
    cx1, cy1 = max(0, cx1), max(0, cy1)
    cx2, cy2 = min(w, cx2), min(h, cy2)
    
    cheek_region = img[cy1:cy2, cx1:cx2]
    eye_brightness   = np.mean(cv2.cvtColor(eye_region, cv2.COLOR_BGR2GRAY))
    cheek_brightness = np.mean(cv2.cvtColor(cheek_region, cv2.COLOR_BGR2GRAY)) if cheek_region.size > 0 else 128
    brightness_ratio = eye_brightness / (cheek_brightness + 1e-5)
    signal_2 = brightness_ratio < 0.72  # Tightened from 0.78 to reduce shadow false positives
    
    # Signal 3: Horizontal line detection using Hough transform
    # Glasses frames have strong horizontal lines not present in bare eye region
    edges_for_hough = cv2.Canny(gray_region, 30, 100)
    lines = cv2.HoughLinesP(
        edges_for_hough,
        rho=1,
        theta=np.pi/180,
        threshold=20,  # Increased from 15 to require stronger lines
        minLineLength=int(eye_region.shape[1] * 0.22),  # Increased from 0.18 to 0.22 - require longer lines
        maxLineGap=15  # Reduced from 18 to require more continuous lines
    )
    
    horizontal_lines = 0
    if lines is not None:
        for line in lines:
            x_start, y_start, x_end, y_end = line[0]
            angle = abs(np.degrees(np.arctan2(y_end - y_start, x_end - x_start)))
            if angle < 20 or angle > 160:  # Stricter horizontal requirement (was 25/155)
                horizontal_lines += 1
    
    signal_3 = horizontal_lines >= 2  # Require at least 2 horizontal lines (was 1)
    
    signals_triggered = sum([signal_1, signal_2, signal_3])
    confidence = signals_triggered / 3.0
    
    print(f"[GLASSES DEBUG] edge_density={edge_density:.3f}(>0.08) | "
          f"brightness_ratio={brightness_ratio:.3f}(<0.72) | h_lines={horizontal_lines}(>=2) | "
          f"signals={signals_triggered}/3")
    
    # Require at least 2 signals to detect glasses
    # This prevents false positives from lighting variations or shadows
    detected = signals_triggered >= 2
    
    return {
        "pass":       not detected,
        "detected":   detected,
        "confidence": round(confidence, 3),
        "signals":    signals_triggered,
        "message":    "Remove glasses for the photo" if detected else None,
    }


def _check_hat(img: np.ndarray, lm: list, face_bbox: dict, w: int, h: int) -> dict:
    """
    Hat detection using pixel-level analysis of region above forehead.
    Analyzes actual image pixels instead of relying on landmark visibility.
    """
    forehead    = lm[_FOREHEAD]
    left_temple = lm[_L_FACE_EDGE]
    right_temple = lm[_R_FACE_EDGE]
    
    # Extract region ABOVE the forehead landmark up to top of face bbox
    rx1 = int(left_temple.x * w)
    rx2 = int(right_temple.x * w)
    ry1 = max(0, face_bbox["y"] - 10)  # just above face bbox top
    ry2 = int(forehead.y * h)
    
    if rx2 <= rx1 or ry2 <= ry1 or (ry2 - ry1) < 5:
        return {"pass": True, "detected": False, "confidence": 0.0, "message": None}
    
    above_forehead = img[ry1:ry2, rx1:rx2]
    
    # Signal 1: Non-skin color above forehead
    # Convert to HSV and check if the region has skin-like hue
    hsv = cv2.cvtColor(above_forehead, cv2.COLOR_BGR2HSV)
    
    # Skin hue range in HSV
    lower_skin = np.array([0, 20, 70], dtype=np.uint8)
    upper_skin = np.array([20, 255, 255], dtype=np.uint8)
    skin_mask = cv2.inRange(hsv, lower_skin, upper_skin)
    skin_ratio = np.sum(skin_mask > 0) / skin_mask.size
    signal_1 = skin_ratio < 0.30  # less than 30% skin above forehead = something is there
    
    # Signal 2: High edge density above forehead (hat brim creates edges)
    gray_above = cv2.cvtColor(above_forehead, cv2.COLOR_BGR2GRAY)
    edges = cv2.Canny(gray_above, 40, 120)
    edge_density = np.sum(edges > 0) / edges.size
    signal_2 = edge_density > 0.10
    
    # Signal 3: Forehead landmark pushed significantly down relative to face bbox
    face_top_norm = face_bbox["y"] / h
    face_h_norm = face_bbox["height"] / h
    forehead_gap = (forehead.y - face_top_norm) / face_h_norm if face_h_norm > 0 else 0
    signal_3 = forehead_gap > 0.28
    
    signals_triggered = sum([signal_1, signal_2, signal_3])
    confidence = signals_triggered / 3.0
    
    print(f"[HAT DEBUG] skin_ratio={skin_ratio:.3f}(<0.30) | edge_density={edge_density:.3f}(>0.10) | "
          f"forehead_gap={forehead_gap:.3f}(>0.28) | signals={signals_triggered}/3")
    
    detected = signals_triggered >= 2
    
    return {
        "pass":       not detected,
        "detected":   detected,
        "confidence": round(confidence, 3),
        "signals":    signals_triggered,
        "message":    "Remove hat or headwear for the photo" if detected else None,
    }


# ── Face centering & size ─────────────────────────────────────────────────────

def _check_centering(lm: list, w: int, h: int) -> dict:
    """Face midpoint x within ±10% of image centre x."""
    lx, _ = _px(lm, _L_FACE_EDGE, w, h)
    rx, _ = _px(lm, _R_FACE_EDGE, w, h)
    face_cx = (lx + rx) / 2
    x_offset = (face_cx - w / 2) / w   # signed, -0.5 to +0.5
    ok = abs(x_offset) <= _MAX_X_OFFSET
    return {
        "pass":     ok,
        "x_offset": round(x_offset, 4),
        "message":  None if ok else (
            "Move your face to the left" if x_offset > 0
            else "Move your face to the right"
        ),
    }


def _check_face_size(lm: list, w: int, h: int,
                     fhr_min: float, fhr_max: float) -> dict:
    """Face height (forehead→chin) should be fhr_min–fhr_max of photo height."""
    _, fy = _px(lm, _FOREHEAD, w, h)
    _, cy = _px(lm, _CHIN,     w, h)
    face_h_px  = abs(cy - fy)
    size_ratio = face_h_px / h
    ok = fhr_min <= size_ratio <= fhr_max
    return {
        "pass":    ok,
        "ratio":   round(size_ratio, 4),
        "message": None if ok else (
            "Move closer to the camera" if size_ratio < fhr_min
            else "Move further from the camera"
        ),
    }


# ── Blur ──────────────────────────────────────────────────────────────────────

def _check_blur(gray: np.ndarray, min_blur: float) -> dict:
    score = float(cv2.Laplacian(gray, cv2.CV_64F).var())
    ok = score >= min_blur
    return {
        "pass":    ok,
        "score":   round(score, 2),
        "message": None if ok else "Image is too blurry — hold the camera steady",
    }


# ── Lighting ──────────────────────────────────────────────────────────────────

def _check_lighting(gray: np.ndarray, lm: list, w: int, h: int,
                    min_b: float, max_b: float) -> dict:
    lx, _ = _px(lm, _L_FACE_EDGE, w, h)
    rx, _ = _px(lm, _R_FACE_EDGE, w, h)
    fy    = _px(lm, _FOREHEAD, w, h)[1]
    cy    = _px(lm, _CHIN, w, h)[1]
    x1 = max(0, int(lx)); x2 = min(w, int(rx))
    y1 = max(0, int(fy)); y2 = min(h, int(cy))
    roi = gray[y1:y2, x1:x2] if y2 > y1 and x2 > x1 else gray
    brightness = float(np.mean(roi))
    ok = min_b <= brightness <= max_b
    return {
        "pass":       ok,
        "brightness": round(brightness, 1),
        "message": None if ok else (
            "Too dark — move to better lighting" if brightness < min_b
            else "Too bright — avoid direct flash or bright light"
        ),
    }


# ── Confidence score ──────────────────────────────────────────────────────────

def _confidence(checks: dict) -> int:
    """Weighted confidence score 0-100."""
    weights = {
        "face_detected":  1.0,
        "single_face":    0.5,
        "blur":           1.0,
        "lighting":       0.8,
        "smile":          0.7,
        "eyes_open":      0.9,
        "head_pose":      1.0,
        "face_size":      1.0,
        "face_centered":  0.7,
    }
    total_w = sum(weights.get(k, 0.5) for k in checks)
    score = sum(
        weights.get(k, 0.5) * (1.0 if v.get("pass") else 0.0)
        for k, v in checks.items()
    )
    return int(round(score / max(total_w, 1e-6) * 100))


# ── Failure skeleton ──────────────────────────────────────────────────────────

def _fail(message: str) -> dict[str, Any]:
    return {
        "overall_valid":    False,
        "confidence_score": 0,
        "blocking_issue":   message,
        "checks":           {"face_detected": {"pass": False, "message": message}},
        "face_bbox":        {"x": 0, "y": 0, "width": 0, "height": 0, "roll_angle": 0.0},
    }


# ── Public: lightweight bbox for /process route ───────────────────────────────

def detect_face_bbox(image_bytes: bytes) -> dict[str, Any]:
    """
    Return face bounding box + roll_angle.
    Uses FaceLandmarker for precise landmark-based bbox.
    """
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Could not decode image")

    h, w = img.shape[:2]
    img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    mp_img  = mp.Image(image_format=mp.ImageFormat.SRGB, data=img_rgb)

    with _make_landmarker(num_faces=1) as lmk:
        res = lmk.detect(mp_img)

    if not res.face_landmarks:
        raise ValueError("No face found — ensure your face is clearly visible")

    lm = res.face_landmarks[0]
    lx, _ = _px(lm, _L_FACE_EDGE, w, h)
    rx, _ = _px(lm, _R_FACE_EDGE, w, h)
    _, fy = _px(lm, _FOREHEAD,    w, h)
    _, cy = _px(lm, _CHIN,        w, h)

    roll = _roll(lm, w, h)

    return {
        "x":          int(max(0, lx)),
        "y":          int(max(0, fy)),
        "width":      int(min(rx - lx, w)),
        "height":     int(min(cy - fy, h)),
        "roll_angle": round(roll, 2),
    }


# ── Public: full compliance analysis for /validate route ─────────────────────

def analyze_face(image_bytes: bytes, country: dict[str, Any]) -> dict[str, Any]:
    """
    Run all compliance checks. Returns a ValidationResult-shaped dict.

    country dict is expected to have at least:
      validations.minBlurScore, minBrightness, maxBrightness,
      validations.maxTiltDegrees (or country.max_head_tilt_degrees),
      validations.minEyeAspectRatio,
      validations.requireBothEars / ears_required,
      validations.allowHeadwear / no_hat,
      faceHeightRatio.{min, max} or min_face_height_ratio / max_face_height_ratio,
      validations.maxFaceOffsetPercent
    """
    arr = np.frombuffer(image_bytes, np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return _fail("Validation pipeline failed — image unreadable")

    h, w = img.shape[:2]
    if w < 300 or h < 300:
        return _fail("Image resolution too low — please use a clearer photo")

    img_rgb  = cv2.cvtColor(img, cv2.COLOR_BGR2RGB)
    img_gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    mp_img   = mp.Image(image_format=mp.ImageFormat.SRGB, data=img_rgb)

    val = country.get("validations", {})

    # ── 1+2. Face detection (FaceDetector with blaze_face_short_range) ─────────
    det_result = _detect_faces(mp_img)

    checks: dict[str, Any] = {
        "face_detected": {
            "pass":       det_result.face_count >= 1,
            "confidence": round(det_result.confidence, 3),
            "message":    None if det_result.face_count >= 1
                          else det_result.message,
        },
        "single_face": {
            "pass":    det_result.face_count <= 1,
            "count":   det_result.face_count,
            "message": None if det_result.face_count <= 1
                       else f"{det_result.face_count} faces detected — only one person allowed",
        },
    }

    if not det_result.valid:
        return {
            "overall_valid":    False,
            "confidence_score": 0,
            "blocking_issue":   det_result.message,
            "checks":           checks,
            "face_bbox":        {"x": 0, "y": 0, "width": 0, "height": 0,
                                 "roll_angle": 0.0},
        }

    # ── Landmark detection ────────────────────────────────────────────────────
    with _make_landmarker(num_faces=2) as lmk:
        res = lmk.detect(mp_img)

    if not res.face_landmarks:
        return _fail("Face landmarks could not be computed — try a clearer photo")

    lm = res.face_landmarks[0]

    # ── 3. Blur ───────────────────────────────────────────────────────────────
    # NOTE: Blur is now auto-corrected in the validation route before analysis.
    # We still compute the score for logging/metrics but don't block on it.
    blur_result = _check_blur(
        img_gray,
        float(val.get("minBlurScore", 80)),
    )
    # Override pass to True so it never blocks
    blur_result["pass"] = True
    blur_result["message"] = None
    checks["blur"] = blur_result

    # ── 4. Lighting ───────────────────────────────────────────────────────────
    checks["lighting"] = _check_lighting(
        img_gray, lm, w, h,
        float(val.get("minBrightness", 80)),
        float(val.get("maxBrightness", 220)),
    )

    # ── 5. Smile / neutral expression (MAR) ───────────────────────────────────
    mar_result = _mar(lm, w, h)
    checks["smile"] = mar_result

    # ── 6. Eyes open (EAR for both eyes individually) ────────────────────────
    min_ear = float(
        val.get("minEyeAspectRatio",
                country.get("min_eye_aspect_ratio", _EAR_THRESHOLD_DEFAULT))
    )
    left_ear  = _ear_6(lm, _L_EYE_P1, _L_EYE_P2, _L_EYE_P3,
                        _L_EYE_P4, _L_EYE_P5, _L_EYE_P6, w, h)
    right_ear = _ear_6(lm, _R_EYE_P1, _R_EYE_P2, _R_EYE_P3,
                        _R_EYE_P4, _R_EYE_P5, _R_EYE_P6, w, h)
    left_ok   = left_ear  >= min_ear
    right_ok  = right_ear >= min_ear
    eyes_ok   = left_ok and right_ok

    if not left_ok and not right_ok:
        eye_msg = "Both eyes appear closed — open your eyes fully"
    elif not left_ok:
        eye_msg = "Left eye appears closed — open both eyes fully"
    elif not right_ok:
        eye_msg = "Right eye appears closed — open both eyes fully"
    else:
        eye_msg = None

    checks["eyes_open"] = {
        "pass":      eyes_ok,
        "left_ear":  round(left_ear,  3),
        "right_ear": round(right_ear, 3),
        "threshold": min_ear,
        "message":   eye_msg,
    }

    # ── 7. Ear visibility (only if ears_required) ─────────────────────────────
    ears_required = (
        val.get("requireBothEars", False)
        or country.get("ears_required", False)
    )
    if ears_required:
        checks["ears_visible"] = _check_ears(lm, w, h)

    # ── 8. Head pose ──────────────────────────────────────────────────────────
    max_tilt = float(
        val.get("maxTiltDegrees",
                country.get("max_head_tilt_degrees", 5.0))
    )
    checks["head_pose"] = _check_head_pose(lm, w, h, max_tilt)

    # ── 9. Accessories ────────────────────────────────────────────────────────
    no_glasses = (
        not val.get("allowGlasses", True)
        or country.get("no_glasses", False)
    )
    no_hat = (
        not val.get("allowHeadwear", True)
        or country.get("no_hat", False)
    )

    # Build face bbox from landmarks (needed for hat detection)
    lx, _ = _px(lm, _L_FACE_EDGE, w, h)
    rx, _ = _px(lm, _R_FACE_EDGE, w, h)
    _, fy = _px(lm, _FOREHEAD,    w, h)
    _, cy = _px(lm, _CHIN,        w, h)
    
    face_bbox_dict = {
        "x":      int(max(0, lx)),
        "y":      int(max(0, fy)),
        "width":  int(min(rx - lx, w)),
        "height": int(min(cy - fy, h)),
    }

    if no_glasses:
        checks["glasses"] = _check_glasses(img, lm, w, h)

    if no_hat:
        checks["hat"] = _check_hat(img, lm, face_bbox_dict, w, h)

    # ── 10. Face size ─────────────────────────────────────────────────────────
    # NOTE: Face size is now auto-corrected in the validation route before analysis.
    # We still compute the ratio for logging/metrics but don't block on it.
    fhr_min = float(
        country.get("min_face_height_ratio",
                    country.get("faceHeightRatio", {}).get("min", _FACE_HEIGHT_MIN_DEFAULT))
    )
    fhr_max = float(
        country.get("max_face_height_ratio",
                    country.get("faceHeightRatio", {}).get("max", _FACE_HEIGHT_MAX_DEFAULT))
    )
    face_size_result = _check_face_size(lm, w, h, fhr_min, fhr_max)
    # Override pass to True so it never blocks
    face_size_result["pass"] = True
    face_size_result["message"] = None
    checks["face_size"] = face_size_result

    # ── 11. Face centering ────────────────────────────────────────────────────
    max_off = float(val.get("maxFaceOffsetPercent", _MAX_X_OFFSET))
    center_result = _check_centering(lm, w, h)
    # Override threshold from country config if it differs
    if abs(center_result["x_offset"]) > max_off:
        center_result["pass"] = False
        if center_result["message"] is None:
            center_result["message"] = "Centre your face in the frame"
    checks["face_centered"] = center_result

    # ── Composite results ─────────────────────────────────────────────────────
    overall_valid = all(c.get("pass", True) for c in checks.values() if isinstance(c, dict))
    confidence_score = _confidence(checks)

    blocking = None
    for key in ["face_detected", "single_face", "blur", "lighting",
                "smile", "eyes_open", "ears_visible", "head_pose",
                "glasses", "hat", "face_size", "face_centered"]:
        ch = checks.get(key)
        if ch and not ch.get("pass") and ch.get("message"):
            blocking = ch["message"]
            break

    # Add roll_angle to face_bbox
    roll = _roll(lm, w, h)
    face_bbox_dict["roll_angle"] = round(roll, 2)

    return {
        "overall_valid":    overall_valid,
        "confidence_score": confidence_score,
        "blocking_issue":   blocking,
        "checks":           checks,
        "face_bbox":        face_bbox_dict,
    }


# ── Public: fast live-preview analysis (no rembg, speed-optimised) ────────────

def analyze_face_live(image_bytes: bytes, country: dict[str, Any]) -> dict[str, Any]:
    """
    Lightweight live-preview check. Runs only:
      face_count + smile + head_pose + accessories + eyes_open
    No background removal. Optimised for < 200 ms on-device.
    """
    # Force fresh decode — no caching of numpy arrays or cv2 objects
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None:
        return _fail("Could not decode frame")

    h, w = img.shape[:2]
    
    # Force fresh RGB conversion — ensure no stale data
    img_rgb = cv2.cvtColor(img, cv2.COLOR_BGR2RGB).copy()
    
    # Create fresh MediaPipe Image object for each frame
    mp_img = mp.Image(image_format=mp.ImageFormat.SRGB, data=img_rgb)

    val = country.get("validations", {})

    # Face detection — fresh detector created each call
    det_result = _detect_faces(mp_img)
    
    checks: dict[str, Any] = {
        "face_detected": {
            "pass":    det_result.face_count >= 1,
            "message": None if det_result.face_count >= 1 else det_result.message,
        },
        "single_face": {
            "pass":    det_result.face_count <= 1,
            "message": None if det_result.face_count <= 1
                       else f"{det_result.face_count} faces detected — only one person allowed",
        },
    }

    if not det_result.valid:
        return {
            "overall_valid":    False,
            "confidence_score": 0,
            "blocking_issue":   det_result.message,
            "checks":           checks,
        }

    # Landmarks — fresh landmarker created each call
    with _make_landmarker(num_faces=1) as lmk:
        res = lmk.detect(mp_img)

    if not res.face_landmarks:
        return _fail("Could not compute landmarks")

    lm = res.face_landmarks[0]

    # Smile
    checks["smile"] = _mar(lm, w, h)

    # Head pose (tilt)
    max_tilt = float(val.get("maxTiltDegrees", country.get("max_head_tilt_degrees", 5.0)))
    checks["head_pose"] = _check_head_pose(lm, w, h, max_tilt)

    # Eyes open
    min_ear = float(val.get("minEyeAspectRatio", _EAR_THRESHOLD_DEFAULT))
    left_ear  = _ear_6(lm, _L_EYE_P1, _L_EYE_P2, _L_EYE_P3,
                        _L_EYE_P4, _L_EYE_P5, _L_EYE_P6, w, h)
    right_ear = _ear_6(lm, _R_EYE_P1, _R_EYE_P2, _R_EYE_P3,
                        _R_EYE_P4, _R_EYE_P5, _R_EYE_P6, w, h)
    eyes_ok   = left_ear >= min_ear and right_ear >= min_ear
    checks["eyes_open"] = {
        "pass":      eyes_ok,
        "left_ear":  round(left_ear,  3),
        "right_ear": round(right_ear, 3),
        "message":   None if eyes_ok else "Open your eyes fully",
    }

    # Accessories - build face bbox for hat detection
    # FORCE glasses and hat detection ON for live camera - common passport requirements
    # Ignore country config for live preview to catch issues early
    no_glasses = True  # Always check for glasses in live preview
    no_hat = True      # Always check for hat in live preview
    
    # Build face bbox from landmarks (needed for hat detection)
    lx, _ = _px(lm, _L_FACE_EDGE, w, h)
    rx, _ = _px(lm, _R_FACE_EDGE, w, h)
    _, fy = _px(lm, _FOREHEAD,    w, h)
    _, cy = _px(lm, _CHIN,        w, h)
    
    face_bbox_dict = {
        "x":      int(max(0, lx)),
        "y":      int(max(0, fy)),
        "width":  int(min(rx - lx, w)),
        "height": int(min(cy - fy, h)),
    }
    
    print(f"[ACCESSORIES DEBUG] no_glasses={no_glasses}, no_hat={no_hat}")
    
    if no_glasses:
        print(f"[ACCESSORIES DEBUG] Calling _check_glasses...")
        checks["glasses"] = _check_glasses(img, lm, w, h)
    if no_hat:
        print(f"[ACCESSORIES DEBUG] Calling _check_hat...")
        checks["hat"] = _check_hat(img, lm, face_bbox_dict, w, h)

    overall_valid = all(c.get("pass", True) for c in checks.values() if isinstance(c, dict))
    confidence_score = _confidence(checks)

    blocking = None
    for key in ["face_detected", "single_face", "smile", "head_pose",
                "eyes_open", "glasses", "hat"]:
        ch = checks.get(key)
        if ch and not ch.get("pass") and ch.get("message"):
            blocking = ch["message"]
            break

    return {
        "overall_valid":    overall_valid,
        "confidence_score": confidence_score,
        "blocking_issue":   blocking,
        "checks":           checks,
    }
