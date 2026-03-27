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
  fetchDetections,
} from "@/lib/api";

export default function DashboardPage() {
  const [cameras, setCameras] = useState([]);
  const [detections, setDetections] = useState([]);
  const [showModal, setShowModal] = useState(false);
  const [toasts, setToasts] = useState([]);

  // Toast notification
  const showToast = useCallback((message, type = "success") => {
    const id = Date.now();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  // Load cameras
  const loadCameras = useCallback(async () => {
    try {
      const data = await fetchCameras();
      setCameras(data);
    } catch {
      // Backend might not be running yet
    }
  }, []);

  // Load detections
  const loadDetections = useCallback(async () => {
    try {
      const data = await fetchDetections(20);
      setDetections(data.reverse());
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    loadCameras();
    loadDetections();
    const interval = setInterval(() => {
      loadCameras();
      loadDetections();
    }, 5000);
    return () => clearInterval(interval);
  }, [loadCameras, loadDetections]);

  // Handlers
  const handleAddCamera = async (name, rtspUrl) => {
    const cam = await addCamera(name, rtspUrl);
    showToast(`Camera "${cam.name}" đã được thêm`);
    loadCameras();
  };

  const handleStartCamera = async (camId) => {
    try {
      await startCamera(camId);
      showToast("Đang kết nối stream...", "info");
      setTimeout(loadCameras, 1000);
    } catch {
      showToast("Không thể kết nối RTSP stream", "error");
    }
  };

  const handleStopCamera = async (camId) => {
    await stopCamera(camId);
    showToast("Đã dừng stream");
    loadCameras();
  };

  const handleDeleteCamera = async (camId) => {
    await deleteCamera(camId);
    showToast("Đã xóa camera");
    loadCameras();
  };

  const handleDetection = (detection, camera) => {
    setDetections((prev) => {
      const entry = {
        id: Date.now(),
        plate_text: detection.plate_text,
        confidence: detection.confidence,
        camera_name: camera.name,
        timestamp: new Date().toISOString(),
      };
      const newList = [entry, ...prev];
      return newList.slice(0, 50);
    });
  };

  const activeCameras = cameras.filter((c) => c.status === "running").length;
  const totalDetections = detections.length;

  return (
    <div className="app-layout">
      <Sidebar />
      <main className="main-content">
        <div className="page-header">
          <h2>📊 Dashboard</h2>
          <p>Hệ thống phát hiện biển số xe Việt Nam thời gian thực</p>
        </div>

        {/* Stats */}
        <div className="stats-grid">
          <div className="stat-card">
            <div className="stat-icon purple">📹</div>
            <div className="stat-info">
              <h3>{cameras.length}</h3>
              <p>Tổng Camera</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon green">🟢</div>
            <div className="stat-info">
              <h3>{activeCameras}</h3>
              <p>Đang Hoạt Động</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon blue">🔍</div>
            <div className="stat-info">
              <h3>{totalDetections}</h3>
              <p>Biển Số Phát Hiện</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon orange">🤖</div>
            <div className="stat-info">
              <h3>YOLOv5</h3>
              <p>AI Engine</p>
            </div>
          </div>
        </div>

        {/* Main Grid: Cameras + Detections */}
        <div className="dashboard-grid">
          {/* Camera Feeds */}
          <div>
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: 16,
              }}
            >
              <h3 style={{ fontSize: 18, fontWeight: 600 }}>
                🎥 Camera Feeds
              </h3>
              <button
                className="btn btn-primary"
                onClick={() => setShowModal(true)}
              >
                + Thêm Camera
              </button>
            </div>

            {cameras.length === 0 ? (
              <div className="card">
                <div className="empty-state">
                  <span className="empty-state-icon">📹</span>
                  <h3>Chưa có camera nào</h3>
                  <p>
                    Nhấn &quot;Thêm Camera&quot; để thêm RTSP camera và bắt đầu
                    phát hiện biển số xe.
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
                    <CameraFeed camera={cam} onDetection={handleDetection} />
                    <div className="camera-info">
                      <div className="camera-info-header">
                        <span className="camera-name">{cam.name}</span>
                      </div>
                      <div className="camera-url">{cam.rtsp_url}</div>
                      <div className="camera-actions">
                        {cam.status !== "running" ? (
                          <button
                            className="btn btn-success btn-sm"
                            onClick={() => handleStartCamera(cam.id)}
                          >
                            ▶ Bắt đầu
                          </button>
                        ) : (
                          <button
                            className="btn btn-ghost btn-sm"
                            onClick={() => handleStopCamera(cam.id)}
                          >
                            ⏹ Dừng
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
          </div>

          {/* Detections Panel */}
          <div className="detections-panel">
            <div className="detections-header">
              <h3>🔍 Biển Số Phát Hiện</h3>
              <span
                style={{
                  fontSize: 12,
                  color: "var(--text-muted)",
                }}
              >
                Real-time
              </span>
            </div>
            <div className="detection-list">
              {detections.length === 0 ? (
                <div className="empty-state" style={{ padding: 40 }}>
                  <span className="empty-state-icon">🔍</span>
                  <p>Chưa phát hiện biển số nào</p>
                </div>
              ) : (
                detections.map((det) => (
                  <div key={det.id} className="detection-item">
                    <div className="detection-plate">
                      {det.plate_text}
                    </div>
                    <div className="detection-meta">
                      <span className="detection-camera">
                        📹 {det.camera_name}
                      </span>
                      <span className="detection-time">
                        {new Date(det.timestamp).toLocaleTimeString("vi-VN")}
                      </span>
                    </div>
                    <span className="detection-conf">
                      {(det.confidence * 100).toFixed(1)}%
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        {/* Add Camera Modal */}
        {showModal && (
          <AddCameraModal
            onAdd={handleAddCamera}
            onClose={() => setShowModal(false)}
          />
        )}

        {/* Toasts */}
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
