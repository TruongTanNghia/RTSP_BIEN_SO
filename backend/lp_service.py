"""
License Plate Detection & OCR Service
======================================
Uses fast-alpr (ONNX) for both detection and OCR.

Features:
  - Tracking with EMA bbox smoothing
  - Majority voting for stable OCR text
  - Text-based deduplication (same plate only saved once in 60s)
  - Fast track expiry (1s) — no ghost boxes
  - Center-containment NMS — 1 box per plate
"""

import cv2
import numpy as np
import time
from collections import Counter
from fast_alpr import ALPR


# ─── Utilities ──────────────────────────────────────────────────────────────

def box_iou(a, b):
    x1 = max(a["x1"], b["x1"])
    y1 = max(a["y1"], b["y1"])
    x2 = min(a["x2"], b["x2"])
    y2 = min(a["y2"], b["y2"])
    inter = max(0, x2 - x1) * max(0, y2 - y1)
    aa = max(1, (a["x2"] - a["x1"]) * (a["y2"] - a["y1"]))
    ab = max(1, (b["x2"] - b["x1"]) * (b["y2"] - b["y1"]))
    return inter / (aa + ab - inter)


def boxes_overlap(a, b):
    """IoU > 0.2 OR one center inside the other."""
    if box_iou(a, b) > 0.2:
        return True
    bcx = (b["x1"] + b["x2"]) // 2
    bcy = (b["y1"] + b["y2"]) // 2
    if a["x1"] <= bcx <= a["x2"] and a["y1"] <= bcy <= a["y2"]:
        return True
    acx = (a["x1"] + a["x2"]) // 2
    acy = (a["y1"] + a["y2"]) // 2
    if b["x1"] <= acx <= b["x2"] and b["y1"] <= acy <= b["y2"]:
        return True
    return False


# ─── Tracked Plate ──────────────────────────────────────────────────────────

class TrackedPlate:
    def __init__(self, bbox, text, confidence):
        self.bbox = dict(bbox)
        self.votes = []
        self.stable_text = ""
        self.confidence = confidence
        self.last_seen = time.time()
        self.hit_count = 1
        self.finalized = False
        self.final_text = ""
        if text and len(text) >= 4:
            self.votes.append(text)

    def update(self, bbox, text, confidence):
        self.hit_count += 1
        self.confidence = max(self.confidence, confidence)
        self.last_seen = time.time()
        a = 0.35
        self.bbox = {
            "x1": int(self.bbox["x1"] * (1 - a) + bbox["x1"] * a),
            "y1": int(self.bbox["y1"] * (1 - a) + bbox["y1"] * a),
            "x2": int(self.bbox["x2"] * (1 - a) + bbox["x2"] * a),
            "y2": int(self.bbox["y2"] * (1 - a) + bbox["y2"] * a),
        }
        if text and len(text) >= 4:
            self.votes.append(text)
            if len(self.votes) > 30:
                self.votes = self.votes[-30:]
            self.stable_text = Counter(self.votes).most_common(1)[0][0]

    def is_confirmed(self):
        return self.hit_count >= 3 and self.stable_text

    def should_finalize(self):
        if self.finalized:
            return False
        return len(self.votes) >= 6

    def finalize(self):
        self.finalized = True
        self.final_text = Counter(self.votes).most_common(1)[0][0] if self.votes else ""
        return self.final_text

    def is_expired(self):
        return (time.time() - self.last_seen) > 1.0

    def get_display_text(self):
        if self.finalized:
            return self.final_text
        return self.stable_text or ""


# ─── Main Service ───────────────────────────────────────────────────────────

class LicensePlateService:
    def __init__(self, device: str = ""):
        print("[LP] Initializing fast-alpr...")
        self.alpr = ALPR(
            detector_model="yolo-v9-t-384-license-plate-end2end",
            ocr_model="cct-xs-v2-global-model",
        )
        print("[LP] fast-alpr ready!")

        self.cam_tracks = {}      # camera_id -> list of TrackedPlate
        self.cam_texts = {}       # camera_id -> list of recent saved texts
        self.cam_frame_count = {} # camera_id -> frame counter
        self.min_plate_area = 200  # Lower threshold for small plates

    def _detect_and_ocr(self, frame):
        """Run fast-alpr. Returns list of {x1,y1,x2,y2,text,confidence}."""
        results = []
        try:
            h, w = frame.shape[:2]
            # Always upscale for better small-plate detection
            if max(h, w) >= 1000:
                scale = 1.3
            else:
                scale = 2.0
            up_frame = cv2.resize(frame, (int(w * scale), int(h * scale)))

            alpr_results = self.alpr.predict(up_frame)
            for result in alpr_results:
                det = result.detection
                bb = det.bounding_box
                # Scale coords back to original frame
                x1 = int(bb.x1 / scale)
                y1 = int(bb.y1 / scale)
                x2 = int(bb.x2 / scale)
                y2 = int(bb.y2 / scale)

                if (x2 - x1) * (y2 - y1) < self.min_plate_area:
                    continue

                text = ""
                conf = float(det.confidence)
                if result.ocr and result.ocr.text:
                    text = result.ocr.text.strip()

                results.append({"x1": x1, "y1": y1, "x2": x2, "y2": y2,
                                "text": text, "confidence": conf})
        except Exception as e:
            print(f"[LP] ALPR error: {e}")

        # NMS: remove overlapping/contained boxes
        results.sort(key=lambda d: d["confidence"], reverse=True)
        filtered = []
        for d in results:
            keep = True
            for kept in filtered:
                if boxes_overlap(d, kept):
                    keep = False
                    break
            if keep:
                filtered.append(d)

        return filtered

    def process_frame(self, frame, camera_id="default"):
        """Returns (annotated_frame, new_detections_for_history)."""
        # Init per-camera state
        if camera_id not in self.cam_tracks:
            self.cam_tracks[camera_id] = []
            self.cam_texts[camera_id] = []
            self.cam_frame_count[camera_id] = 0

        self.cam_frame_count[camera_id] += 1
        tracks = self.cam_tracks[camera_id]
        recent_texts = self.cam_texts[camera_id]
        frame_count = self.cam_frame_count[camera_id]

        annotated = frame.copy()
        new_results = []

        # Detect every 3 frames
        if frame_count % 3 == 0:
            detections = self._detect_and_ocr(frame)

            matched = set()
            for det in detections:
                det_box = {"x1": det["x1"], "y1": det["y1"],
                           "x2": det["x2"], "y2": det["y2"]}

                # Match to existing track
                best_idx, best_score = -1, 0.15
                for j, tr in enumerate(tracks):
                    if j in matched:
                        continue
                    score = box_iou(det_box, tr.bbox)
                    if score > best_score:
                        best_score = score
                        best_idx = j

                if best_idx >= 0:
                    tracks[best_idx].update(
                        det_box, det["text"], det["confidence"])
                    matched.add(best_idx)
                else:
                    tracks.append(
                        TrackedPlate(det_box, det["text"], det["confidence"]))

        # Finalize tracks ready
        for tr in tracks:
            if tr.should_finalize():
                final_text = tr.finalize()
                is_dup = any(s["text"] == final_text for s in recent_texts)
                if final_text and not is_dup:
                    new_results.append({
                        "plate_text": final_text,
                        "bbox": dict(tr.bbox),
                        "confidence": tr.confidence,
                    })
                    recent_texts.append({
                        "text": final_text,
                        "time": time.time(),
                    })
                    print(f"[LP][{camera_id}] SAVED: {final_text} "
                          f"(conf={tr.confidence:.2f}, votes={len(tr.votes)})")

        # Clean up
        self.cam_tracks[camera_id] = [t for t in tracks if not t.is_expired()]
        self.cam_texts[camera_id] = [s for s in recent_texts
                                     if (time.time() - s["time"]) < 60]

        # Draw overlays — only active confirmed tracks
        for tr in self.cam_tracks[camera_id]:
            if not tr.is_confirmed():
                continue
            b = tr.bbox
            text = tr.get_display_text()
            color = (0, 255, 0) if tr.finalized else (0, 200, 255)
            thick = 3 if tr.finalized else 2

            cv2.rectangle(annotated, (b["x1"], b["y1"]),
                          (b["x2"], b["y2"]), color, thick)
            if text:
                fs = 0.7
                ts = cv2.getTextSize(text, cv2.FONT_HERSHEY_SIMPLEX, fs, 2)[0]
                cv2.rectangle(annotated, (b["x1"], b["y1"] - ts[1] - 8),
                              (b["x1"] + ts[0] + 8, b["y1"]), color, -1)
                cv2.putText(annotated, text, (b["x1"] + 4, b["y1"] - 4),
                            cv2.FONT_HERSHEY_SIMPLEX, fs, (0, 0, 0), 2)

        return annotated, new_results
