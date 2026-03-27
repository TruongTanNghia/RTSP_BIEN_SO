"""
RTSP Stream Manager
Manages multiple camera RTSP connections with background frame reading.
"""

import cv2
import threading
import time
import numpy as np
from typing import Dict, Optional
from dataclasses import dataclass, field
from datetime import datetime


@dataclass
class CameraInfo:
    id: str
    name: str
    rtsp_url: str
    status: str = "stopped"  # stopped, running, error
    created_at: str = ""
    error_msg: str = ""


class StreamReader:
    """Background thread that continuously reads frames from an RTSP stream."""

    def __init__(self, camera_id: str, rtsp_url: str):
        self.camera_id = camera_id
        self.rtsp_url = rtsp_url
        self.cap: Optional[cv2.VideoCapture] = None
        self.frame: Optional[np.ndarray] = None
        self.lock = threading.Lock()
        self.running = False
        self.thread: Optional[threading.Thread] = None
        self.fps = 0
        self.frame_count = 0
        self.last_fps_time = time.time()

    def start(self) -> bool:
        """Start reading from RTSP stream."""
        try:
            self.cap = cv2.VideoCapture(self.rtsp_url)
            if not self.cap.isOpened():
                return False

            self.running = True
            self.thread = threading.Thread(target=self._read_loop, daemon=True)
            self.thread.start()
            return True
        except Exception as e:
            print(f"[StreamReader] Error starting stream {self.camera_id}: {e}")
            return False

    def _read_loop(self):
        """Background loop to continuously read frames."""
        while self.running:
            try:
                if self.cap is None or not self.cap.isOpened():
                    self.running = False
                    break

                ret, frame = self.cap.read()
                if not ret:
                    # Try to reconnect
                    time.sleep(1)
                    self.cap.release()
                    self.cap = cv2.VideoCapture(self.rtsp_url)
                    continue

                with self.lock:
                    self.frame = frame

                # Calculate FPS
                self.frame_count += 1
                now = time.time()
                elapsed = now - self.last_fps_time
                if elapsed >= 1.0:
                    self.fps = self.frame_count / elapsed
                    self.frame_count = 0
                    self.last_fps_time = now

            except Exception as e:
                print(f"[StreamReader] Error reading frame: {e}")
                time.sleep(0.1)

    def get_frame(self) -> Optional[np.ndarray]:
        """Get the latest frame."""
        with self.lock:
            return self.frame.copy() if self.frame is not None else None

    def stop(self):
        """Stop reading from stream."""
        self.running = False
        if self.thread:
            self.thread.join(timeout=5)
        if self.cap:
            self.cap.release()
        self.frame = None

    def is_running(self) -> bool:
        return self.running


class StreamManager:
    """Manages multiple camera streams."""

    def __init__(self):
        self.cameras: Dict[str, CameraInfo] = {}
        self.streams: Dict[str, StreamReader] = {}
        self._counter = 0

    def add_camera(self, name: str, rtsp_url: str) -> CameraInfo:
        """Add a new camera."""
        self._counter += 1
        camera_id = f"cam_{self._counter}"
        camera = CameraInfo(
            id=camera_id,
            name=name,
            rtsp_url=rtsp_url,
            created_at=datetime.now().isoformat()
        )
        self.cameras[camera_id] = camera
        return camera

    def remove_camera(self, camera_id: str) -> bool:
        """Remove a camera and stop its stream."""
        if camera_id in self.streams:
            self.stop_stream(camera_id)
        if camera_id in self.cameras:
            del self.cameras[camera_id]
            return True
        return False

    def get_cameras(self) -> list:
        """Get all cameras."""
        return list(self.cameras.values())

    def get_camera(self, camera_id: str) -> Optional[CameraInfo]:
        """Get camera by ID."""
        return self.cameras.get(camera_id)

    def start_stream(self, camera_id: str) -> bool:
        """Start streaming from a camera."""
        camera = self.cameras.get(camera_id)
        if not camera:
            return False

        if camera_id in self.streams and self.streams[camera_id].is_running():
            return True  # Already running

        reader = StreamReader(camera_id, camera.rtsp_url)
        success = reader.start()
        if success:
            self.streams[camera_id] = reader
            camera.status = "running"
            camera.error_msg = ""
        else:
            camera.status = "error"
            camera.error_msg = "Failed to connect to RTSP stream"
        return success

    def stop_stream(self, camera_id: str) -> bool:
        """Stop streaming from a camera."""
        if camera_id in self.streams:
            self.streams[camera_id].stop()
            del self.streams[camera_id]
        camera = self.cameras.get(camera_id)
        if camera:
            camera.status = "stopped"
        return True

    def get_frame(self, camera_id: str) -> Optional[np.ndarray]:
        """Get latest frame from a camera stream."""
        reader = self.streams.get(camera_id)
        if reader and reader.is_running():
            return reader.get_frame()
        return None

    def get_stream_fps(self, camera_id: str) -> float:
        """Get FPS of a camera stream."""
        reader = self.streams.get(camera_id)
        if reader:
            return reader.fps
        return 0
