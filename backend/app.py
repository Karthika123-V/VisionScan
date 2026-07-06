from __future__ import annotations

import base64
import io
import json
import math
import os
import sqlite3
from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

import numpy as np
from flask import Flask, jsonify, request, send_file, send_from_directory
from PIL import Image, ImageEnhance, ImageFilter, ImageOps
from werkzeug.utils import secure_filename

try:
    import cv2
except Exception:  # pragma: no cover - optional dependency
    cv2 = None

try:
    import joblib
except Exception:  # pragma: no cover - optional dependency
    joblib = None

try:
    import mediapipe as mp
except Exception:  # pragma: no cover - optional dependency
    mp = None

try:
    import tensorflow as tf
    from tensorflow.keras.models import load_model
except Exception:  # pragma: no cover - optional dependency
    tf = None
    load_model = None

try:
    from reportlab.lib import colors
    from reportlab.lib.enums import TA_CENTER
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import (
        Image as RLImage,
        Paragraph,
        SimpleDocTemplate,
        Spacer,
        Table,
        TableStyle,
    )

    REPORTLAB_AVAILABLE = True
except Exception:  # pragma: no cover - optional dependency
    REPORTLAB_AVAILABLE = False


ROOT_DIR = Path(__file__).resolve().parent
FRONTEND_DIR = ROOT_DIR.parent / "frontend"
MODEL_DIR = ROOT_DIR / "model"
REPORTS_DIR = ROOT_DIR / "reports"
DB_PATH = MODEL_DIR / "hospital.db"
EYE_MODEL_PATH = MODEL_DIR / "eye_model.h5"
FACE_MODEL_PATH = MODEL_DIR / "face_shape_model.pkl"

MODEL_DIR.mkdir(parents=True, exist_ok=True)
REPORTS_DIR.mkdir(parents=True, exist_ok=True)

app = Flask(__name__, static_folder=str(FRONTEND_DIR), static_url_path="")
app.config["MAX_CONTENT_LENGTH"] = 12 * 1024 * 1024

EYE_MODEL = None
FACE_SHAPE_MODEL = None

DISEASES = ["Cataract", "Diabetic Retinopathy", "Glaucoma", "Normal Eye"]

DISEASE_PROFILES: dict[str, dict[str, Any]] = {
    "Cataract": {
        "description": "Clouding of the natural lens reduces sharpness and makes vision look hazy, dim, or faded.",
        "causes": ["Aging", "Diabetes", "UV exposure", "Smoking", "Eye injury"],
        "symptoms": ["Blurry vision", "Glare sensitivity", "Faded colors", "Poor night vision"],
        "recommendation": "Book an ophthalmology review to discuss visual testing and possible treatment options.",
        "risk": "Medium",
    },
    "Diabetic Retinopathy": {
        "description": "Damage to retinal blood vessels can cause leaks, swelling, and progressive vision loss.",
        "causes": ["Diabetes duration", "High blood sugar", "High blood pressure", "High cholesterol"],
        "symptoms": ["Floaters", "Dark spots", "Blurred vision", "Reduced color perception"],
        "recommendation": "Schedule a retinal evaluation promptly. Control blood sugar and blood pressure closely.",
        "risk": "High",
    },
    "Glaucoma": {
        "description": "Optic nerve damage often progresses silently, especially when eye pressure remains elevated.",
        "causes": ["Raised eye pressure", "Family history", "Age", "Eye trauma"],
        "symptoms": ["Peripheral vision loss", "Headaches", "Eye pain", "Tunnel vision"],
        "recommendation": "Seek urgent ophthalmology care. Early treatment protects remaining vision.",
        "risk": "High",
    },
    "Normal Eye": {
        "description": "The image does not show strong warning patterns associated with the supported diseases.",
        "causes": ["Healthy retinal appearance", "Good image quality", "No obvious pathology"],
        "symptoms": ["No alarming visual findings identified"],
        "recommendation": "Continue routine eye checkups and maintain healthy eye habits.",
        "risk": "Low",
    },
}

HOSPITALS = [
    {
        "name": "LV Prasad Eye Institute",
        "address": "Banjara Hills, Hyderabad, Telangana",
        "city": "Hyderabad",
        "state": "Telangana",
        "district": "Hyderabad",
        "rating": 4.9,
        "phone": "+91 40 3061 2345",
        "distance_km": 2.6,
        "open_hours": "24/7 Emergency | OPD 8:00 AM - 8:00 PM",
        "website": "https://www.lvpei.org",
    },
    {
        "name": "Aravind Eye Hospital",
        "address": "Anna Nagar, Madurai, Tamil Nadu",
        "city": "Madurai",
        "state": "Tamil Nadu",
        "district": "Madurai",
        "rating": 4.8,
        "phone": "+91 452 435 6100",
        "distance_km": 3.2,
        "open_hours": "Mon-Sat 8:00 AM - 7:00 PM",
        "website": "https://www.aravind.org",
    },
    {
        "name": "Narayana Nethralaya",
        "address": "Rajajinagar, Bengaluru, Karnataka",
        "city": "Bengaluru",
        "state": "Karnataka",
        "district": "Bangalore Urban",
        "rating": 4.8,
        "phone": "+91 80 6612 1111",
        "distance_km": 4.1,
        "open_hours": "Mon-Sat 8:30 AM - 6:30 PM",
        "website": "https://www.narayananethralaya.org",
    },
    {
        "name": "Dr. Agarwal's Eye Hospital",
        "address": "T. Nagar, Chennai, Tamil Nadu",
        "city": "Chennai",
        "state": "Tamil Nadu",
        "district": "Chennai",
        "rating": 4.7,
        "phone": "+91 44 4399 9000",
        "distance_km": 5.4,
        "open_hours": "Mon-Sun 8:00 AM - 9:00 PM",
        "website": "https://www.dragarwal.com",
    },
    {
        "name": "Centre for Sight",
        "address": "Connaught Place, New Delhi, Delhi",
        "city": "New Delhi",
        "state": "Delhi",
        "district": "New Delhi",
        "rating": 4.7,
        "phone": "+91 11 4964 0000",
        "distance_km": 6.0,
        "open_hours": "Mon-Sat 9:00 AM - 7:00 PM",
        "website": "https://www.centreforsight.net",
    },
    {
        "name": "Shroff Eye Centre",
        "address": "Saket, New Delhi, Delhi",
        "city": "New Delhi",
        "state": "Delhi",
        "district": "South Delhi",
        "rating": 4.6,
        "phone": "+91 11 4163 0000",
        "distance_km": 7.1,
        "open_hours": "Mon-Sat 9:00 AM - 6:00 PM",
        "website": "https://www.shroffeyecentre.com",
    },
    {
        "name": "Vasan Eye Care",
        "address": "M.G. Road, Kochi, Kerala",
        "city": "Kochi",
        "state": "Kerala",
        "district": "Ernakulam",
        "rating": 4.5,
        "phone": "+91 484 401 2000",
        "distance_km": 3.8,
        "open_hours": "Mon-Sat 8:00 AM - 8:00 PM",
        "website": "https://www.vasaneye.com",
    },
    {
        "name": "Kanchi Kamakoti Eye Hospital",
        "address": "Purasawalkam, Chennai, Tamil Nadu",
        "city": "Chennai",
        "state": "Tamil Nadu",
        "district": "Chennai",
        "rating": 4.6,
        "phone": "+91 44 2641 1234",
        "distance_km": 6.2,
        "open_hours": "Mon-Sat 8:00 AM - 6:00 PM",
        "website": "https://www.kanchikamakoti.org",
    },
    {
        "name": "Eye7 Chaudhary Eye Centre",
        "address": "Pitampura, Delhi",
        "city": "Delhi",
        "state": "Delhi",
        "district": "North West Delhi",
        "rating": 4.5,
        "phone": "+91 11 4550 0000",
        "distance_km": 8.4,
        "open_hours": "Mon-Sat 9:00 AM - 7:00 PM",
        "website": "https://www.eye7.in",
    },
    {
        "name": "Manipal Hospitals Eye Care",
        "address": "Old Airport Road, Bengaluru, Karnataka",
        "city": "Bengaluru",
        "state": "Karnataka",
        "district": "Bangalore Urban",
        "rating": 4.6,
        "phone": "+91 80 2502 4444",
        "distance_km": 5.9,
        "open_hours": "24/7 Emergency | OPD 8:00 AM - 8:00 PM",
        "website": "https://www.manipalhospitals.com",
    },
    {
        "name": "Sankara Eye Hospital",
        "address": "Bannerghatta Road, Bengaluru, Karnataka",
        "city": "Bengaluru",
        "state": "Karnataka",
        "district": "Bangalore Urban",
        "rating": 4.7,
        "phone": "+91 80 6788 0000",
        "distance_km": 9.2,
        "open_hours": "Mon-Sat 8:00 AM - 6:00 PM",
        "website": "https://www.sankaraeye.com",
    },
]

EYE_CARE_TIPS = [
    ("Nutrition", "Eat leafy greens, eggs, and omega-3 rich foods to support retinal health."),
    ("Screen Time", "Use the 20-20-20 rule: every 20 minutes, look 20 feet away for 20 seconds."),
    ("Hydration", "Drink water consistently through the day to reduce dry-eye symptoms."),
    ("Sleep", "Sleep 7-8 hours nightly so your eyes can recover from daily strain."),
    ("Hygiene", "Never rub your eyes with unwashed hands and clean contact lenses properly."),
    ("UV Protection", "Wear UV-blocking sunglasses whenever you are outdoors."),
    ("Lighting", "Work in balanced lighting to avoid excess glare and eye fatigue."),
    ("Blinking", "Remember to blink fully during long computer sessions to keep eyes moist."),
    ("Checkups", "Book a comprehensive eye exam at least once a year or as advised."),
    ("Smoking", "Avoid smoking because it increases the risk of cataract and retinal damage."),
    ("Blood Sugar", "Keep glucose levels controlled to reduce diabetic retinopathy risk."),
    ("Blood Pressure", "Monitor blood pressure regularly; it has a direct effect on eye vessels."),
    ("Makeup Safety", "Replace eye makeup regularly and remove it before sleeping."),
    ("Hydration Reminders", "Set a water reminder every 90 minutes during busy workdays."),
    ("Exercise", "Regular movement improves circulation and supports long-term eye health."),
    ("Allergies", "Use doctor-approved drops if allergies cause rubbing and irritation."),
    ("Travel", "Carry lubricant drops on long journeys or in air-conditioned environments."),
    ("Children", "Watch for squinting, headaches, or sitting too close to screens."),
    ("Seniors", "Older adults should watch for sudden vision change, pain, or flashes."),
    ("Emergency", "Sudden loss of vision or severe pain needs immediate medical attention."),
]

TESTIMONIALS = [
    {
        "name": "Ananya R.",
        "role": "Patient",
        "quote": "The report felt like a premium clinic summary, and the hospital list helped me book the right appointment quickly.",
    },
    {
        "name": "Dr. Mehta",
        "role": "Ophthalmologist",
        "quote": "VisionScan is a strong triage layer for eye health awareness and patient education.",
    },
    {
        "name": "Rahul S.",
        "role": "Caregiver",
        "quote": "The webcam flow and frame recommendations are polished and easy to use on mobile.",
    },
]


def get_connection() -> sqlite3.Connection:
    connection = sqlite3.connect(DB_PATH)
    connection.row_factory = sqlite3.Row
    return connection


def init_db() -> None:
    with get_connection() as connection:
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS hospitals (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                address TEXT NOT NULL,
                city TEXT NOT NULL,
                state TEXT NOT NULL,
                district TEXT NOT NULL,
                rating REAL NOT NULL,
                phone TEXT NOT NULL,
                distance_km REAL NOT NULL,
                open_hours TEXT NOT NULL,
                website TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS scan_history (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                patient_name TEXT,
                age INTEGER,
                gender TEXT,
                disease TEXT NOT NULL,
                confidence REAL NOT NULL,
                risk TEXT NOT NULL,
                source TEXT NOT NULL,
                consultation_needed INTEGER NOT NULL DEFAULT 0,
                created_at TEXT NOT NULL
            )
            """
        )
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS app_metrics (
                metric_key TEXT PRIMARY KEY,
                metric_value INTEGER NOT NULL DEFAULT 0
            )
            """
        )

        count = connection.execute("SELECT COUNT(*) FROM hospitals").fetchone()[0]
        if count == 0:
            connection.executemany(
                """
                INSERT INTO hospitals
                (name, address, city, state, district, rating, phone, distance_km, open_hours, website)
                VALUES (:name, :address, :city, :state, :district, :rating, :phone, :distance_km, :open_hours, :website)
                """,
                HOSPITALS,
            )

        for metric_key in ("hospital_searches", "reports_downloaded"):
            connection.execute(
                "INSERT OR IGNORE INTO app_metrics(metric_key, metric_value) VALUES(?, 0)",
                (metric_key,),
            )


def load_optional_models() -> None:
    global EYE_MODEL, FACE_SHAPE_MODEL

    if load_model is not None and EYE_MODEL_PATH.exists():
        try:
            EYE_MODEL = load_model(EYE_MODEL_PATH)
        except Exception:
            EYE_MODEL = None

    if joblib is not None and FACE_MODEL_PATH.exists():
        try:
            FACE_SHAPE_MODEL = joblib.load(FACE_MODEL_PATH)
        except Exception:
            FACE_SHAPE_MODEL = None


def increment_metric(metric_key: str, amount: int = 1) -> None:
    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO app_metrics(metric_key, metric_value)
            VALUES(?, ?)
            ON CONFLICT(metric_key) DO UPDATE SET metric_value = metric_value + excluded.metric_value
            """,
            (metric_key, amount),
        )


def get_metric(metric_key: str) -> int:
    with get_connection() as connection:
        row = connection.execute(
            "SELECT metric_value FROM app_metrics WHERE metric_key = ?",
            (metric_key,),
        ).fetchone()
        return int(row[0]) if row else 0


def softmax(values: np.ndarray) -> np.ndarray:
    shifted = values - np.max(values)
    exp_values = np.exp(shifted)
    return exp_values / np.sum(exp_values)


def image_from_request() -> tuple[Image.Image | None, str]:
    payload = request.get_json(silent=True) or {}
    upload = request.files.get("image") or request.files.get("file")
    if upload and upload.filename:
        raw_bytes = upload.read()
        image = Image.open(io.BytesIO(raw_bytes)).convert("RGB")
        return image, upload.filename

    candidate = payload.get("image") or payload.get("frame")
    if isinstance(candidate, str) and candidate:
        if candidate.startswith("data:image") and "," in candidate:
            candidate = candidate.split(",", 1)[1]
        image = Image.open(io.BytesIO(base64.b64decode(candidate))).convert("RGB")
        return image, "capture.png"

    return None, ""


def preprocess_for_model(image: Image.Image) -> np.ndarray:
    processed = ImageOps.fit(image.convert("RGB"), (224, 224), method=Image.Resampling.LANCZOS)
    array = np.asarray(processed, dtype=np.float32) / 255.0
    return np.expand_dims(array, axis=0)


def heuristic_eye_prediction(image: Image.Image) -> dict[str, Any]:
    rgb = np.asarray(ImageOps.fit(image.convert("RGB"), (224, 224), method=Image.Resampling.LANCZOS), dtype=np.float32) / 255.0
    grayscale = np.asarray(ImageOps.grayscale(image).resize((224, 224)), dtype=np.float32) / 255.0

    brightness = float(grayscale.mean())
    contrast = float(grayscale.std())
    red_mean = float(rgb[:, :, 0].mean())
    green_mean = float(rgb[:, :, 1].mean())
    blue_mean = float(rgb[:, :, 2].mean())
    vascular_detail = float(np.mean(np.abs(rgb[:, :, 0] - rgb[:, :, 1])) + np.mean(np.abs(rgb[:, :, 0] - rgb[:, :, 2])))

    if cv2 is not None:
        laplacian = cv2.Laplacian((grayscale * 255).astype("uint8"), cv2.CV_64F)
        sharpness = float(np.clip(laplacian.var() / 900.0, 0.0, 1.0))
    else:
        sharpness = float(np.clip(np.gradient(grayscale).var() * 4.0, 0.0, 1.0))

    cataract_raw = 0.25 + (1.0 - brightness) * 1.2 + (0.45 - contrast) * 0.7 + (1.0 - sharpness) * 0.25
    diabetic_raw = 0.18 + vascular_detail * 1.7 + max(0.0, red_mean - green_mean) * 0.55 + (1.0 - sharpness) * 0.2
    glaucoma_raw = 0.20 + (1.0 - brightness) * 0.7 + (1.0 - contrast) * 0.55 + sharpness * 0.15
    normal_raw = 0.35 + brightness * 0.9 + contrast * 0.6 + sharpness * 0.4 - vascular_detail * 0.3

    scores = np.array([cataract_raw, diabetic_raw, glaucoma_raw, normal_raw], dtype=np.float32)
    probabilities = softmax(scores)
    predicted_index = int(np.argmax(probabilities))
    disease = DISEASES[predicted_index]
    confidence = round(float(probabilities[predicted_index] * 100.0), 2)

    risk = profile_risk(disease, confidence)
    return build_prediction_payload(disease, confidence, risk, probabilities)


def model_eye_prediction(image: Image.Image) -> dict[str, Any] | None:
    if EYE_MODEL is None:
        return None

    try:
        raw_output = EYE_MODEL.predict(preprocess_for_model(image), verbose=0)
        probabilities = np.asarray(raw_output)[0].astype(np.float32)
        if probabilities.shape[0] != len(DISEASES):
            return None
        probabilities = probabilities / probabilities.sum()
        disease = DISEASES[int(np.argmax(probabilities))]
        confidence = round(float(np.max(probabilities) * 100.0), 2)
        risk = profile_risk(disease, confidence)
        return build_prediction_payload(disease, confidence, risk, probabilities)
    except Exception:
        return None


def profile_risk(disease: str, confidence: float) -> str:
    if disease == "Normal Eye":
        return "Low"
    if disease == "Diabetic Retinopathy" or disease == "Glaucoma":
        return "High" if confidence >= 70 else "Medium"
    if disease == "Cataract":
        return "High" if confidence >= 90 else "Medium"
    return "Medium"


def build_prediction_payload(disease: str, confidence: float, risk: str, probabilities: np.ndarray) -> dict[str, Any]:
    profile = DISEASE_PROFILES[disease]
    immediate_consultation = disease != "Normal Eye" and risk == "High"

    return {
        "disease": disease,
        "confidence": confidence,
        "risk": risk,
        "description": profile["description"],
        "possible_causes": profile["causes"],
        "symptoms": profile["symptoms"],
        "recommendation": profile["recommendation"],
        "immediate_consultation": immediate_consultation,
        "probabilities": [
            {"disease": label, "value": round(float(value * 100.0), 2)}
            for label, value in zip(DISEASES, probabilities, strict=True)
        ],
    }


def make_face_vector(image: Image.Image) -> np.ndarray:
    resized = ImageOps.fit(image.convert("RGB"), (160, 160), method=Image.Resampling.LANCZOS)
    array = np.asarray(resized, dtype=np.float32) / 255.0
    return np.array(
        [
            float(array.mean()),
            float(array.std()),
            float(array[:, :, 0].mean()),
            float(array[:, :, 1].mean()),
            float(array[:, :, 2].mean()),
        ],
        dtype=np.float32,
    )


def classify_face_shape(image: Image.Image) -> dict[str, Any]:
    vector = make_face_vector(image)
    if FACE_SHAPE_MODEL is not None:
        try:
            predicted = FACE_SHAPE_MODEL.predict([vector])[0]
            shape = str(predicted).title()
            return build_face_payload(shape, 90.0)
        except Exception:
            pass

    if mp is not None:
        try:
            return classify_face_shape_with_mediapipe(image)
        except Exception:
            pass

    return classify_face_shape_with_opencv(image)


def landmark_point(landmarks: Any, index: int) -> tuple[float, float]:
    landmark = landmarks.landmark[index]
    return float(landmark.x), float(landmark.y)


def distance(point_a: tuple[float, float], point_b: tuple[float, float]) -> float:
    return math.dist(point_a, point_b)


def classify_face_shape_with_mediapipe(image: Image.Image) -> dict[str, Any]:
    face_mesh = mp.solutions.face_mesh.FaceMesh(
        static_image_mode=True,
        max_num_faces=1,
        refine_landmarks=True,
        min_detection_confidence=0.5,
    )
    results = face_mesh.process(np.asarray(image.convert("RGB")))
    if not results.multi_face_landmarks:
        return classify_face_shape_with_opencv(image)

    landmarks = results.multi_face_landmarks[0]
    forehead = distance(landmark_point(landmarks, 10), landmark_point(landmarks, 152))
    cheek_width = distance(landmark_point(landmarks, 234), landmark_point(landmarks, 454))
    forehead_width = distance(landmark_point(landmarks, 54), landmark_point(landmarks, 284))
    jaw_width = distance(landmark_point(landmarks, 172), landmark_point(landmarks, 397))

    return classify_face_from_measurements(forehead, cheek_width, forehead_width, jaw_width)


def classify_face_shape_with_opencv(image: Image.Image) -> dict[str, Any]:
    if cv2 is None:
        return build_face_payload("Oval", 72.0)

    cv_image = cv2.cvtColor(np.asarray(image.convert("RGB")), cv2.COLOR_RGB2BGR)
    classifier = cv2.CascadeClassifier(cv2.data.haarcascades + "haarcascade_frontalface_default.xml")
    faces = classifier.detectMultiScale(cv_image, 1.1, 5)
    if len(faces) == 0:
        width, height = image.size
        return classify_face_from_measurements(height, width, width * 0.9, width * 0.85)

    x, y, width, height = max(faces, key=lambda item: item[2] * item[3])
    face_region = cv_image[y : y + height, x : x + width]
    gray = cv2.cvtColor(face_region, cv2.COLOR_BGR2GRAY)
    top = gray[: max(1, height // 3), :]
    middle = gray[max(1, height // 3) : max(2, (2 * height) // 3), :]
    bottom = gray[max(1, (2 * height) // 3) :, :]

    forehead_width = float(np.mean(np.sum(top < np.mean(top), axis=0))) + width * 0.35
    cheek_width = float(np.mean(np.sum(middle < np.mean(middle), axis=0))) + width * 0.45
    jaw_width = float(np.mean(np.sum(bottom < np.mean(bottom), axis=0))) + width * 0.30
    face_length = float(height)
    return classify_face_from_measurements(face_length, cheek_width, forehead_width, jaw_width)


def classify_face_from_measurements(face_length: float, cheek_width: float, forehead_width: float, jaw_width: float) -> dict[str, Any]:
    ratio = face_length / max(cheek_width, 0.001)
    balance = forehead_width / max(jaw_width, 0.001)
    cheek_dominance = cheek_width / max(max(forehead_width, jaw_width), 0.001)

    if ratio >= 1.32 and 0.92 <= balance <= 1.15 and 0.96 <= cheek_dominance <= 1.15:
        return build_face_payload("Oval", 91.0)
    if ratio < 1.22 and balance < 1.08:
        return build_face_payload("Round", 88.0)
    if ratio >= 1.28 and 0.94 <= balance <= 1.08 and cheek_dominance < 1.08:
        return build_face_payload("Square", 84.0)
    if forehead_width > cheek_width * 1.04 and jaw_width < cheek_width * 0.92:
        return build_face_payload("Heart", 82.0)
    return build_face_payload("Diamond", 79.0)


def build_face_payload(shape: str, confidence: float) -> dict[str, Any]:
    recommendations = {
        "Oval": {
            "frame_type": "Rectangular, aviator, or softly squared frames",
            "frame_color": "Deep burgundy, matte black, gold accent",
            "brands": ["Ray-Ban", "Titan", "Oakley"],
            "preview_images": [
                {"label": "Aviator Red", "swatch": "linear-gradient(135deg, #c62828, #7f1d1d)"},
                {"label": "Modern Rectangle", "swatch": "linear-gradient(135deg, #3b82f6, #1d4ed8)"},
            ],
        },
        "Round": {
            "frame_type": "Angular rectangle and geometric frames",
            "frame_color": "Dark red, graphite, espresso",
            "brands": ["Lenskart", "Ray-Ban", "Moscot"],
            "preview_images": [
                {"label": "Geometric Bold", "swatch": "linear-gradient(135deg, #ef5350, #7f1d1d)"},
                {"label": "Sharp Square", "swatch": "linear-gradient(135deg, #1f2937, #111827)"},
            ],
        },
        "Square": {
            "frame_type": "Round, oval, or thin rimmed frames",
            "frame_color": "Champagne, burgundy, soft rose",
            "brands": ["Prada", "Titan Eye+", "Fastrack"],
            "preview_images": [
                {"label": "Soft Oval", "swatch": "linear-gradient(135deg, #fda4af, #be123c)"},
                {"label": "Rimless Classic", "swatch": "linear-gradient(135deg, #f8fafc, #e2e8f0)"},
            ],
        },
        "Heart": {
            "frame_type": "Bottom-heavy, rimless, or light-colored frames",
            "frame_color": "Warm tortoise, wine, neutral crystal",
            "brands": ["Gucci", "Tiffany", "H&M Eyewear"],
            "preview_images": [
                {"label": "Light Rimless", "swatch": "linear-gradient(135deg, #fecdd3, #fb7185)"},
                {"label": "Balanced Cat-Eye", "swatch": "linear-gradient(135deg, #7f1d1d, #ec4899)"},
            ],
        },
        "Diamond": {
            "frame_type": "Oval, cat-eye, or browline frames",
            "frame_color": "Burgundy, pearl, polished steel",
            "brands": ["Maui Jim", "Oakley", "Carrera"],
            "preview_images": [
                {"label": "Cat-Eye Glow", "swatch": "linear-gradient(135deg, #f43f5e, #7c2d12)"},
                {"label": "Oval Refined", "swatch": "linear-gradient(135deg, #e5e7eb, #9ca3af)"},
            ],
        },
    }

    recommendation = recommendations[shape]
    return {
        "face_shape": shape,
        "confidence": confidence,
        "frame_type": recommendation["frame_type"],
        "frame_color": recommendation["frame_color"],
        "brands": recommendation["brands"],
        "preview_images": recommendation["preview_images"],
        "description": f"A {shape.lower()} face is best balanced with {recommendation['frame_type'].lower()}.",
    }


def parse_patient_context() -> dict[str, Any]:
    payload = request.get_json(silent=True) or {}
    form = request.form
    return {
        "patient_name": payload.get("patient_name") or form.get("patient_name") or "Anonymous",
        "age": payload.get("age") or form.get("age") or None,
        "gender": payload.get("gender") or form.get("gender") or "",
        "email": payload.get("email") or form.get("email") or "",
    }


def store_scan(result: dict[str, Any], source: str, patient: dict[str, Any]) -> None:
    consultation_needed = 1 if result["immediate_consultation"] else 0
    with get_connection() as connection:
        connection.execute(
            """
            INSERT INTO scan_history
            (patient_name, age, gender, disease, confidence, risk, source, consultation_needed, created_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                patient.get("patient_name") or "Anonymous",
                int(patient["age"]) if str(patient.get("age") or "").isdigit() else None,
                patient.get("gender") or "",
                result["disease"],
                float(result["confidence"]),
                result["risk"],
                source,
                consultation_needed,
                datetime.now(timezone.utc).isoformat(),
            ),
        )


def get_recent_activity(limit: int = 6) -> list[dict[str, Any]]:
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT patient_name, disease, confidence, risk, source, created_at
            FROM scan_history
            ORDER BY datetime(created_at) DESC, id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()
    activity = []
    for row in rows:
        activity.append(
            {
                "title": f"{row['patient_name']} scanned {row['disease']}",
                "subtitle": f"{row['source'].title()} scan - {row['confidence']:.1f}% confidence",
                "risk": row["risk"],
                "time": row["created_at"],
            }
        )
    return activity


def stats_payload() -> dict[str, Any]:
    with get_connection() as connection:
        total_scans = connection.execute("SELECT COUNT(*) FROM scan_history").fetchone()[0]
        healthy_eyes = connection.execute("SELECT COUNT(*) FROM scan_history WHERE disease = 'Normal Eye'").fetchone()[0]
        disease_rows = connection.execute(
            "SELECT disease, COUNT(*) AS count FROM scan_history GROUP BY disease ORDER BY count DESC"
        ).fetchall()
        day_rows = connection.execute(
            """
            SELECT substr(created_at, 1, 10) AS day, COUNT(*) AS count
            FROM scan_history
            WHERE datetime(created_at) >= datetime('now', '-6 days')
            GROUP BY day
            ORDER BY day ASC
            """
        ).fetchall()

    disease_counts = {row["disease"]: row["count"] for row in disease_rows}
    last_days = [(datetime.now(timezone.utc).date() - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    trend_lookup = {row["day"]: row["count"] for row in day_rows}
    scan_trend = [{"label": day, "value": int(trend_lookup.get(day, 0))} for day in last_days]
    disease_distribution = [{"label": disease, "value": int(disease_counts.get(disease, 0))} for disease in DISEASES]

    return {
        "totalScans": int(total_scans),
        "healthyEyes": int(healthy_eyes),
        "diseasesDetected": int(total_scans - healthy_eyes),
        "hospitalSearches": get_metric("hospital_searches"),
        "reportsDownloaded": get_metric("reports_downloaded"),
        "scanTrend": scan_trend,
        "diseaseDistribution": disease_distribution,
        "recentActivity": get_recent_activity(),
    }


def filtered_hospitals() -> list[dict[str, Any]]:
    city = (request.args.get("city") or request.args.get("search") or "").strip().lower()
    state = (request.args.get("state") or "").strip().lower()
    district = (request.args.get("district") or "").strip().lower()

    with get_connection() as connection:
        rows = connection.execute(
            "SELECT name, address, city, state, district, rating, phone, distance_km, open_hours, website FROM hospitals"
        ).fetchall()

    def matches(row: sqlite3.Row) -> bool:
        text = " ".join([row["name"], row["address"], row["city"], row["state"], row["district"]]).lower()
        if city and city not in text:
            return False
        if state and state not in text:
            return False
        if district and district not in text:
            return False
        return True

    hospitals = [dict(row) for row in rows if matches(row)]
    hospitals.sort(key=lambda item: (item["distance_km"], -item["rating"]))

    if city or state or district:
        increment_metric("hospital_searches")

    for hospital in hospitals:
        hospital["directions_url"] = f"https://www.google.com/maps/search/?api=1&query={hospital['name']} {hospital['city']}"
        hospital["website_url"] = hospital["website"]

    return hospitals[:8]


def tips_payload() -> list[dict[str, Any]]:
    tips = []
    for index, (category, tip) in enumerate(EYE_CARE_TIPS, start=1):
        tips.append(
            {
                "id": index,
                "category": category,
                "title": f"Tip {index:02d}",
                "tip": tip,
            }
        )
    return tips


def pdf_bytes(patient: dict[str, Any], result: dict[str, Any]) -> tuple[bytes, str]:
    if not REPORTLAB_AVAILABLE:
        raise RuntimeError("PDF generation dependencies are not installed.")

    filename = f"VisionScan_Report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"
    buffer = io.BytesIO()
    document = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        rightMargin=18 * mm,
        leftMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
    )

    styles = getSampleStyleSheet()
    styles.add(
        ParagraphStyle(
            name="VisionScanTitle",
            parent=styles["Title"],
            fontName="Helvetica-Bold",
            fontSize=24,
            textColor=colors.HexColor("#7f1d1d"),
            alignment=TA_CENTER,
            spaceAfter=8,
        )
    )
    styles.add(
        ParagraphStyle(
            name="VisionScanBody",
            parent=styles["BodyText"],
            fontName="Helvetica",
            fontSize=10.5,
            leading=14,
            textColor=colors.HexColor("#3f1d1d"),
        )
    )
    styles.add(
        ParagraphStyle(
            name="VisionScanSection",
            parent=styles["Heading2"],
            fontName="Helvetica-Bold",
            fontSize=14,
            textColor=colors.HexColor("#b91c1c"),
            spaceBefore=6,
            spaceAfter=6,
        )
    )

    story: list[Any] = []
    story.append(Paragraph("VisionScan AI Eye Health Report", styles["VisionScanTitle"]))
    story.append(Paragraph("Premium eye screening summary generated by VisionScan", styles["VisionScanBody"]))
    story.append(Spacer(1, 10))

    patient_rows = [
        ["Patient Name", patient.get("patient_name") or "Anonymous"],
        ["Age", str(patient.get("age") or "-")],
        ["Gender", patient.get("gender") or "-"],
        ["Scan Date", datetime.now().strftime("%d %b %Y, %I:%M %p")],
    ]
    patient_table = Table(patient_rows, colWidths=[52 * mm, 112 * mm])
    patient_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#fbe4e4")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#4c1d1d")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#f1b0b0")),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("LEADING", (0, 0), (-1, -1), 13),
                ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.whitesmoke, colors.HexColor("#fff7f7")]),
            ]
        )
    )

    result_rows = [
        ["Prediction", result["disease"]],
        ["Confidence", f"{result['confidence']:.2f}%"],
        ["Risk Level", result["risk"]],
        ["Immediate Consultation", "Yes" if result["immediate_consultation"] else "No"],
    ]
    result_table = Table(result_rows, colWidths=[58 * mm, 106 * mm])
    result_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (0, -1), colors.HexColor("#fde2e2")),
                ("TEXTCOLOR", (0, 0), (-1, -1), colors.HexColor("#4c1d1d")),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#f0b3b3")),
                ("FONTNAME", (0, 0), (-1, -1), "Helvetica"),
                ("FONTSIZE", (0, 0), (-1, -1), 10),
                ("ROWBACKGROUNDS", (0, 0), (-1, -1), [colors.white, colors.HexColor("#fff4f4")]),
            ]
        )
    )

    story.append(Paragraph("Patient Details", styles["VisionScanSection"]))
    story.append(patient_table)
    story.append(Spacer(1, 8))
    story.append(Paragraph("Prediction Summary", styles["VisionScanSection"]))
    story.append(result_table)
    story.append(Spacer(1, 10))
    story.append(Paragraph(f"Description: {result['description']}", styles["VisionScanBody"]))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"Possible Causes: {', '.join(result['possible_causes'])}", styles["VisionScanBody"]))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"Symptoms: {', '.join(result['symptoms'])}", styles["VisionScanBody"]))
    story.append(Spacer(1, 4))
    story.append(Paragraph(f"Recommended Action: {result['recommendation']}", styles["VisionScanBody"]))
    story.append(Spacer(1, 12))

    probability_rows = [[item["disease"], f"{item['value']:.2f}%"] for item in result["probabilities"]]
    probability_table = Table([["Disease", "Probability"], *probability_rows], colWidths=[100 * mm, 64 * mm])
    probability_table.setStyle(
        TableStyle(
            [
                ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#b91c1c")),
                ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
                ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#f1b0b0")),
                ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#fff6f6")]),
            ]
        )
    )
    story.append(Paragraph("Probability Distribution", styles["VisionScanSection"]))
    story.append(probability_table)

    def add_header(canvas: Any, _doc: Any) -> None:
        canvas.saveState()
        canvas.setFillColor(colors.HexColor("#7f1d1d"))
        canvas.rect(0, A4[1] - 16 * mm, A4[0], 16 * mm, fill=1, stroke=0)
        canvas.setFillColor(colors.white)
        canvas.setFont("Helvetica-Bold", 10)
        canvas.drawString(18 * mm, A4[1] - 10 * mm, "VisionScan AI Powered Eye Health Detector")
        canvas.setFont("Helvetica", 8.5)
        canvas.drawRightString(A4[0] - 18 * mm, A4[1] - 10 * mm, "Confidential screening summary")
        canvas.restoreState()

    document.build(story, onFirstPage=add_header, onLaterPages=add_header)
    pdf = buffer.getvalue()
    buffer.close()
    return pdf, filename


def make_report_filename() -> str:
    return f"VisionScan_Report_{datetime.now().strftime('%Y%m%d_%H%M%S')}.pdf"


@app.route("/")
def index() -> Any:
    return send_from_directory(FRONTEND_DIR, "home.html")


@app.route("/predict", methods=["POST"])
def predict() -> Any:
    image, _filename = image_from_request()
    if image is None:
        return jsonify({"error": "Please upload an eye image."}), 400

    patient = parse_patient_context()
    prediction = model_eye_prediction(image) or heuristic_eye_prediction(image)
    store_scan(prediction, "upload", patient)
    return jsonify(prediction)


@app.route("/webcam", methods=["POST"])
def webcam_predict() -> Any:
    image, _filename = image_from_request()
    if image is None:
        return jsonify({"error": "Please capture a webcam frame first."}), 400

    patient = parse_patient_context()
    prediction = model_eye_prediction(image) or heuristic_eye_prediction(image)
    store_scan(prediction, "webcam", patient)
    return jsonify(prediction)


@app.route("/face-shape", methods=["POST"])
def face_shape() -> Any:
    image, _filename = image_from_request()
    if image is None:
        return jsonify({"error": "Please upload a face photo."}), 400

    payload = classify_face_shape(image)
    return jsonify(payload)


@app.route("/hospitals", methods=["GET"])
def hospitals() -> Any:
    return jsonify({"hospitals": filtered_hospitals()})


@app.route("/tips", methods=["GET"])
def tips() -> Any:
    return jsonify({"tips": tips_payload()})


@app.route("/stats", methods=["GET"])
def stats() -> Any:
    return jsonify(stats_payload())


@app.route("/history", methods=["GET"])
def history() -> Any:
    limit = int(request.args.get("limit", "12"))
    with get_connection() as connection:
        rows = connection.execute(
            """
            SELECT patient_name, age, gender, disease, confidence, risk, source, consultation_needed, created_at
            FROM scan_history
            ORDER BY datetime(created_at) DESC, id DESC
            LIMIT ?
            """,
            (limit,),
        ).fetchall()

    return jsonify(
        {
            "history": [
                {
                    "patient_name": row["patient_name"],
                    "age": row["age"],
                    "gender": row["gender"],
                    "disease": row["disease"],
                    "confidence": row["confidence"],
                    "risk": row["risk"],
                    "source": row["source"],
                    "consultation_needed": bool(row["consultation_needed"]),
                    "created_at": row["created_at"],
                }
                for row in rows
            ]
        }
    )


@app.route("/generate-report", methods=["POST"])
def generate_report() -> Any:
    if not REPORTLAB_AVAILABLE:
        return jsonify({"error": "PDF generation requires reportlab."}), 500

    payload = request.get_json(silent=True) or {}
    patient = payload.get("patient") or payload
    result = payload.get("result") or payload
    if not result or "disease" not in result:
        return jsonify({"error": "A prediction result is required to generate the report."}), 400

    pdf, filename = pdf_bytes(patient, result)
    increment_metric("reports_downloaded")

    return send_file(
        io.BytesIO(pdf),
        mimetype="application/pdf",
        as_attachment=True,
        download_name=filename,
        max_age=0,
    )


@app.route("/reports/<path:filename>")
def serve_report(filename: str) -> Any:
    return send_from_directory(REPORTS_DIR, filename, as_attachment=True)


@app.route("/api/hospitals/seed", methods=["POST"])
def seed_hospitals() -> Any:
    init_db()
    return jsonify({"status": "ok"})


init_db()
load_optional_models()


if __name__ == "__main__":
    debug_mode = os.environ.get("FLASK_DEBUG", "1") == "1"
    port = int(os.environ.get("PORT", "5000"))
    app.run(host="0.0.0.0", port=port, debug=debug_mode)
