import { useState, useEffect, useRef, useMemo } from "react";
import { connectAlertSocket, getHistory } from "../api";

const RISK_COLOR = r => r === "HIGH" ? "#ff3d71" : r === "MEDIUM" ? "#ffa500" : "#a8ff78";
const RISK_ICON  = r => r === "HIGH" ? "🚨" : r === "MEDIUM" ? "⚡" : "✓";

// Lightweight skeleton row
const Skeleton = () => (
  <div style={{ display:"flex", gap:12, padding:"10px 14px", background:"var(--surface2)",
                borderRadius:8, borderLeft:"3px solid var(--border)", marginBottom:8 }}>
    {[75, 120, 80, 60].map((w,i) => (
      <div key={i} style={{ height:12, width:w, background:"var(--border)",
                             borderRadius:4, animation:"pulse 1.4s ease infinite",
                             animationDelay: i*0.1+"s" }} />
    ))}
  </div>
);

export default function LiveAlerts() {
  // Single source of truth — all alerts loaded once
  const [allAlerts,  setAllAlerts]  = useState([]);
  const [connected,  setConnected]  = useState(false);
  const [loading,    setLoading]    = useState(true);
  const [filter,     setFilter]     = useState("ALL");
  const wsRef = useRef(null);
  const loadedRef = useRef(false);  // prevent double-fetch

  // ── Load from DB exactly once ────────────────────────────────────────────
  useEffect(() => {
    if (loadedRef.current) return;
    loadedRef.current = true;
    loadHistory();
  }, []);

  const loadHistory = async () => {
    setLoading(true);
    try {
      const data = await getHistory(200, 0, null); // fetch ALL, filter client-side
      const rows = data.transactions.map(t => ({
        id:    t.id,
        src:   "history",
        type:  "new_transaction",
        txn_id:t.txn_id,
        amount:t.amount,
        bank:  t.bank,
        txn_type: t.txn_type,
        risk:  t.risk_level,
        prob:  t.fraud_probability,
        time:  t.created_at?.slice(11,16) || "--:--",
        date:  t.created_at?.slice(0,10)  || "",
      }));
      setAllAlerts(rows);
    } catch(e) { console.error(e); }
    setLoading(false);
  };

  // ── WebSocket — prepend live events, no re-fetch ─────────────────────────
  useEffect(() => {
    const ws = connectAlertSocket((msg) => {
      if (msg.type === "connected") { setConnected(true); return; }
      if (msg.type === "new_transaction" || msg.type === "batch_complete") {
        setAllAlerts(prev => [{
          id:   Date.now(), src: "live", type: msg.type,
          txn_id: msg.txn_id, amount: msg.amount, bank: msg.bank,
          txn_type: msg.txn_type, risk: msg.risk_level,
          prob: msg.fraud_probability,
          time: msg.timestamp || new Date().toLocaleTimeString("en-IN",{hour:"2-digit",minute:"2-digit"}),
          date: new Date().toISOString().slice(0,10),
          total: msg.total, fraud_count: msg.fraud_count,
        }, ...prev].slice(0, 200));
      }
    });
    wsRef.current = ws;
    ws.onopen  = () => setConnected(true);
    ws.onclose = () => setConnected(false);
    return () => ws.close();
  }, []);

  // ── Client-side filter (no re-fetch!) ────────────────────────────────────
  const displayed = useMemo(() =>
    filter === "ALL" ? allAlerts : allAlerts.filter(a => a.risk === filter || a.type === "batch_complete"),
  [allAlerts, filter]);

  // ── Stats from cached data ───────────────────────────────────────────────
  const stats = useMemo(() => ({
    total:  allAlerts.filter(a => a.type === "new_transaction").length,
    high:   allAlerts.filter(a => a.risk === "HIGH").length,
    medium: allAlerts.filter(a => a.risk === "MEDIUM").length,
  }), [allAlerts]);

  return (
    <div>
      <div className="page-header">
        <h2>Live Alert Feed</h2>
        <p>Transaction history + real-time incoming events</p>
      </div>

      {/* Status bar */}
      <div style={{ display:"flex", alignItems:"center", gap:10, marginBottom:16,
                    padding:"9px 14px", background:"var(--surface)",
                    border:"1px solid var(--border)", borderRadius:8 }}>
        <div style={{ width:8, height:8, borderRadius:"50%", flexShrink:0,
                      background: connected ? "#a8ff78" : "#ff3d71",
                      boxShadow: connected ? "0 0 6px #a8ff78" : "none" }} />
        <span style={{ fontSize:13, color: connected ? "#a8ff78" : "var(--muted)", fontWeight:600 }}>
          {connected ? "Live — WebSocket connected" : "WebSocket disconnected"}
        </span>
        <button onClick={loadHistory} className="btn btn-outline"
          style={{ marginLeft:"auto", fontSize:11, padding:"4px 10px" }}>
          ↻ Refresh
        </button>
      </div>

      {/* Stats — computed from cache, instant */}
      <div style={{ display:"grid", gridTemplateColumns:"repeat(3,1fr)", gap:12, marginBottom:16 }}>
        {[
          { label:"Total", val: stats.total, cls:"info" },
          { label:"High Risk", val: stats.high, cls:"danger" },
          { label:"Medium Risk", val: stats.medium, cls:"warn" },
        ].map(m => (
          <div className="metric-card" key={m.label}>
            <div className="metric-label">{m.label}</div>
            <div className={`metric-value ${m.cls}`}>{m.val}</div>
          </div>
        ))}
      </div>

      <div className="card">
        {/* Filter — client side, instant, no loading */}
        <div style={{ display:"flex", gap:4, marginBottom:14,
                      background:"var(--surface2)", borderRadius:8, padding:4, width:"fit-content" }}>
          {["ALL","HIGH","MEDIUM","LOW"].map(r => (
            <button key={r} onClick={() => setFilter(r)}
              style={{ padding:"5px 12px", borderRadius:6, border:"none",
                       fontFamily:"'Syne',sans-serif", fontSize:12, fontWeight:600, cursor:"pointer",
                       background: filter===r
                         ? (r==="HIGH"?"#ff3d71":r==="MEDIUM"?"#ffa500":r==="LOW"?"#a8ff78":"var(--accent)")
                         : "transparent",
                       color: filter===r ? "#000" : "var(--muted)", transition:".12s" }}>
              {r}
              <span style={{ marginLeft:5, fontSize:10, opacity:.7 }}>
                {r==="ALL" ? allAlerts.length
                  : allAlerts.filter(a=>a.risk===r).length}
              </span>
            </button>
          ))}
        </div>

        {/* List */}
        {loading ? (
          <div>{[...Array(5)].map((_,i) => <Skeleton key={i}/>)}</div>
        ) : displayed.length === 0 ? (
          <div style={{ textAlign:"center", padding:"40px 0", color:"var(--muted)" }}>
            <div style={{ fontSize:28, marginBottom:8 }}>📡</div>
            <div style={{ fontSize:13 }}>No alerts yet — run a prediction to see events here</div>
          </div>
        ) : (
          <div style={{ display:"flex", flexDirection:"column", gap:6,
                        maxHeight:500, overflowY:"auto", paddingRight:2 }}>
            {displayed.map((a,i) => (
              <div key={`${a.id}-${i}`} style={{
                display:"flex", alignItems:"center", gap:10,
                padding:"9px 12px", background:"var(--surface2)", borderRadius:8,
                borderLeft:`3px solid ${a.type==="batch_complete"?"var(--accent)":RISK_COLOR(a.risk)}`,
                position:"relative",
                animation: a.src==="live" ? "fadeIn .25s ease" : "none",
              }}>
                {a.src==="live" && (
                  <span style={{ position:"absolute", top:5, right:7, fontSize:9,
                                 background:"rgba(0,229,255,.12)", color:"var(--accent)",
                                 padding:"1px 5px", borderRadius:8 }}>LIVE</span>
                )}

                {a.type==="batch_complete" ? (
                  <>
                    <span>📦</span>
                    <span style={{ fontFamily:"monospace", fontSize:12, color:"var(--accent)", flex:1 }}>
                      Batch — {a.total} txns, {a.fraud_count} fraud
                    </span>
                  </>
                ) : (
                  <>
                    <span style={{ fontSize:14 }}>{RISK_ICON(a.risk)}</span>
                    <span style={{ fontFamily:"monospace", fontSize:11, color:"var(--accent)", width:70, flexShrink:0 }}>
                      {a.txn_id}
                    </span>
                    <div style={{ flex:1, minWidth:0 }}>
                      <div style={{ fontFamily:"monospace", fontSize:12 }}>
                        ₹{Number(a.amount).toLocaleString("en-IN")}
                      </div>
                      <div style={{ fontSize:10, color:"var(--muted)" }}>{a.txn_type} · {a.bank}</div>
                    </div>
                    <span className="badge" style={{
                      color:RISK_COLOR(a.risk), fontSize:10, flexShrink:0,
                      borderColor:RISK_COLOR(a.risk)+"44", background:RISK_COLOR(a.risk)+"15",
                    }}>{a.risk}</span>
                    <span style={{ fontFamily:"monospace", fontSize:11, color:"var(--muted)", width:38, textAlign:"right", flexShrink:0 }}>
                      {(a.prob*100).toFixed(0)}%
                    </span>
                  </>
                )}

                <div style={{ flexShrink:0, textAlign:"right", minWidth:36 }}>
                  <div style={{ fontSize:10, color:"var(--muted)" }}>{a.time}</div>
                  <div style={{ fontSize:9, color:"var(--muted)", opacity:.5 }}>{a.date}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      <style>{`
        @keyframes fadeIn { from{opacity:0;transform:translateY(-6px)} to{opacity:1;transform:translateY(0)} }
        @keyframes pulse  { 0%,100%{opacity:.4} 50%{opacity:.8} }
      `}</style>
    </div>
  );
}
