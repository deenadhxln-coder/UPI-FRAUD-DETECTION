import { useState } from "react";
import { predictSingle } from "../api";

const INITIAL = {
  amount: 15000, hour_of_day: 14, txn_per_day: 3, device_age_days: 365,
  new_beneficiary: 0, location_mismatch: 0, failed_attempts: 0,
  txn_type: "P2P", bank: "HDFC", velocity_score: 0.12,
};

const HIGH_RISK = {
  amount: 98500, hour_of_day: 2, txn_per_day: 45, device_age_days: 1,
  new_beneficiary: 1, location_mismatch: 1, failed_attempts: 3,
  txn_type: "P2P", bank: "PNB", velocity_score: 0.95,
};

export default function PredictForm() {
  const [form, setForm] = useState(INITIAL);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async () => {
    setLoading(true); setError(null); setResult(null);
    try {
      const data = await predictSingle(form);
      setResult(data);
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  const riskColor = result
    ? result.risk_level === "HIGH" ? "#ff3d71"
      : result.risk_level === "MEDIUM" ? "#ffa500"
      : "#a8ff78"
    : null;

  return (
    <div>
      <div className="page-header">
        <h2>Single Transaction Prediction</h2>
        <p>Enter UPI transaction details to check fraud probability.</p>
      </div>
      <div className="card">
        <div className="form-grid">
          {[
            { label: "Amount (₹)", key: "amount", type: "number" },
            { label: "Hour of Day (0–23)", key: "hour_of_day", type: "number" },
            { label: "Txns by User Today", key: "txn_per_day", type: "number" },
            { label: "Device Age (days)", key: "device_age_days", type: "number" },
            { label: "Failed Attempts", key: "failed_attempts", type: "number" },
            { label: "Velocity Score (0–1)", key: "velocity_score", type: "number", step: 0.01 },
          ].map(({ label, key, type, step }) => (
            <div className="form-group" key={key}>
              <label className="form-label">{label}</label>
              <input
                className="form-input"
                type={type}
                step={step}
                value={form[key]}
                onChange={(e) => set(key, parseFloat(e.target.value) || 0)}
              />
            </div>
          ))}
          <div className="form-group">
            <label className="form-label">New Beneficiary</label>
            <select className="form-select" value={form.new_beneficiary} onChange={(e) => set("new_beneficiary", +e.target.value)}>
              <option value={0}>No</option><option value={1}>Yes</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Location Mismatch</label>
            <select className="form-select" value={form.location_mismatch} onChange={(e) => set("location_mismatch", +e.target.value)}>
              <option value={0}>No</option><option value={1}>Yes</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Transaction Type</label>
            <select className="form-select" value={form.txn_type} onChange={(e) => set("txn_type", e.target.value)}>
              {["P2P","P2M","QR","BILL"].map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Bank</label>
            <select className="form-select" value={form.bank} onChange={(e) => set("bank", e.target.value)}>
              {["HDFC","SBI","ICICI","AXIS","PNB","KOTAK"].map(b => <option key={b}>{b}</option>)}
            </select>
          </div>
        </div>
        <div style={{ display:"flex", gap:10, marginTop:16, flexWrap:"wrap" }}>
          <button className="btn btn-primary" onClick={submit} disabled={loading}>
            {loading ? "Analyzing…" : "Run Prediction"}
          </button>
          <button className="btn btn-outline" onClick={() => { setForm(HIGH_RISK); setResult(null); }}>
            High-Risk Example
          </button>
          <button className="btn btn-outline" onClick={() => { setForm(INITIAL); setResult(null); }}>
            Safe Example
          </button>
        </div>

        {error && <div className="error-box">{error}</div>}

        {result && (
          <div className="result-box" style={{ borderColor: riskColor + "66", background: riskColor + "12" }}>
            <div className="result-title" style={{ color: riskColor }}>
              {result.risk_level === "HIGH" ? "⚠ Fraud Detected"
                : result.risk_level === "MEDIUM" ? "⚡ Suspicious Activity"
                : "✓ Transaction Safe"}
            </div>
            <div className="result-prob">{(result.fraud_probability * 100).toFixed(1)}% fraud probability</div>
            <span className="badge" style={{ color: riskColor, borderColor: riskColor + "55", background: riskColor + "18" }}>
              RISK: {result.risk_level}
            </span>
            <div style={{ marginTop:14 }}>
              <div className="factor-header">Top contributing factors</div>
              {result.top_factors.map(f => (
                <div className="factor-row" key={f.feature}>
                  <span className="factor-name">{f.feature}</span>
                  <div className="factor-bar-wrap">
                    <div className="factor-bar" style={{ width: `${f.importance / 0.31 * 100}%` }} />
                  </div>
                  <span className="factor-val">{(f.importance * 100).toFixed(1)}%</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
