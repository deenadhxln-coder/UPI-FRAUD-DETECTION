# main.py — UPI Fraud Detection API v2.0
from fastapi import FastAPI, UploadFile, File, HTTPException, Depends, WebSocket, WebSocketDisconnect, BackgroundTasks
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import OAuth2PasswordBearer, OAuth2PasswordRequestForm
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
import pandas as pd
import numpy as np
from sklearn.ensemble import RandomForestClassifier
from sklearn.preprocessing import LabelEncoder
import io, sqlite3, hashlib, secrets, smtplib, datetime
from typing import Optional, List
from email.mime.text import MIMEText
from email.mime.multipart import MIMEMultipart
import jwt as pyjwt
import warnings
warnings.filterwarnings("ignore")

# ─── Config ──────────────────────────────────────────────────────────────────
SECRET_KEY = "upi-fraud-secret-key-change-in-production"
ALGORITHM  = "HS256"
TOKEN_EXPIRE_HOURS = 24
SMTP_HOST     = "smtp.gmail.com"
SMTP_PORT     = 587
SMTP_USER     = "deena49735@gmail.com"   # Set your Gmail address here
SMTP_PASSWORD = "cgle rrze dmlq zedt"   # Set your Gmail App Password here

# ─── App Setup ───────────────────────────────────────────────────────────────
app = FastAPI(title="UPI Fraud Detection API", version="2.0.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://localhost:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)
oauth2_scheme = OAuth2PasswordBearer(tokenUrl="/auth/login")

# ─── Database ────────────────────────────────────────────────────────────────
DB_PATH = "fraud_detection.db"

def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn

def init_db():
    conn = get_db()
    c = conn.cursor()
    c.execute("""CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        email TEXT UNIQUE NOT NULL,
        password_hash TEXT NOT NULL,
        alert_email TEXT,
        whatsapp_number TEXT,
        created_at TEXT DEFAULT (datetime('now'))
    )""")
    c.execute("""CREATE TABLE IF NOT EXISTS transactions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER,
        txn_id TEXT,
        amount REAL, hour_of_day INTEGER, txn_per_day INTEGER,
        device_age_days INTEGER, new_beneficiary INTEGER,
        location_mismatch INTEGER, failed_attempts INTEGER,
        txn_type TEXT, bank TEXT, velocity_score REAL,
        fraud_probability REAL, is_fraud INTEGER, risk_level TEXT,
        created_at TEXT DEFAULT (datetime('now')),
        FOREIGN KEY (user_id) REFERENCES users(id)
    )""")
    conn.commit()
    conn.close()

init_db()

# ─── ML Model ────────────────────────────────────────────────────────────────
def generate_synthetic_data(n=5000):
    np.random.seed(42)
    data = []
    for _ in range(n):
        is_fraud = np.random.rand() < 0.15
        if is_fraud:
            amount = np.random.choice([np.random.uniform(0.01,1), np.random.uniform(50000,200000), np.random.uniform(9999,10001)])
            hour = np.random.choice([0,1,2,3,23])
            txn_per_day = np.random.randint(20,100)
            device_age = np.random.randint(0,3)
            new_bene = 1; loc_mismatch = np.random.choice([0,1],p=[0.2,0.8])
            failed = np.random.randint(2,6)
            txn_type = np.random.choice(["P2P","P2M","QR"],p=[0.5,0.3,0.2])
            bank = np.random.choice(["HDFC","SBI","ICICI","AXIS","PNB"])
            velocity = np.random.uniform(0.7,1.0)
        else:
            amount = min(np.random.lognormal(7,1.5),49999)
            hour = np.random.randint(8,22); txn_per_day = np.random.randint(1,10)
            device_age = np.random.randint(30,1000)
            new_bene = np.random.choice([0,1],p=[0.85,0.15])
            loc_mismatch = np.random.choice([0,1],p=[0.9,0.1])
            failed = np.random.randint(0,2)
            txn_type = np.random.choice(["P2P","P2M","QR","BILL"],p=[0.4,0.3,0.2,0.1])
            bank = np.random.choice(["HDFC","SBI","ICICI","AXIS","KOTAK","PNB"])
            velocity = np.random.uniform(0.0,0.4)
        data.append({"amount":round(amount,2),"hour_of_day":hour,"txn_per_day":txn_per_day,
                     "device_age_days":device_age,"new_beneficiary":new_bene,"location_mismatch":loc_mismatch,
                     "failed_attempts":failed,"txn_type":txn_type,"bank":bank,
                     "velocity_score":round(velocity,4),"is_fraud":int(is_fraud)})
    return pd.DataFrame(data)

def train_model():
    df = generate_synthetic_data(5000)
    le_type = LabelEncoder(); le_bank = LabelEncoder()
    df["txn_type_enc"] = le_type.fit_transform(df["txn_type"])
    df["bank_enc"] = le_bank.fit_transform(df["bank"])
    features = ["amount","hour_of_day","txn_per_day","device_age_days","new_beneficiary",
                "location_mismatch","failed_attempts","txn_type_enc","bank_enc","velocity_score"]
    model = RandomForestClassifier(n_estimators=200,max_depth=12,min_samples_leaf=5,
                                   class_weight="balanced",random_state=42,n_jobs=-1)
    model.fit(df[features], df["is_fraud"])
    return model, le_type, le_bank, features

print("🔄 Training Random Forest model...")
MODEL, LE_TYPE, LE_BANK, FEATURES = train_model()
print("✅ Model ready!")

# ─── Auth Helpers ─────────────────────────────────────────────────────────────
def hash_password(pw): return hashlib.sha256(pw.encode()).hexdigest()
def verify_password(pw, hashed): return hash_password(pw) == hashed

def create_token(user_id, username):
    payload = {"sub": str(user_id), "username": username,
               "exp": datetime.datetime.utcnow() + datetime.timedelta(hours=TOKEN_EXPIRE_HOURS)}
    return pyjwt.encode(payload, SECRET_KEY, algorithm=ALGORITHM)

def get_current_user(token: str = Depends(oauth2_scheme)):
    try:
        payload = pyjwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        return {"id": int(payload["sub"]), "username": payload["username"]}
    except:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

# ─── ML Helpers ───────────────────────────────────────────────────────────────
def encode_input(txn):
    try: te = LE_TYPE.transform([txn["txn_type"]])[0]
    except: te = 0
    try: be = LE_BANK.transform([txn["bank"]])[0]
    except: be = 0
    return np.array([txn["amount"],txn["hour_of_day"],txn["txn_per_day"],txn["device_age_days"],
                     txn["new_beneficiary"],txn["location_mismatch"],txn["failed_attempts"],te,be,
                     txn["velocity_score"]]).reshape(1,-1)

def build_result(txn_dict, idx=None):
    prob = MODEL.predict_proba(encode_input(txn_dict))[0][1]
    pred = int(prob >= 0.5)
    risk = "HIGH" if prob >= 0.7 else "MEDIUM" if prob >= 0.4 else "LOW"
    fi   = MODEL.feature_importances_
    names = ["Amount","Hour","Txn/Day","Device Age","New Beneficiary","Location Mismatch","Failed Attempts","Txn Type","Bank","Velocity"]
    top  = sorted(zip(names,fi),key=lambda x:-x[1])[:3]
    res  = {"fraud_probability":round(float(prob),4),"is_fraud":pred,"risk_level":risk,
            "top_factors":[{"feature":f,"importance":round(float(i),4)} for f,i in top],"input":txn_dict}
    if idx is not None: res["row_index"] = idx
    return res

def save_transaction(user_id, txn, result):
    conn = get_db()
    txn_id = secrets.token_hex(6).upper()
    conn.execute("""INSERT INTO transactions
        (user_id,txn_id,amount,hour_of_day,txn_per_day,device_age_days,new_beneficiary,
         location_mismatch,failed_attempts,txn_type,bank,velocity_score,fraud_probability,is_fraud,risk_level)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
        (user_id,txn_id,txn["amount"],txn["hour_of_day"],txn["txn_per_day"],txn["device_age_days"],
         txn["new_beneficiary"],txn["location_mismatch"],txn["failed_attempts"],txn["txn_type"],
         txn["bank"],txn["velocity_score"],result["fraud_probability"],result["is_fraud"],result["risk_level"]))
    conn.commit(); conn.close()
    return txn_id

# ─── WhatsApp (Twilio) ───────────────────────────────────────────────────────
TWILIO_ACCOUNT_SID = ""   # Your Twilio Account SID
TWILIO_AUTH_TOKEN  = ""   # Your Twilio Auth Token
TWILIO_WHATSAPP_FROM = "whatsapp:+14155238886"  # Twilio sandbox number

def send_whatsapp_alert(to_number: str, txn: dict, result: dict, txn_id: str):
    if not TWILIO_ACCOUNT_SID or not TWILIO_AUTH_TOKEN:
        print(f"[WHATSAPP] Alert for {txn_id} (Twilio not configured)")
        return
    try:
        from twilio.rest import Client
        client = Client(TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN)
        body = (
            f"🚨 *UPI FRAUD ALERT*\n\n"
            f"Transaction ID: {txn_id}\n"
            f"Amount: ₹{txn['amount']:,.2f}\n"
            f"Bank: {txn['bank']}\n"
            f"Type: {txn['txn_type']}\n"
            f"Fraud Probability: {result['fraud_probability']*100:.1f}%\n"
            f"Risk Level: 🔴 HIGH\n\n"
            f"Please review immediately in your Fraud Shield dashboard."
        )
        client.messages.create(
            body=body,
            from_=TWILIO_WHATSAPP_FROM,
            to=f"whatsapp:{to_number}"
        )
        print(f"[WHATSAPP] Alert sent to {to_number}")
    except ImportError:
        print("[WHATSAPP] twilio package not installed — run: pip install twilio")
    except Exception as e:
        print(f"[WHATSAPP ERROR] {e}")

# ─── Email ────────────────────────────────────────────────────────────────────
def send_email_alert(to_email, txn, result, txn_id):
    if not SMTP_USER or not SMTP_PASSWORD:
        print(f"[EMAIL] Alert for {txn_id} to {to_email} (SMTP not configured — set SMTP_USER/SMTP_PASSWORD in main.py)")
        return
    try:
        msg = MIMEMultipart("alternative")
        msg["Subject"] = f"🚨 HIGH RISK UPI Transaction — {txn_id}"
        msg["From"] = f"UPI Fraud Shield <{SMTP_USER}>"
        msg["To"] = to_email
        html = f"""<html><body style="font-family:Arial,sans-serif;background:#f5f5f5;padding:20px">
        <div style="max-width:500px;margin:auto;background:#fff;border-radius:8px;overflow:hidden">
          <div style="background:#ff3d71;padding:20px;color:#fff"><h2 style="margin:0">🚨 Fraud Alert</h2>
          <p style="margin:4px 0 0">Transaction ID: <b>{txn_id}</b></p></div>
          <div style="padding:20px"><table style="width:100%;border-collapse:collapse">
            <tr><td style="padding:8px;color:#666">Amount</td><td style="padding:8px;font-weight:bold">₹{txn['amount']:,.2f}</td></tr>
            <tr style="background:#f9f9f9"><td style="padding:8px;color:#666">Bank</td><td style="padding:8px">{txn['bank']}</td></tr>
            <tr><td style="padding:8px;color:#666">Fraud Probability</td><td style="padding:8px;color:#ff3d71;font-weight:bold">{result['fraud_probability']*100:.1f}%</td></tr>
            <tr style="background:#f9f9f9"><td style="padding:8px;color:#666">Risk Level</td>
            <td style="padding:8px"><span style="background:#ff3d71;color:#fff;padding:2px 10px;border-radius:20px;font-size:12px">HIGH</span></td></tr>
          </table></div></div></body></html>"""
        msg.attach(MIMEText(html,"html"))
        with smtplib.SMTP(SMTP_HOST, SMTP_PORT) as s:
            s.starttls(); s.login(SMTP_USER, SMTP_PASSWORD); s.sendmail(SMTP_USER, to_email, msg.as_string())
        print(f"[EMAIL] Sent to {to_email}")
    except Exception as e:
        print(f"[EMAIL ERROR] {e}")

# ─── WebSocket ────────────────────────────────────────────────────────────────
class ConnectionManager:
    def __init__(self): self.active: List[WebSocket] = []
    async def connect(self, ws):
        await ws.accept(); self.active.append(ws)
    def disconnect(self, ws):
        if ws in self.active: self.active.remove(ws)
    async def broadcast(self, data):
        dead = []
        for ws in self.active:
            try: await ws.send_json(data)
            except: dead.append(ws)
        for ws in dead: self.active.remove(ws)

ws_manager = ConnectionManager()

@app.websocket("/ws/alerts")
async def websocket_alerts(websocket: WebSocket):
    await ws_manager.connect(websocket)
    try:
        await websocket.send_json({"type":"connected","message":"Live alert feed connected",
                                   "timestamp":datetime.datetime.now().strftime("%H:%M:%S")})
        while True: await websocket.receive_text()
    except WebSocketDisconnect:
        ws_manager.disconnect(websocket)

# ─── Schemas ──────────────────────────────────────────────────────────────────
class RegisterRequest(BaseModel):
    username: str
    email: str
    password: str
    alert_email: Optional[str] = None
    whatsapp_number: Optional[str] = None

class TransactionInput(BaseModel):
    amount: float
    hour_of_day: int
    txn_per_day: int
    device_age_days: int
    new_beneficiary: int
    location_mismatch: int
    failed_attempts: int
    txn_type: str
    bank: str
    velocity_score: float

# ─── Auth Endpoints ───────────────────────────────────────────────────────────
@app.post("/auth/register")
def register(req: RegisterRequest):
    conn = get_db()
    try:
        conn.execute("INSERT INTO users (username,email,password_hash,alert_email,whatsapp_number) VALUES (?,?,?,?,?)",
                     (req.username, req.email, hash_password(req.password), req.alert_email or req.email, req.whatsapp_number))
        conn.commit()
        user = conn.execute("SELECT * FROM users WHERE username=?", (req.username,)).fetchone()
        return {"access_token": create_token(user["id"], user["username"]), "token_type":"bearer",
                "username": user["username"], "email": user["email"]}
    except sqlite3.IntegrityError:
        raise HTTPException(status_code=400, detail="Username or email already exists")
    finally: conn.close()

@app.post("/auth/login")
def login(form: OAuth2PasswordRequestForm = Depends()):
    conn = get_db()
    user = conn.execute("SELECT * FROM users WHERE username=?", (form.username,)).fetchone()
    conn.close()
    if not user or not verify_password(form.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    return {"access_token": create_token(user["id"], user["username"]), "token_type":"bearer",
            "username": user["username"], "email": user["email"]}

@app.get("/auth/me")
def me(current_user=Depends(get_current_user)):
    conn = get_db()
    user = conn.execute("SELECT id,username,email,alert_email,created_at FROM users WHERE id=?",
                        (current_user["id"],)).fetchone()
    conn.close(); return dict(user)

@app.put("/auth/whatsapp")
def update_whatsapp(body: dict, current_user=Depends(get_current_user)):
    number = body.get("whatsapp_number", "")
    conn = get_db()
    conn.execute("UPDATE users SET whatsapp_number=? WHERE id=?", (number, current_user["id"]))
    conn.commit(); conn.close()
    return {"message": "WhatsApp number updated", "whatsapp_number": number}

@app.put("/auth/alert-email")
def update_alert_email(body: dict, current_user=Depends(get_current_user)):
    email = body.get("alert_email","")
    conn = get_db()
    conn.execute("UPDATE users SET alert_email=? WHERE id=?", (email, current_user["id"]))
    conn.commit(); conn.close()
    return {"message":"Alert email updated","alert_email":email}

# ─── Predict ─────────────────────────────────────────────────────────────────
@app.get("/")
def root(): return {"message":"UPI Fraud Detection API v2","status":"running"}

@app.post("/predict")
async def predict(txn: TransactionInput, background_tasks: BackgroundTasks,
                  current_user=Depends(get_current_user)):
    txn_dict = txn.dict()
    result   = build_result(txn_dict)
    txn_id   = save_transaction(current_user["id"], txn_dict, result)
    result["txn_id"] = txn_id
    await ws_manager.broadcast({"type":"new_transaction","txn_id":txn_id,
                                 "amount":txn_dict["amount"],"bank":txn_dict["bank"],
                                 "risk_level":result["risk_level"],
                                 "fraud_probability":result["fraud_probability"],
                                 "timestamp":datetime.datetime.now().strftime("%H:%M:%S")})
    if result["risk_level"] == "HIGH":
        conn = get_db()
        user = conn.execute("SELECT alert_email, whatsapp_number FROM users WHERE id=?", (current_user["id"],)).fetchone()
        conn.close()
        if user and user["alert_email"]:
            background_tasks.add_task(send_email_alert, user["alert_email"], txn_dict, result, txn_id)
        if user and user["whatsapp_number"]:
            background_tasks.add_task(send_whatsapp_alert, user["whatsapp_number"], txn_dict, result, txn_id)
    return result

@app.post("/predict-batch")
async def predict_batch(file: UploadFile=File(...), background_tasks: BackgroundTasks=None,
                        current_user=Depends(get_current_user)):
    if not file.filename.endswith(".csv"):
        raise HTTPException(status_code=400, detail="Only CSV files supported")
    contents = await file.read()
    try: df = pd.read_csv(io.StringIO(contents.decode("utf-8")))
    except Exception as e: raise HTTPException(status_code=400, detail=f"CSV parse error: {e}")
    required = ["amount","hour_of_day","txn_per_day","device_age_days","new_beneficiary",
                "location_mismatch","failed_attempts","txn_type","bank","velocity_score"]
    missing = [c for c in required if c not in df.columns]
    if missing: raise HTTPException(status_code=422, detail=f"Missing columns: {missing}")
    df = df.fillna(0); results = []
    for i, row in df.iterrows():
        txn_dict = {k: row[k] for k in required}
        txn_dict["txn_type"] = str(txn_dict["txn_type"]); txn_dict["bank"] = str(txn_dict["bank"])
        r = build_result(txn_dict, idx=int(i))
        r["txn_id"] = save_transaction(current_user["id"], txn_dict, r)
        results.append(r)
    total = len(results); fraud_count = sum(1 for r in results if r["is_fraud"]==1)
    await ws_manager.broadcast({"type":"batch_complete","total":total,"fraud_count":fraud_count,
                                 "timestamp":datetime.datetime.now().strftime("%H:%M:%S")})
    return {"total_transactions":total,"fraud_count":fraud_count,"legitimate_count":total-fraud_count,
            "fraud_rate":round(fraud_count/total*100,2) if total else 0,
            "fraud_amount":round(sum(r["input"]["amount"] for r in results if r["is_fraud"]==1),2),
            "results":results}

# ─── History ─────────────────────────────────────────────────────────────────
@app.get("/history")
def get_history(limit:int=50, offset:int=0, risk:Optional[str]=None,
                current_user=Depends(get_current_user)):
    conn = get_db()
    q = "SELECT * FROM transactions WHERE user_id=?"; args = [current_user["id"]]
    if risk: q += " AND risk_level=?"; args.append(risk.upper())
    q += " ORDER BY created_at DESC LIMIT ? OFFSET ?"; args += [limit, offset]
    rows  = conn.execute(q, args).fetchall()
    total = conn.execute("SELECT COUNT(*) FROM transactions WHERE user_id=?", (current_user["id"],)).fetchone()[0]
    conn.close()
    return {"total":total,"transactions":[dict(r) for r in rows]}

@app.get("/history/stats")
def history_stats(current_user=Depends(get_current_user)):
    conn = get_db(); uid = current_user["id"]
    total  = conn.execute("SELECT COUNT(*) FROM transactions WHERE user_id=?", (uid,)).fetchone()[0]
    fraud  = conn.execute("SELECT COUNT(*) FROM transactions WHERE user_id=? AND is_fraud=1", (uid,)).fetchone()[0]
    famt   = conn.execute("SELECT COALESCE(SUM(amount),0) FROM transactions WHERE user_id=? AND is_fraud=1", (uid,)).fetchone()[0]
    by_risk= conn.execute("SELECT risk_level,COUNT(*) cnt FROM transactions WHERE user_id=? GROUP BY risk_level", (uid,)).fetchall()
    by_bank= conn.execute("SELECT bank,COUNT(*) cnt FROM transactions WHERE user_id=? AND is_fraud=1 GROUP BY bank ORDER BY cnt DESC LIMIT 5", (uid,)).fetchall()
    conn.close()
    return {"total":total,"fraud_count":fraud,"legitimate_count":total-fraud,
            "fraud_rate":round(fraud/total*100,2) if total else 0,"fraud_amount":round(famt,2),
            "by_risk":[dict(r) for r in by_risk],"by_bank":[dict(r) for r in by_bank]}

@app.delete("/history/{txn_id}")
def delete_transaction(txn_id:str, current_user=Depends(get_current_user)):
    conn = get_db()
    conn.execute("DELETE FROM transactions WHERE txn_id=? AND user_id=?", (txn_id, current_user["id"]))
    conn.commit(); conn.close()
    return {"message":"Deleted"}

# ─── Export ───────────────────────────────────────────────────────────────────
@app.get("/export/csv")
def export_csv(current_user=Depends(get_current_user)):
    conn = get_db()
    rows = conn.execute("SELECT * FROM transactions WHERE user_id=? ORDER BY created_at DESC", (current_user["id"],)).fetchall()
    conn.close()
    df = pd.DataFrame([dict(r) for r in rows])
    buf = io.StringIO(); df.to_csv(buf, index=False); buf.seek(0)
    return StreamingResponse(iter([buf.getvalue()]), media_type="text/csv",
                             headers={"Content-Disposition":"attachment; filename=fraud_history.csv"})

@app.get("/export/excel")
def export_excel(current_user=Depends(get_current_user)):
    conn = get_db()
    rows = conn.execute("SELECT * FROM transactions WHERE user_id=? ORDER BY created_at DESC", (current_user["id"],)).fetchall()
    conn.close()
    df = pd.DataFrame([dict(r) for r in rows])
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        df.to_excel(writer, index=False, sheet_name="Transactions")
        pd.DataFrame([{"Total":len(df),"Fraud":df["is_fraud"].sum() if len(df) else 0,
                        "Fraud Amount":df[df["is_fraud"]==1]["amount"].sum() if len(df) else 0}]).to_excel(writer, index=False, sheet_name="Summary")
    buf.seek(0)
    return StreamingResponse(buf, media_type="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                             headers={"Content-Disposition":"attachment; filename=fraud_report.xlsx"})

# ─── Analytics ───────────────────────────────────────────────────────────────
@app.get("/analytics/summary")
def analytics_summary(current_user=Depends(get_current_user)):
    return {"total_transactions_today":8472,"fraud_detected_today":134,"fraud_rate_today":1.58,"amount_saved":2847500.0,
            "hourly_fraud":[{"hour":h,"fraud":int(np.random.randint(8,18) if h in [0,1,2,3,23] else np.random.randint(0,8))} for h in range(24)],
            "fraud_by_type":[{"type":"P2P","count":64},{"type":"P2M","count":38},{"type":"QR","count":21},{"type":"BILL","count":11}],
            "top_risk_banks":[{"bank":"PNB","fraud_rate":3.2},{"bank":"AXIS","fraud_rate":2.1},{"bank":"SBI","fraud_rate":1.8},{"bank":"ICICI","fraud_rate":1.2},{"bank":"HDFC","fraud_rate":0.9}],
            "recent_alerts":[{"id":"TXN8821","amount":98500,"risk":"HIGH","bank":"PNB","time":"14:32"},{"id":"TXN7743","amount":0.01,"risk":"HIGH","bank":"AXIS","time":"14:28"}]}

@app.get("/model-info")
def model_info(current_user=Depends(get_current_user)):
    fi = MODEL.feature_importances_
    names = ["Amount","Hour","Txn/Day","Device Age","New Beneficiary","Location Mismatch","Failed Attempts","Txn Type","Bank","Velocity"]
    return {"model":"Random Forest Classifier","n_estimators":MODEL.n_estimators,
            "feature_importances":[{"feature":f,"importance":round(float(i),4)} for f,i in zip(names,fi)],
            "trained_on":"5000 synthetic UPI transactions","fraud_rate_in_training":"15%"}
