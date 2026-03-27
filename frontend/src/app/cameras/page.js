"use client";

import { useState, useEffect, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import CameraFeed from "@/components/CameraFeed";
import AddCameraModal from "@/components/AddCameraModal";
import {
  fetchCameras,
  addCamera,
  deleteCamera,
  startCamera,
  stopCamera,
} from "@/lib/api";

export default function CamerasPage() {
  const [cameras, setCameras] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [toasts, setToasts] = useState([]);

  const showToast = useCallback((message, type = "success") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  const loadCameras = useCallback(async () => {
    try {
      const data = await fetchCameras();
      setCameras(data);
    } catch {
      // Backend might not be running
    }
  }, []);

  useEffect(() => {
    loadCameras();
    const interval = setInterval(loadCameras, 5000);
    return () => clearInterval(interval);
  }, [loadCameras]);

  const handleAddCamera = async (name, rtspUrl) => {
    const cam = await addCamera(name, rtspUrl);
    showToast(`Camera "${cam.name}" đã được thêm`);
    loadCameras();
  };

  const handleStartCamera = async (camId) => {
    try {
      await startCamera(camId);
      showToast("Đang kết nối...", "info");
      setTimeout(loadCameras, 1000);
    } catch {
      showToast("Lỗi kết nối RTSP", "error");
    }
  };

  const handleStopCamera = async (camId) => {
    await stopCamera(camId);
    showToast("Đã dừng stream");
    loadCameras();
  };

  const handleDeleteCamera = async (camId) => {
    if (!confirm("Bạn có chắc chắn muốn xóa camera này?")) return;
    await deleteCamera(camId);
    showToast("Đã xóa camera");
    loadCameras();
  };

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-start",
            }}
          >
            <div>
              <h2>📹 Quản Lý Camera</h2>
              <p>Thêm, xóa và quản lý kết nối RTSP cameras</p>
            </div>
            <button
              className="btn btn-primary"
              onClick={() => setShowModal(true)}
            >
              + Thêm Camera
            </button>
          </div>
        </div>

        {cameras.length === 0 ? (
          <div className="card">
            <div className="empty-state">
              <span className="empty-state-icon">📹</span>
              <h3>Chưa có camera nào</h3>
              <p>
                Thêm RTSP camera URL để bắt đầu phát hiện và đọc biển số xe
                Việt Nam thời gian thực.
              </p>
              <button
                className="btn btn-primary"
                style={{ marginTop: 16 }}
                onClick={() => setShowModal(true)}
              >
                + Thêm Camera Đầu Tiên
              </button>
            </div>
          </div>
        ) : (
          <div className="camera-grid">
            {cameras.map((cam) => (
              <div key={cam.id} className="camera-card">
                <CameraFeed camera={cam} />
                <div className="camera-info">
                  <div className="camera-info-header">
                    <span className="camera-name">{cam.name}</span>
                    <span
                      style={{
                        fontSize: 11,
                        padding: "3px 8px",
                        borderRadius: 12,
                        background:
                          cam.status === "running"
                            ? "rgba(16,185,129,0.15)"
                            : cam.status === "error"
                            ? "rgba(239,68,68,0.15)"
                            : "rgba(100,116,139,0.15)",
                        color:
                          cam.status === "running"
                            ? "#10b981"
                            : cam.status === "error"
                            ? "#ef4444"
                            : "#94a3b8",
                        fontWeight: 600,
                        textTransform: "uppercase",
                      }}
                    >
                      {cam.status}
                    </span>
                  </div>
                  <div className="camera-url">{cam.rtsp_url}</div>
                  {cam.error_msg && (
                    <p
                      style={{
                        fontSize: 12,
                        color: "#ef4444",
                        marginBottom: 12,
                      }}
                    >
                      ⚠ {cam.error_msg}
                    </p>
                  )}
                  <div
                    style={{
                      fontSize: 12,
                      color: "var(--text-muted)",
                      marginBottom: 12,
                    }}
                  >
                    ID: {cam.id} • Thêm lúc:{" "}
                    {new Date(cam.created_at).toLocaleString("vi-VN")}
                  </div>
                  <div className="camera-actions">
                    {cam.status !== "running" ? (
                      <button
                        className="btn btn-success btn-sm"
                        onClick={() => handleStartCamera(cam.id)}
                      >
                        ▶ Bắt đầu Stream
                      </button>
                    ) : (
                      <button
                        className="btn btn-ghost btn-sm"
                        onClick={() => handleStopCamera(cam.id)}
                      >
                        ⏹ Dừng Stream
                      </button>
                    )}
                    <button
                      className="btn btn-danger btn-sm"
                      onClick={() => handleDeleteCamera(cam.id)}
                    >
                      🗑 Xóa
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {showModal && (
          <AddCameraModal
            onAdd={handleAddCamera}
            onClose={() => setShowModal(false)}
          />
        )}

        <div className="toast-container">
          {toasts.map((toast) => (
            <div key={toast.id} className={`toast toast-${toast.type}`}>
              {toast.message}
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
