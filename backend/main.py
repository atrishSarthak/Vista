import logging
import threading
import uuid

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from routes import validate, process, print_layout

# ── Logging setup ─────────────────────────────────────────────────────────────
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s request_id=%(request_id)s %(message)s"
    if False  # custom format used via filter below
    else "%(asctime)s [%(levelname)s] %(name)s %(message)s",
    datefmt="%Y-%m-%dT%H:%M:%S",
)
logger = logging.getLogger("visasnap")


# ── App factory ───────────────────────────────────────────────────────────────
app = FastAPI(
    title="VisaSnap AI Backend",
    description="Passport photo validation, processing, and print layout generation.",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


# ── Request ID middleware ─────────────────────────────────────────────────────

@app.middleware("http")
async def request_id_middleware(request: Request, call_next):
    """
    Attach a UUID request ID to every inbound request.
    Adds X-Request-ID to the response headers and logs the request summary.
    """
    request_id = request.headers.get("X-Request-ID") or str(uuid.uuid4())
    request.state.request_id = request_id

    logger.info(
        "→ %s %s  request_id=%s",
        request.method,
        request.url.path,
        request_id,
    )

    response = await call_next(request)
    response.headers["X-Request-ID"] = request_id

    logger.info(
        "← %s %s  status=%s  request_id=%s",
        request.method,
        request.url.path,
        response.status_code,
        request_id,
    )
    return response


# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(validate.router)
app.include_router(process.router)
app.include_router(print_layout.router)


# ── Model warm-up ─────────────────────────────────────────────────────────────

def _warm_models() -> None:
    """
    Pre-load heavy models in a background thread so the first real request
    doesn't block. The u2net model (~170 MB) is downloaded once into
    ~/.cache/rembg/ and reused on every subsequent start.
    """
    try:
        from services.background import _get_session
        _get_session()
        logger.info("[startup] u2net model ready")
    except Exception as exc:
        logger.warning("[startup] Model warm-up failed (non-fatal): %s", exc)


@app.on_event("startup")
async def startup_event() -> None:
    threading.Thread(target=_warm_models, daemon=True).start()


# ── Health check ──────────────────────────────────────────────────────────────

@app.get("/health")
async def health():
    return {"status": "ok", "service": "visasnap-backend"}
