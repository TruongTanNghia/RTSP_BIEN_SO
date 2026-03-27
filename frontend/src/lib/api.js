/**
 * API client for the FastAPI backend
 */

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
const WS_BASE = process.env.NEXT_PUBLIC_WS_URL || "ws://localhost:8000";

// ─── REST API ────────────────────────────────────────────────────────

export async function fetchCameras() {
  const res = await fetch(`${API_BASE}/api/cameras`);
  if (!res.ok) throw new Error("Failed to fetch cameras");
  return res.json();
}

export async function addCamera(name, rtspUrl) {
  const res = await fetch(`${API_BASE}/api/cameras`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, rtsp_url: rtspUrl }),
  });
  if (!res.ok) throw new Error("Failed to add camera");
  return res.json();
}

export async function deleteCamera(cameraId) {
  const res = await fetch(`${API_BASE}/api/cameras/${cameraId}`, {
    method: "DELETE",
  });
  if (!res.ok) throw new Error("Failed to delete camera");
  return res.json();
}

export async function startCamera(cameraId) {
  const res = await fetch(`${API_BASE}/api/cameras/${cameraId}/start`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to start camera");
  return res.json();
}

export async function stopCamera(cameraId) {
  const res = await fetch(`${API_BASE}/api/cameras/${cameraId}/stop`, {
    method: "POST",
  });
  if (!res.ok) throw new Error("Failed to stop camera");
  return res.json();
}

export async function fetchDetections(limit = 50) {
  const res = await fetch(`${API_BASE}/api/detections?limit=${limit}`);
  if (!res.ok) throw new Error("Failed to fetch detections");
  return res.json();
}

export async function clearDetections() {
  const res = await fetch(`${API_BASE}/api/detections`, { method: "DELETE" });
  if (!res.ok) throw new Error("Failed to clear detections");
  return res.json();
}

// ─── WebSocket ───────────────────────────────────────────────────────

export function connectCameraWS(cameraId, onMessage, onError, onClose) {
  const ws = new WebSocket(`${WS_BASE}/ws/camera/${cameraId}`);

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onMessage(data);
    } catch (e) {
      console.error("WS parse error:", e);
    }
  };

  ws.onerror = (event) => {
    console.error("WS error:", event);
    if (onError) onError(event);
  };

  ws.onclose = (event) => {
    console.log("WS closed:", event.code);
    if (onClose) onClose(event);
  };

  return ws;
}
