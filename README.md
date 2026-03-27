# 🚗 Hệ Thống Nhận Diện Biển Số Xe — RTSP ALPR

Hệ thống nhận diện biển số xe Việt Nam real-time qua camera RTSP, sử dụng AI (YOLO v9 + CCT OCR).

![License](https://img.shields.io/badge/License-Private-red)
![Python](https://img.shields.io/badge/Python-3.11+-blue)
![Next.js](https://img.shields.io/badge/Next.js-16-black)

---

## 📋 Tổng Quan

| Thành phần | Công nghệ | Mô tả |
|---|---|---|
| **Backend** | FastAPI + Uvicorn | API server, WebSocket streaming, ALPR processing |
| **Frontend** | Next.js 16 + React 19 | Dashboard real-time, quản lý camera |
| **Detection** | fast-alpr (YOLO v9 ONNX) | Phát hiện biển số trong frame |
| **OCR** | fast-plate-ocr (CCT model) | Đọc ký tự trên biển số |
| **Streaming** | OpenCV + RTSP | Kết nối camera IP qua giao thức RTSP |

### ✨ Tính Năng Chính

- 🎥 **Multi-camera**: Hỗ trợ nhiều camera RTSP đồng thời
- 🔍 **Real-time ALPR**: Phát hiện + đọc biển số tự động
- 📊 **Dashboard**: Giao diện web hiển thị live feed + lịch sử
- 🎯 **Tracking ổn định**: IoU tracking + EMA smoothing + majority voting
- 🚫 **Không trùng lặp**: Text-based dedup — mỗi biển lưu 1 lần/60s
- 🇻🇳 **Tối ưu biển VN**: Filter region Vietnam, upscale frame nhỏ

---

## 📁 Cấu Trúc Dự Án

```
RTSP_BIEN_SO/
├── backend/                    # Python backend
│   ├── main.py                 # FastAPI server + WebSocket
│   ├── lp_service.py           # ALPR service (detect + OCR + tracking)
│   ├── stream_manager.py       # Quản lý RTSP streams
│   ├── requirements.txt        # Python dependencies
│   └── test_detect.py          # Test detection script
├── frontend/                   # Next.js frontend
│   ├── src/
│   │   ├── app/                # Pages (home, history)
│   │   ├── components/         # React components
│   │   └── lib/                # API utilities
│   └── package.json
├── model/                      # Pre-trained models
│   ├── LP_detector.pt          # YOLOv5 LP detector (~40MB)
│   ├── LP_detector_nano_61.pt  # YOLOv5 nano variant (~4MB)
│   ├── LP_ocr.pt               # YOLOv5 OCR model (~40MB)
│   └── LP_ocr_nano_62.pt       # YOLOv5 nano OCR (~4MB)
├── test_models/                # Test scripts + sample data
│   ├── test_alpr.py            # Hybrid test script
│   ├── xesang2.mp4             # Sample video
│   ├── 1.jpg, 2.jpg            # Sample images
│   └── *.mp4                   # Test videos
├── yolov5/                     # YOLOv5 engine (ultralytics)
└── README.md                   # File này
```

---

## ⚙️ Yêu Cầu Hệ Thống

### Phần Cứng
| Yêu cầu | Tối thiểu | Khuyến nghị |
|---|---|---|
| **CPU** | Intel i5 / AMD Ryzen 5 | Intel i7 / AMD Ryzen 7 |
| **RAM** | 8 GB | 16 GB |
| **GPU** | Không bắt buộc | NVIDIA GPU (CUDA) — xử lý nhanh hơn 5-10x |
| **VRAM** | — | 4 GB+ |
| **Ổ đĩa** | 2 GB trống | SSD 5 GB+ |

### Phần Mềm
| Phần mềm | Phiên bản |
|---|---|
| **Python** | 3.11+ |
| **Node.js** | 18+ |
| **npm** | 9+ |
| **CUDA** (tùy chọn) | 11.8+ |
| **cuDNN** (tùy chọn) | 8.6+ |

### Camera
- Camera IP hỗ trợ **RTSP** (Hikvision, Dahua, v.v.)
- URL dạng: `rtsp://user:pass@ip:port/cam/realmonitor?channel=1&subtype=0`

---

## 🚀 Hướng Dẫn Cài Đặt

### 1. Clone / Tải dự án

```bash
git clone <repo-url>
cd RTSP_BIEN_SO
```

### 2. Cài đặt Backend

```bash
# Tạo virtual environment (khuyến nghị)
python -m venv venv
venv\Scripts\activate          # Windows
# source venv/bin/activate     # Linux/Mac

# Cài dependencies
cd backend
pip install -r requirements.txt
```

> **Lưu ý GPU**: Nếu có NVIDIA GPU, cài thêm ONNX Runtime GPU:
> ```bash
> pip install onnxruntime-gpu
> ```
> Nếu không có GPU, `fast-alpr` sẽ tự dùng CPU.

### 3. Cài đặt Frontend

```bash
cd frontend
npm install
```

### 4. Kiểm tra Models

Thư mục `model/` cần có:
- `LP_detector.pt` — Model phát hiện biển số (YOLOv5)

Fast-alpr sẽ **tự tải** model ONNX khi chạy lần đầu (~50MB):
- `yolo-v9-t-384-license-plate-end2end` (detector)
- `cct-xs-v2-global-model` (OCR)

---

## ▶️ Hướng Dẫn Chạy

### Bước 1: Khởi động Backend

```bash
cd backend
python main.py
```

Output thành công:
```
[LP] Initializing fast-alpr...
[LP] fast-alpr ready!
INFO: Uvicorn running on http://0.0.0.0:8000
```

### Bước 2: Khởi động Frontend

```bash
cd frontend
npm run dev
```

Output thành công:
```
▲ Next.js 16.1.7
- Local: http://localhost:3000
✓ Ready
```

### Bước 3: Sử dụng

1. Mở trình duyệt: **http://localhost:3000**
2. Nhấn **"+ Thêm Camera"**
3. Nhập tên camera và URL RTSP
4. Nhấn **"Bắt đầu"** để stream
5. Biển số sẽ tự động phát hiện và hiển thị ở sidebar

---

## 🔧 API Endpoints

| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/cameras` | Danh sách cameras |
| `POST` | `/api/cameras` | Thêm camera mới |
| `DELETE` | `/api/cameras/{id}` | Xóa camera |
| `POST` | `/api/cameras/{id}/start` | Bắt đầu stream |
| `POST` | `/api/cameras/{id}/stop` | Dừng stream |
| `GET` | `/api/detections?limit=N` | Lịch sử biển số |
| `WebSocket` | `/ws/camera/{id}` | Live stream + detections |

---

## 🧪 Test Nhanh (không cần camera)

Test trên video mẫu:

```bash
cd test_models
python test_alpr.py
```

Sửa `VIDEO_PATH` trong `test_alpr.py` để đổi video test.

---

## 🛠️ Cấu Hình Nâng Cao

### Tùy chỉnh trong `lp_service.py`:

| Tham số | Mặc định | Mô tả |
|---|---|---|
| `min_plate_area` | `400` | Diện tích tối thiểu biển số (px²) |
| `detect every N frames` | `3` | Tần suất detect (giảm = chính xác hơn, chậm hơn) |
| `track expire` | `1.0s` | Thời gian track biến mất khi không detect |
| `dedup window` | `60s` | Thời gian chống trùng lặp biển số |
| `votes to finalize` | `6` | Số lần OCR trước khi lưu kết quả |
| `upscale threshold` | `1000px` | Frame nhỏ hơn sẽ upscale 1.5x |

### Tùy chỉnh trong `main.py`:

| Tham số | Mặc định | Mô tả |
|---|---|---|
| `MAX_HISTORY` | `100` | Số lượng tối đa biển số lưu |
| `JPEG_QUALITY` | `75` | Chất lượng frame gửi client |
| `FPS to browser` | `~12` | FPS stream về frontend |

---

## ❓ Xử Lý Lỗi Thường Gặp

| Lỗi | Nguyên nhân | Cách fix |
|---|---|---|
| `ModuleNotFoundError: fast_alpr` | Chưa cài fast-alpr | `pip install fast-alpr[onnx-gpu]` |
| `RTSP stream timeout` | Camera không kết nối | Kiểm tra URL, mạng, firewall |
| `CUDA out of memory` | GPU không đủ VRAM | Giảm `img_size` hoặc dùng CPU |
| `No plates detected` | Camera quá xa / biển nhỏ | Đặt camera gần hơn hoặc giảm `min_plate_area` |
| `NumPy ABI mismatch` | Version numpy không tương thích | `pip install numpy==1.26.4` |

---

## 📊 Hiệu Năng Tham Khảo

| Cấu hình | FPS Detection | FPS Stream |
|---|---|---|
| RTX 3050 (4GB) | ~35 fps | ~25 fps |
| CPU only (i7) | ~8 fps | ~12 fps |

---

## 📝 License

Private — Chỉ sử dụng nội bộ.

---

*Phát triển bởi đội ngũ AI Project • 2026*
