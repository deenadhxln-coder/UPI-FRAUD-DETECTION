// ─── BatchUpload.jsx ────────────────────────────────
import { useState } from "react";
import { predictBatch } from "../api";

const RISK_COLOR = (p) => p >= 0.7 ? "#ff3d71" : p >= 0.4 ? "#ffa500" : "#a8ff78";
const RISK_LABEL = (p) => p >= 0.7 ? "HIGH" : p >= 0.4 ? "MEDIUM" : "LOW";

export function BatchUpload() {
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const handle = async (file) => {
    setLoading(true); setError(null);
    try {
      const data = await predictBatch(file);
      setResult(data);
    } catch (e) { setError(e.message); }
    finally { setLoading(false); }
  };

  return (
    <div>
      <div className="page-header">
        <h2>Batch Transaction Analysis</h2>
        <p>Upload a CSV file to analyze multiple UPI transactions at once.</p>
      </div>
      <div className="card">
        <label className="upload-zone">
          <input type="file" accept=".csv" style={{ display:"none" }}
            onChange={e => e.target.files[0] && handle(e.target.files[0])} />
          <div style={{ fontSize:36, marginBottom:8 }}>⬆</div>
          <div className="upload-text">Drop CSV or click to browse</div>
          <div className="upload-hint">
            Required: amount, hour_of_day, txn_per_day, device_age_days,
            new_beneficiary, location_mismatch, failed_attempts, txn_type, bank, velocity_score
          </div>
        </label>
        {loading && <div className="loading">⏳ Processing transactions…</div>}
        {error && <div className="error-box">{error}</div>}
        {result && (
          <div className="batch-results">
            <div className="summary-row">
              {[
                { label:"Total", val: result.total_transactions, cls:"info" },
                { label:"Fraud", val: result.fraud_count, cls:"danger" },
                { label:"Legitimate", val: result.legitimate_count, cls:"success" },
                { label:"Fraud Rate", val: result.fraud_rate + "%", cls:"warn" },
              ].map(s => (
                <div className="sum-card" key={s.label}>
                  <div className={`sum-val ${s.cls}`}>{s.val}</div>
                  <div className="sum-lbl">{s.label}</div>
                </div>
              ))}
            </div>
            <div style={{ overflowX:"auto" }}>
              <table className="txn-table">
                <thead><tr>
                  <th>#</th><th>Amount</th><th>Type</th><th>Bank</th>
                  <th>Fraud Prob</th><th>Status</th>
                </tr></thead>
                <tbody>
                  {result.results.map(r => (
                    <tr key={r.row_index}>
                      <td>{r.row_index + 1}</td>
                      <td>₹{r.input.amount.toLocaleString()}</td>
                      <td>{r.input.txn_type}</td>
                      <td>{r.input.bank}</td>
                      <td style={{ color: RISK_COLOR(r.fraud_probability), fontFamily:"monospace" }}>
                        {(r.fraud_probability * 100).toFixed(1)}%
                      </td>
                      <td>
                        <span className="badge" style={{
                          color: RISK_COLOR(r.fraud_probability),
                          borderColor: RISK_COLOR(r.fraud_probability) + "55",
                          background: RISK_COLOR(r.fraud_probability) + "18"
                        }}>{RISK_LABEL(r.fraud_probability)}</span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default BatchUpload;
