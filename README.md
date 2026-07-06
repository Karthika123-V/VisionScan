# VisionScan

VisionScan is a premium red-themed AI eye health web application built with Flask, OpenCV, TensorFlow/Keras, Pillow, NumPy, and SQLite.

## Features

- AI eye disease detection for Cataract, Diabetic Retinopathy, Glaucoma, and Normal Eye
- Webcam and image upload workflows
- PDF report generation
- Nearby eye hospital search backed by SQLite
- Spectacle frame recommendation by face shape
- Eye care tips carousel
- Dashboard with scan analytics and Chart.js visualizations
- Dark mode, voice guidance, and multilingual UI controls

## Folder Structure

```text
VisionScan/
frontend/
  index.html
  css/
    style.css
  js/
    script.js
  images/
backend/
  app.py
  model/
    eye_model.h5
    face_shape_model.pkl
    hospital.db
  reports/
requirements.txt
README.md
```

## Setup

1. Create and activate a Python environment.
2. Install dependencies:

```bash
pip install -r requirements.txt
```

3. Run the Flask backend:

```bash
python backend/app.py
```

4. Open the app in your browser:

```text
http://127.0.0.1:5000
```

## API Endpoints

- `POST /predict`
- `POST /webcam`
- `POST /face-shape`
- `GET /hospitals`
- `GET /tips`
- `GET /stats`
- `POST /generate-report`

## Model Notes

- If `backend/model/eye_model.h5` exists, VisionScan will load the TensorFlow model automatically.
- If `backend/model/face_shape_model.pkl` exists, VisionScan will use it for face-shape inference.
- If the models are not present, the app falls back to deterministic heuristic logic so the UI still works.

## Report Output

PDF reports are generated into memory and served for download. Generated report history is recorded in SQLite.

## Important

This application provides screening and educational guidance only. It is not a substitute for a licensed ophthalmologist.
