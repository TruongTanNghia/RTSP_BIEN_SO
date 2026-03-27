"""
FastAPI Backend for License Plate Detection & OCR
Provides WebSocket for real-time video streaming and REST APIs for camera management.
"""

import asyncio
import base64
import json
import cv2
import time
import traceback
import numpy as np
from datetime import datetime
from typing import Dict, List, Optional
from contextlib import asynccontextmanager

from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel

from stream_manager import StreamManager
from lp_service import LicensePlateService


# ─── Global State ───────────────────────────────────────────────────────────

stream_manager = StreamManager()
lp_service: Optional[LicensePlateService] = None
detection_history: List[dict] = []
MAX_HISTORY = 500


# ─── Lifespan ───────────────────────────────────────────────────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    global lp_service
    print("Starting License Plate Detection Server...")
    lp_service = LicensePlateService()
    print("ALPR models loaded successfully!")
    yield
    print("🛑 Shutting down...")
    for cam_id in list(stream_manager.streams.keys()):
        stream_manager.stop_stream(cam_id)


# ─── FastAPI App ────────────────────────────────────────────────────────────

app = FastAPI(
    title="Vietnam License Plate Detection API",
    description="Real-time license plate detection and OCR from RTSP cameras",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# ─── Pydantic Models ───────────────────────────────────────────────────────

class CameraCreate(BaseModel):
    name: str
    rtsp_url: str


class CameraResponse(BaseModel):
    id: str
    name: str
    rtsp_url: str
    status: str
    created_at: str
    error_msg: str = ""


# ─── REST Endpoints ────────────────────────────────────────────────────────

@app.get("/")
async def root():
    return {"message": "Vietnam License Plate Detection API", "status": "running"}


@app.post("/api/cameras", response_model=CameraResponse)
async def add_camera(camera: CameraCreate):
    """Add a new RTSP camera."""
    cam = stream_manager.add_camera(camera.name, camera.rtsp_url)
    return CameraResponse(
        id=cam.id, name=cam.name, rtsp_url=cam.rtsp_url,
        status=cam.status, created_at=cam.created_at
    )


@app.get("/api/cameras", response_model=List[CameraResponse])
async def get_cameras():
    """Get all cameras."""
    cameras = stream_manager.get_cameras()
    return [
        CameraResponse(
            id=c.id, name=c.name, rtsp_url=c.rtsp_url,
            status=c.status, created_at=c.created_at, error_msg=c.error_msg
        )
        for c in cameras
    ]


@app.delete("/api/cameras/{camera_id}")
async def delete_camera(camera_id: str):
    """Delete a camera."""
    success = stream_manager.remove_camera(camera_id)
    if not success:
        raise HTTPException(status_code=404, detail="Camera not found")
    return {"message": "Camera deleted", "id": camera_id}


@app.post("/api/cameras/{camera_id}/start")
async def start_camera(camera_id: str):
    """Start streaming from a camera."""
    camera = stream_manager.get_camera(camera_id)
    if not camera:
        raise HTTPException(status_code=404, detail="Camera not found")

    success = stream_manager.start_stream(camera_id)
    if not success:
        raise HTTPException(
            status_code=400,
            detail=f"Failed to connect to RTSP stream: {camera.rtsp_url}"
        )
    return {"message": "Stream started", "id": camera_id}


@app.post("/api/cameras/{camera_id}/stop")
async def stop_camera(camera_id: str):
    """Stop streaming from a camera."""
    stream_manager.stop_stream(camera_id)
    return {"message": "Stream stopped", "id": camera_id}


@app.get("/api/detections")
async def get_detections(limit: int = 50):
    """Get detection history."""
    return detection_history[-limit:]


@app.delete("/api/detections")
async def clear_detections():
    """Clear detection history."""
    global detection_history
    detection_history = []
    return {"message": "History cleared"}


# ─── WebSocket Endpoint ────────────────────────────────────────────────────

@app.websocket("/ws/camera/{camera_id}")
async def websocket_camera(websocket: WebSocket, camera_id: str):
    """
    WebSocket endpoint for real-time camera feed with LP detection.
    Sends JSON messages with base64-encoded annotated frames and detection data.
    """
    await websocket.accept()

    camera = stream_manager.get_camera(camera_id)
    if not camera:
        await websocket.send_json({"error": "Camera not found"})
        await websocket.close()
        return

    # Auto-start stream if not running
    if camera.status != "running":
        success = stream_manager.start_stream(camera_id)
        if not success:
            await websocket.send_json({"error": "Failed to connect to RTSP stream"})
            await websocket.close()
            return

    print(f"[WS] Client connected to camera {camera_id}")

    try:
        while True:
            frame = stream_manager.get_frame(camera_id)
            if frame is None:
                await asyncio.sleep(0.1)
                continue

            detections = []
            annotated = frame

            if lp_service is not None:
                try:
                    # process_frame returns only NEW finalized plates
                    annotated, detections = lp_service.process_frame(frame, camera_id=camera_id)

                    # Save finalized plates to history
                    for det in detections:
                        if det["plate_text"]:
                            entry = {
                                "id": len(detection_history) + 1,
                                "camera_id": camera_id,
                                "camera_name": camera.name,
                                "plate_text": det["plate_text"],
                                "confidence": round(det["confidence"], 3),
                                "bbox": det["bbox"],
                                "timestamp": datetime.now().isoformat()
                            }
                            detection_history.append(entry)
                            if len(detection_history) > MAX_HISTORY:
                                detection_history.pop(0)
                except Exception as det_err:
                    print(f"[WS] Detection error: {det_err}")
                    traceback.print_exc()
                    annotated = frame

            # Encode frame to JPEG base64
            _, buffer = cv2.imencode('.jpg', annotated, [cv2.IMWRITE_JPEG_QUALITY, 75])
            frame_b64 = base64.b64encode(buffer).decode('utf-8')

            # Send to client
            message = {
                "type": "frame",
                "frame": frame_b64,
                "detections": detections,
                "fps": round(stream_manager.get_stream_fps(camera_id), 1),
                "timestamp": datetime.now().isoformat()
            }
            await websocket.send_json(message)

            # ~12 FPS to browser
            await asyncio.sleep(0.083)

    except WebSocketDisconnect:
        print(f"[WS] Client disconnected from camera {camera_id}")
    except Exception as e:
        print(f"[WS] Error: {e}")
        try:
            await websocket.send_json({"error": str(e)})
        except:
            pass


# ─── Entry Point ────────────────────────────────────────────────────────────

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)
