import { useState, useEffect } from "react";
import { getHistory, getHistoryStats, deleteTransaction, exportCSV, exportExcel } from "../api";

const RISK_COLOR = r => r==="HIGH" ? "#ff3d71" : r==="MEDIUM" ? "#ffa500" : "#a8ff78";

export default function HistoryPage() {
  const [data,   setData]   = useState(null);
  const [stats,  setStats]  = useState(null);
  const [filter, setFilter] = useState("ALL");
  const [loading,setLoading]= useState(true);
  const [exporting, setExp] = useState("");

  const load = async () => {
    setLoading(true);
    try {
      const [h, s] = await Promise.all([
        getHistory(100, 0, filter === "ALL" ? null : filter),
        getHistoryStats(),
      ]);
      setData(h); setStats(s);
    } catch(e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => { load(); }, [filter]);

  const handleDelete = async (txnId) => {
    if (!confirm("Delete this transaction?")) return;
    await deleteTransaction(txnId);
    load();
  };

  const handleExportCSV = async () => {
    setExp("csv");
    await exportCSV();
    setExp("");
  };

  const handleExportExcel = async () => {
    setExp("excel");
    await exportExcel();
    setExp("");
  };

  return (
    <div>
      <div className="page-header">
        <h2>Transaction History</h2>
        <p>All UPI transactions analyzed by your account</p>
      </div>

      {/* Stats row */}
      {stats && (
        <div className="metrics" style={{ gridTemplateColumns:"repeat(4,1fr)" }}>
          {[
            { label:"Total Analyzed", val: stats.total, cls:"info" },
            { label:"Fraud Detected", val: stats.fraud_count, cls:"danger" },
            { label:"Legitimate", val: stats.legitimate_count, cls:"success" },
            { label:"Fraud Amount", val:"₹" + (stats.fraud_amount/1000).toFixed(1)+"K", cls:"warn" },
          ].map(m => (
            <div className="metric-card" key={m.label}>
              <div className="metric-label">{m.label}</div>
              <div className={`metric-value ${m.cls}`}>{m.val}</div>
            </div>
          ))}
        </div>
      )}

      <div className="card">
        {/* Controls */}
        <div style={{ display:"flex", gap:10, marginBottom:16, flexWrap:"wrap", alignItems:"center" }}>
          <div style={{ display:"flex", gap:4, background:"var(--surface2)", borderRadius:8, padding:4 }}>
            {["ALL","HIGH","MEDIUM","LOW"].map(r => (
              <button key={r} onClick={() => setFilter(r)}
                style={{
                  padding:"6px 14px", borderRadius:6, border:"none",
                  fontFamily:"'Syne',sans-serif", fontSize:12, fontWeight:600, cursor:"pointer",
                  background: filter===r ? "var(--accent)" : "transparent",
                  color: filter===r ? "#000" : "var(--muted)", transition:".15s",
                }}>{r}</button>
            ))}
          </div>
          <div style={{ marginLeft:"auto", display:"flex", gap:8 }}>
            <button className="btn btn-outline" onClick={handleExportCSV} disabled={exporting==="csv"}
              style={{ fontSize:12 }}>
              {exporting==="csv" ? "Exporting…" : "⬇ CSV"}
            </button>
            <button className="btn btn-outline" onClick={handleExportExcel} disabled={exporting==="excel"}
              style={{ fontSize:12 }}>
              {exporting==="excel" ? "Exporting…" : "⬇ Excel"}
            </button>
            <button className="btn btn-outline" onClick={load} style={{ fontSize:12 }}>↻ Refresh</button>
          </div>
        </div>

        {loading ? (
          <div className="loading">Loading transactions…</div>
        ) : !data || data.transactions.length === 0 ? (
          <div style={{ textAlign:"center", padding:"40px 0", color:"var(--muted)", fontSize:14 }}>
            No transactions found. Run a prediction to see history here.
          </div>
        ) : (
          <div style={{ overflowX:"auto" }}>
            <table className="txn-table">
              <thead>
                <tr>
                  <th>TXN ID</th><th>Date & Time</th><th>Amount</th>
                  <th>Type</th><th>Bank</th><th>Fraud Prob</th>
                  <th>Status</th><th>Action</th>
                </tr>
              </thead>
              <tbody>
                {data.transactions.map(t => (
                  <tr key={t.id}>
                    <td style={{ fontFamily:"monospace", color:"var(--accent)", fontSize:11 }}>{t.txn_id}</td>
                    <td style={{ color:"var(--muted)", fontSize:11 }}>{t.created_at?.slice(0,16)}</td>
                    <td style={{ fontFamily:"monospace" }}>₹{Number(t.amount).toLocaleString()}</td>
                    <td>{t.txn_type}</td>
                    <td>{t.bank}</td>
                    <td style={{ fontFamily:"monospace", color:RISK_COLOR(t.risk_level) }}>
                      {(t.fraud_probability*100).toFixed(1)}%
                    </td>
                    <td>
                      <span className="badge" style={{
                        color:RISK_COLOR(t.risk_level),
                        borderColor:RISK_COLOR(t.risk_level)+"55",
                        background:RISK_COLOR(t.risk_level)+"18",
                      }}>{t.risk_level}</span>
                    </td>
                    <td>
                      <button onClick={() => handleDelete(t.txn_id)}
                        style={{ background:"none", border:"none", color:"var(--muted)", cursor:"pointer", fontSize:14 }}
                        title="Delete">✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div style={{ fontSize:12, color:"var(--muted)", marginTop:10, textAlign:"right" }}>
              Showing {data.transactions.length} of {data.total} transactions
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
