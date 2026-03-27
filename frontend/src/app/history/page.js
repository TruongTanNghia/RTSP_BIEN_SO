"use client";

import { useState, useEffect, useCallback } from "react";
import Sidebar from "@/components/Sidebar";
import { fetchDetections, clearDetections } from "@/lib/api";

export default function HistoryPage() {
  const [detections, setDetections] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");

  const loadDetections = useCallback(async () => {
    try {
      const data = await fetchDetections(200);
      setDetections(data.reverse());
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadDetections();
    const interval = setInterval(loadDetections, 5000);
    return () => clearInterval(interval);
  }, [loadDetections]);

  const handleClear = async () => {
    if (!confirm("Xóa toàn bộ lịch sử phát hiện?")) return;
    await clearDetections();
    setDetections([]);
  };

  const filtered = detections.filter(
    (d) =>
      d.plate_text?.toLowerCase().includes(searchTerm.toLowerCase()) ||
      d.camera_name?.toLowerCase().includes(searchTerm.toLowerCase())
  );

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
              <h2>📋 Lịch Sử Phát Hiện</h2>
              <p>Danh sách tất cả biển số xe đã được phát hiện</p>
            </div>
            <div style={{ display: "flex", gap: 8 }}>
              <button className="btn btn-danger btn-sm" onClick={handleClear}>
                🗑 Xóa Lịch Sử
              </button>
            </div>
          </div>
        </div>

        {/* Search */}
        <div style={{ marginBottom: 20 }}>
          <input
            className="input"
            type="text"
            placeholder="🔍 Tìm kiếm biển số hoặc camera..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ maxWidth: 400, width: "100%" }}
          />
        </div>

        {/* Stats */}
        <div className="stats-grid" style={{ marginBottom: 24 }}>
          <div className="stat-card">
            <div className="stat-icon purple">📋</div>
            <div className="stat-info">
              <h3>{detections.length}</h3>
              <p>Tổng số phát hiện</p>
            </div>
          </div>
          <div className="stat-card">
            <div className="stat-icon green">🔤</div>
            <div className="stat-info">
              <h3>
                {new Set(detections.map((d) => d.plate_text).filter(Boolean)).size}
              </h3>
              <p>Biển số duy nhất</p>
            </div>
          </div>
        </div>

        {/* Table */}
        <div className="card" style={{ padding: 0 }}>
          {loading ? (
            <div className="empty-state">
              <p>Đang tải...</p>
            </div>
          ) : filtered.length === 0 ? (
            <div className="empty-state">
              <span className="empty-state-icon">🔍</span>
              <h3>
                {searchTerm
                  ? "Không tìm thấy kết quả"
                  : "Chưa có lịch sử phát hiện"}
              </h3>
              <p>
                {searchTerm
                  ? "Thử tìm kiếm với từ khóa khác"
                  : "Các biển số xe được phát hiện sẽ hiển thị tại đây"}
              </p>
            </div>
          ) : (
            <div className="table-container">
              <table className="table">
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Biển Số</th>
                    <th>Camera</th>
                    <th>Độ Tin Cậy</th>
                    <th>Thời Gian</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((det, i) => (
                    <tr key={det.id || i}>
                      <td style={{ color: "var(--text-muted)" }}>{i + 1}</td>
                      <td>
                        <span
                          style={{
                            background:
                              "linear-gradient(135deg, #6366f1, #8b5cf6)",
                            padding: "4px 14px",
                            borderRadius: 6,
                            fontSize: 14,
                            fontWeight: 700,
                            letterSpacing: "0.08em",
                          }}
                        >
                          {det.plate_text || "-"}
                        </span>
                      </td>
                      <td>
                        <span style={{ color: "var(--text-secondary)" }}>
                          📹 {det.camera_name}
                        </span>
                      </td>
                      <td>
                        <span
                          style={{
                            color:
                              det.confidence > 0.7
                                ? "#10b981"
                                : det.confidence > 0.5
                                ? "#f59e0b"
                                : "#ef4444",
                            fontWeight: 600,
                          }}
                        >
                          {(det.confidence * 100).toFixed(1)}%
                        </span>
                      </td>
                      <td style={{ color: "var(--text-muted)", fontSize: 13 }}>
                        {new Date(det.timestamp).toLocaleString("vi-VN")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        {/* Summary Footer */}
        {filtered.length > 0 && (
          <p
            style={{
              marginTop: 16,
              fontSize: 13,
              color: "var(--text-muted)",
              textAlign: "right",
            }}
          >
            Hiển thị {filtered.length} / {detections.length} kết quả
          </p>
        )}
      </main>
    </div>
  );
}
