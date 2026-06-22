# Sentiment Analysis

Full-stack sentiment analysis application using **FastAPI** + **TweetNLP** (backend) and a **glassmorphism-themed** frontend with interactive Chart.js dashboards.

## Features

1. **Single Text Analysis** — Enter text and get sentiment (Positive / Negative / Neutral) with probability bars
2. **PDF Bulk Analysis** — Upload a PDF with reviews, get an interactive dashboard with charts and per-review labels
3. **CSV Bulk Analysis** — Upload a CSV file with the same full dashboard experience

## Project Structure

```
SentimentAnalysis/
├── backend/
│   ├── main.py           # FastAPI app (3 endpoints)
│   ├── utils.py           # PDF/CSV parsing helpers
│   └── requirements.txt   # Python dependencies
└── frontend/
    ├── index.html          # UI with tabs
    ├── style.css           # Glassmorphism theme
    └── script.js           # API integration + Chart.js
```

## Setup & Run

### Backend

```bash
cd backend

# Create virtual environment (optional but recommended)
python -m venv venv
venv\Scripts\activate        # Windows
# source venv/bin/activate   # macOS/Linux

# Install dependencies
pip install -r requirements.txt

# Start the server
uvicorn main:app --reload
```

The API will be available at `http://127.0.0.1:8000`.

### Frontend

Open `frontend/index.html` in your browser. You can use **VS Code Live Server** or simply double-click the file.

> **Note:** Make sure the backend is running before using the frontend.

## API Endpoints

| Method | Endpoint        | Description                     |
|--------|-----------------|---------------------------------|
| GET    | `/`             | Health check                    |
| POST   | `/analyze`      | Single text sentiment analysis  |
| POST   | `/analyze/pdf`  | PDF file bulk analysis          |
| POST   | `/analyze/csv`  | CSV file bulk analysis          |

## Tech Stack

- **Backend:** FastAPI, TweetNLP (cardiffnlp), PyMuPDF, Pandas
- **Frontend:** HTML, CSS (glassmorphism), JavaScript, Chart.js
- **Model:** `cardiffnlp/twitter-roberta-base-sentiment-latest` via tweetnlp
