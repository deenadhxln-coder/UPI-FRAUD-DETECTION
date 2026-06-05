# UPI Fraud Detection System
Full-stack ML application: **FastAPI + Random Forest + React + Vite**

## Architecture

```
upi-fraud-detection/
├── backend/
│   ├── main.py                  ← FastAPI app + ML model
│   ├── requirements.txt
│   └── sample_transactions.csv  ← Test CSV for batch upload
└── frontend/
    ├── src/
    │   ├── App.jsx
    │   ├── App.css
    │   ├── api.js               ← Backend API calls
    │   └── components/
    │       ├── Dashboard.jsx
    │       ├── PredictForm.jsx
    │       ├── BatchUpload.jsx
    │       └── ModelInfo.jsx
    ├── index.html
    ├── vite.config.js
    └── package.json
```

## Quick Start

### 1. Backend (FastAPI)
```bash
cd backend
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```
API docs available at: http://localhost:8000/docs

### 2. Frontend (React + Vite)
```bash
cd frontend
npm install
npm run dev
```
App available at: http://localhost:3000

## API Endpoints

| Method | Path | Description |
|--------|------|-------------|
| GET | `/` | Health check |
| GET | `/model-info` | Feature importances & config |
| POST | `/predict` | Single transaction JSON |
| POST | `/predict-batch` | CSV file upload |
| GET | `/analytics/summary` | Dashboard data |

## POST /predict — Request Body

```json
{
  "amount": 98500.0,
  "hour_of_day": 2,
  "txn_per_day": 45,
  "device_age_days": 1,
  "new_beneficiary": 1,
  "location_mismatch": 1,
  "failed_attempts": 3,
  "txn_type": "P2P",
  "bank": "PNB",
  "velocity_score": 0.95
}
```

## POST /predict — Response

```json
{
  "fraud_probability": 0.87,
  "is_fraud": 1,
  "risk_level": "HIGH",
  "top_factors": [
    {"feature": "Amount", "importance": 0.31},
    {"feature": "Velocity Score", "importance": 0.22},
    {"feature": "Txn/Day", "importance": 0.14}
  ],
  "input": { ... }
}
```

## ML Model Details

- **Algorithm**: Random Forest Classifier (sklearn)
- **Trees**: 200 estimators, max depth 12
- **Class weight**: balanced (handles 15% fraud rate)
- **Training**: 5,000 synthetic UPI transactions generated at startup
- **Features**: amount, hour_of_day, txn_per_day, device_age_days, new_beneficiary, location_mismatch, failed_attempts, txn_type, bank, velocity_score

## Fraud Detection Heuristics (reflected in synthetic data)

| Signal | Weight |
|--------|--------|
| Very small (< ₹1) or very large (> ₹50K) amounts | High |
| Late night transactions (12AM–4AM, 11PM) | High |
| High transaction velocity (> 20 txns/day) | High |
| New device (< 3 days old) | High |
| New beneficiary + location mismatch | High |
| Multiple failed PIN/OTP attempts | Medium |
| High velocity score | High |

## CSV Format for Batch Upload

```csv
amount,hour_of_day,txn_per_day,device_age_days,new_beneficiary,location_mismatch,failed_attempts,txn_type,bank,velocity_score
1500,14,3,365,0,0,0,P2P,HDFC,0.12
98500,2,45,1,1,1,3,P2P,PNB,0.95
```
Use `backend/sample_transactions.csv` to test batch upload.
