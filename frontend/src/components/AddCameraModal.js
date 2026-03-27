"use client";

import { useState } from "react";

export default function AddCameraModal({ onAdd, onClose }) {
  const [name, setName] = useState("");
  const [rtspUrl, setRtspUrl] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !rtspUrl.trim()) return;

    setLoading(true);
    try {
      await onAdd(name.trim(), rtspUrl.trim());
      onClose();
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <h3>📹 Thêm Camera Mới</h3>
        <form onSubmit={handleSubmit}>
          <div className="input-group">
            <label>Tên Camera</label>
            <input
              className="input"
              type="text"
              placeholder="VD: Camera Cổng Chính"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoFocus
            />
          </div>
          <div className="input-group">
            <label>RTSP URL</label>
            <input
              className="input"
              type="text"
              placeholder="rtsp://username:password@ip:port/stream"
              value={rtspUrl}
              onChange={(e) => setRtspUrl(e.target.value)}
            />
          </div>
          <p
            style={{
              fontSize: 12,
              color: "var(--text-muted)",
              marginTop: -8,
              marginBottom: 16,
            }}
          >
            💡 Formats: rtsp:// , rtmp:// , http:// hoặc số 0 cho webcam
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Hủy
            </button>
            <button
              type="submit"
              className="btn btn-primary"
              disabled={loading || !name.trim() || !rtspUrl.trim()}
            >
              {loading ? "Đang thêm..." : "Thêm Camera"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
