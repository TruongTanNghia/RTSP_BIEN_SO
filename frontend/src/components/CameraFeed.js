"use client";

import { useRef, useEffect, useState } from "react";
import { connectCameraWS } from "@/lib/api";

export default function CameraFeed({ camera, onDetection }) {
  const imgRef = useRef(null);
  const wsRef = useRef(null);
  const [connected, setConnected] = useState(false);
  const [fps, setFps] = useState(0);
  const [latestDetections, setLatestDetections] = useState([]);

  useEffect(() => {
    if (camera.status !== "running") {
      setConnected(false);
      return;
    }

    // Connect WebSocket
    const ws = connectCameraWS(
      camera.id,
      (data) => {
        if (data.error) {
          console.error("Camera error:", data.error);
          setConnected(false);
          return;
        }

        if (data.type === "frame" && data.frame) {
          // Update image
          if (imgRef.current) {
            imgRef.current.src = `data:image/jpeg;base64,${data.frame}`;
          }
          setConnected(true);
          setFps(data.fps || 0);

          // Update detections
          if (data.detections && data.detections.length > 0) {
            setLatestDetections(data.detections);
            if (onDetection) {
              data.detections.forEach((det) => {
                if (det.plate_text) {
                  onDetection(det, camera);
                }
              });
            }
          }
        }
      },
      () => setConnected(false),
      () => setConnected(false)
    );

    wsRef.current = ws;

    return () => {
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [camera.id, camera.status]);

  const statusBadge = connected
    ? "badge-live"
    : camera.status === "error"
    ? "badge-error"
    : "badge-offline";

  const statusText = connected
    ? "● LIVE"
    : camera.status === "error"
    ? "ERROR"
    : "OFFLINE";

  return (
    <div className="camera-feed">
      {connected ? (
        <img ref={imgRef} alt={camera.name} />
      ) : (
        <div className="camera-feed-placeholder">
          <span className="icon">📹</span>
          <span>
            {camera.status === "error"
              ? camera.error_msg || "Connection failed"
              : "Camera not streaming"}
          </span>
        </div>
      )}

      <div className="camera-feed-overlay">
        <span className={`camera-badge ${statusBadge}`}>{statusText}</span>
        {connected && (
          <span className="camera-badge badge-fps">{fps} FPS</span>
        )}
      </div>

      {/* Detection overlay */}
      {latestDetections.length > 0 && connected && (
        <div
          style={{
            position: "absolute",
            bottom: 8,
            left: 8,
            right: 8,
            display: "flex",
            gap: 6,
            flexWrap: "wrap",
            pointerEvents: "none",
          }}
        >
          {latestDetections.map((det, i) =>
            det.plate_text ? (
              <span
                key={i}
                style={{
                  background: "linear-gradient(135deg, #6366f1, #8b5cf6)",
                  padding: "4px 12px",
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: 700,
                  letterSpacing: "0.08em",
                  boxShadow: "0 0 12px rgba(99,102,241,0.4)",
                  animation: "slideIn 0.3s ease",
                }}
              >
                {det.plate_text}
              </span>
            ) : null
          )}
        </div>
      )}
    </div>
  );
}
