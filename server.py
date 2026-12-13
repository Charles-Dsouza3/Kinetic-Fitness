import io
import os
from contextlib import asynccontextmanager
from pathlib import Path
from threading import Lock

from journal import router
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
import mediapipe as mp
import numpy as np
from fastapi import FastAPI, HTTPException, Request
from PIL import Image, UnidentifiedImageError
from starlette.concurrency import run_in_threadpool
from starlette.staticfiles import StaticFiles

ROOT = Path(__file__).resolve().parent
DIST = ROOT / 'web' / 'dist'
MAX_BYTES = 320_000
MAX_PIXELS = 640 * 640
guard = Lock()


@asynccontextmanager
async def lifespan(app):
    with mp.solutions.pose.Pose(static_image_mode=True, model_complexity=1,
                                min_detection_confidence=.55) as pose:
        app.state.pose = pose
        yield


app = FastAPI(lifespan=lifespan, docs_url=None, redoc_url=None, openapi_url=None)


app.include_router(router)


@app.exception_handler(RequestValidationError)
async def invalid_input(request, exc):
    return JSONResponse({"detail": "Check the fields and try again."}, status_code=422)


@app.middleware("http")
async def protect_history(request, call_next):
    if request.url.path.startswith("/api/journal"):
        size = request.headers.get("content-length", "0")
        if not size.isdigit() or len(size)>7 or int(size) > 512000:
            return JSONResponse({"detail": "Request too large."}, status_code=413)
    response = await call_next(request)
    if request.url.path.startswith("/api/journal"):
        response.headers["Cache-Control"] = "private, no-store"
    return response


@app.get('/api/health')
def health():
    return {'status': 'ok', 'engine': 'MediaPipe Pose'}


def infer(payload):
    try:
        with Image.open(io.BytesIO(payload), formats=['JPEG']) as image:
            if image.width * image.height > MAX_PIXELS:
                raise HTTPException(413, 'Image dimensions are too large.')
            pixels = np.asarray(image.convert('RGB'))
    except (UnidentifiedImageError, OSError, Image.DecompressionBombError) as exc:
        raise HTTPException(400, 'Invalid JPEG frame.') from exc
    if not guard.acquire(blocking=False):
        raise HTTPException(429, 'Pose engine is busy. Retry with a fresh frame.')
    try:
        result = app.state.pose.process(pixels)
    finally:
        guard.release()
    if not result.pose_landmarks or not result.pose_world_landmarks:
        return {'image': [], 'world': []}
    return {
        key: [[round(p.x, 5), round(p.y, 5), round(p.z, 5), round(p.visibility, 3)]
              for p in landmarks.landmark]
        for key, landmarks in [('image', result.pose_landmarks), ('world', result.pose_world_landmarks)]
    }


@app.post('/api/pose')
async def estimate(request: Request):
    if request.headers.get('content-type') != 'image/jpeg':
        raise HTTPException(415, 'Send an image/jpeg frame.')
    payload = bytearray()
    async for chunk in request.stream():
        if len(payload) + len(chunk) > MAX_BYTES:
            raise HTTPException(413, 'Frame is too large.')
        payload.extend(chunk)
    return await run_in_threadpool(infer, payload)


if DIST.is_dir() and not os.getenv('KINETIC_API_ONLY'):
    app.mount('/', StaticFiles(directory=DIST, html=True), name='site')
