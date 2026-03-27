"""Quick test script - ASCII safe for Windows cp1252 terminal."""
import sys
import os
os.environ["PYTHONIOENCODING"] = "utf-8"
import cv2
import numpy as np
from pathlib import Path

# Add yolov5 to path
YOLOV5_DIR = str(Path(__file__).resolve().parent.parent / "yolov5")
if YOLOV5_DIR not in sys.path:
    sys.path.insert(0, YOLOV5_DIR)

print("=" * 60)
print("Testing LP Detection Pipeline")
print("=" * 60)

# Test 1: Check imports
print("\n[1] Testing imports...")
from utils.augmentations import letterbox
print("  OK letterbox imported")
from models.common import DetectMultiBackend
print("  OK DetectMultiBackend imported")
from utils.general import non_max_suppression, scale_coords, check_img_size
print("  OK general utils imported")
from utils.torch_utils import select_device
print("  OK select_device imported")

# Test 2: Load models
print("\n[2] Loading models...")
import torch
device = select_device("0" if torch.cuda.is_available() else "cpu")
print(f"  Device: {device}")

MODEL_DIR = Path(__file__).resolve().parent.parent / "model"
LP_DETECTOR_PATH = str(MODEL_DIR / "LP_detector.pt")
LP_OCR_PATH = str(MODEL_DIR / "LP_ocr.pt")

detector = DetectMultiBackend(LP_DETECTOR_PATH, device=device)
s = detector.stride
stride = max(int(s.max()) if hasattr(s, 'max') else int(s), 32)
names = detector.model.names if hasattr(detector.model, 'names') else {}
print(f"  OK Detector loaded! stride={stride}, names={names}")

ocr = DetectMultiBackend(LP_OCR_PATH, device=device)
s2 = ocr.stride
ocr_stride = max(int(s2.max()) if hasattr(s2, 'max') else int(s2), 32)
ocr_names = ocr.model.names if hasattr(ocr.model, 'names') else {}
print(f"  OK OCR loaded! stride={ocr_stride}")
print(f"  OCR character names: {ocr_names}")

# Test 3: Run detection on dummy image
print("\n[3] Testing detection on 720p dummy image...")
dummy = np.random.randint(0, 255, (720, 1280, 3), dtype=np.uint8)
img_size = check_img_size(640, s=stride)
im = letterbox(dummy, img_size, stride=stride, auto=True)[0]
print(f"  Letterbox shape: {im.shape}")
im = im.transpose((2, 0, 1))[::-1]
im = np.ascontiguousarray(im)
im_tensor = torch.from_numpy(im).to(device).float()
im_tensor /= 255.0
if len(im_tensor.shape) == 3:
    im_tensor = im_tensor[None]
print(f"  Tensor shape: {im_tensor.shape}")

pred = detector(im_tensor, augment=False, visualize=False)
print(f"  Raw pred type: {type(pred)}")
if hasattr(pred, 'shape'):
    print(f"  Raw pred shape: {pred.shape}")
elif isinstance(pred, (list, tuple)):
    print(f"  Raw pred len: {len(pred)}")
    for i, p in enumerate(pred):
        if hasattr(p, 'shape'):
            print(f"    pred[{i}] shape: {p.shape}")

pred_nms = non_max_suppression(pred, 0.25, 0.45, max_det=100)
print(f"  NMS result: {len(pred_nms)} batches")
for i, d in enumerate(pred_nms):
    print(f"    batch[{i}]: {len(d)} detections")
print("  OK Detection pipeline works!")

# Test 4: Test full service
print("\n[4] Testing full LicensePlateService...")
from lp_service import LicensePlateService
service = LicensePlateService(device="0" if torch.cuda.is_available() else "cpu")
annotated, detections = service.process_frame(dummy)
print(f"  Detections on dummy: {len(detections)}")

# Test 5: Try capturing one frame from any available camera via API
print("\n[5] Testing with a real frame from active stream...")
try:
    from stream_manager import StreamManager
    import requests
    resp = requests.get("http://localhost:8000/api/cameras")
    cameras = resp.json()
    print(f"  Found {len(cameras)} camera(s)")
    for cam in cameras:
        print(f"  Camera: {cam['id']} - {cam['name']} - status: {cam['status']}")
        if cam['status'] == 'running':
            # Get frame directly via stream manager
            cap = cv2.VideoCapture(cam['rtsp_url'])
            ret, frame = cap.read()
            cap.release()
            if ret:
                print(f"  Got frame: {frame.shape}")
                annotated2, dets2 = service.process_frame(frame)
                print(f"  REAL FRAME DETECTIONS: {len(dets2)}")
                for d in dets2:
                    print(f"    Plate: '{d['plate_text']}' conf={d['confidence']:.3f} bbox={d['bbox']}")
                if len(dets2) == 0:
                    # Try with lower threshold
                    print("\n  Trying with lower conf_thres=0.10...")
                    service.conf_thres = 0.10
                    annotated3, dets3 = service.process_frame(frame)
                    print(f"  DETECTIONS with conf=0.10: {len(dets3)}")
                    for d in dets3:
                        print(f"    Plate: '{d['plate_text']}' conf={d['confidence']:.3f}")
            else:
                print(f"  FAILED to read frame from {cam['rtsp_url']}")
except Exception as e:
    print(f"  Error testing real frame: {e}")
    import traceback
    traceback.print_exc()

print("\n" + "=" * 60)
print("DONE")
print("=" * 60)
