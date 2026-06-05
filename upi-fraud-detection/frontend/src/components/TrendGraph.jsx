import { useState, useEffect, useRef } from "react";
import { getHistory } from "../api";

export default function TrendGraph() {
  const [data,    setData]    = useState(null);
  const [view,    setView]    = useState("7d");   // 7d | 30d | all
  const [loading, setLoading] = useState(true);
  const chartRef  = useRef(null);
  const chartInst = useRef(null);

  useEffect(() => { load(); }, [view]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await getHistory(500, 0, null);
      setData(res.transactions);
    } catch(e) { console.error(e); }
    setLoading(false);
  };

  useEffect(() => {
    if (!data || !chartRef.current) return;
    if (chartInst.current) { chartInst.current.destroy(); chartInst.current = null; }

    // Filter by view window
    const now   = new Date();
    const days  = view === "7d" ? 7 : view === "30d" ? 30 : 9999;
    const cutoff= new Date(now - days * 86400000);
    const filtered = data.filter(t => new Date(t.created_at) >= cutoff);

    // Group by date
    const byDate = {};
    filtered.forEach(t => {
      const d = t.created_at?.slice(0, 10) || "unknown";
      if (!byDate[d]) byDate[d] = { total:0, fraud:0, totalProb:0 };
      byDate[d].total++;
      if (t.is_fraud) byDate[d].fraud++;
      byDate[d].totalProb += t.fraud_probability;
    });

    const labels   = Object.keys(byDate).sort();
    const fraudPct = labels.map(d => byDate[d].total ? +(byDate[d].fraud / byDate[d].total * 100).toFixed(1) : 0);
    const avgProb  = labels.map(d => byDate[d].total ? +(byDate[d].totalProb / byDate[d].total * 100).toFixed(1) : 0);
    const totals   = labels.map(d => byDate[d].total);

    const isDark = document.documentElement.getAttribute("data-theme") !== "light";
    const gridColor  = isDark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.06)";
    const tickColor  = isDark ? "#4a6080" : "#888";
    const labelColor = isDark ? "#e8f4f8" : "#1a1a2e";

    const Chart = window.Chart;
    chartInst.current = new Chart(chartRef.current, {
      type: "line",
      data: {
        labels,
        datasets: [
          {
            label: "Fraud Rate (%)",
            data: fraudPct,
            borderColor: "#ff3d71",
            backgroundColor: "rgba(255,61,113,0.08)",
            borderWidth: 2,
            pointBackgroundColor: "#ff3d71",
            pointRadius: 4,
            tension: 0.4,
            fill: true,
            yAxisID: "y",
          },
          {
            label: "Avg Fraud Probability (%)",
            data: avgProb,
            borderColor: "#ffa500",
            backgroundColor: "rgba(255,165,0,0.06)",
            borderWidth: 2,
            pointBackgroundColor: "#ffa500",
            pointRadius: 3,
            tension: 0.4,
            fill: false,
            yAxisID: "y",
            borderDash: [4, 4],
          },
          {
            label: "Total Transactions",
            data: totals,
            borderColor: "#00e5ff",
            backgroundColor: "rgba(0,229,255,0.06)",
            borderWidth: 1.5,
            pointBackgroundColor: "#00e5ff",
            pointRadius: 3,
            tension: 0.4,
            fill: false,
            yAxisID: "y2",
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        interaction: { mode: "index", intersect: false },
        plugins: {
          legend: { display: false },
          tooltip: {
            backgroundColor: isDark ? "#1a2235" : "#fff",
            borderColor: isDark ? "#1e2d45" : "#ddd",
            borderWidth: 1,
            titleColor: labelColor,
            bodyColor: tickColor,
            padding: 10,
          },
        },
        scales: {
          x: {
            grid: { color: gridColor },
            ticks: { color: tickColor, font:{ size:11 }, maxTicksLimit: 10 },
          },
          y: {
            position: "left",
            grid: { color: gridColor },
            ticks: { color: "#ff3d71", font:{ size:11 }, callback: v => v + "%" },
            title: { display:true, text:"Fraud Rate / Avg Prob (%)", color: tickColor, font:{ size:11 } },
          },
          y2: {
            position: "right",
            grid: { drawOnChartArea: false },
            ticks: { color: "#00e5ff", font:{ size:11 } },
            title: { display:true, text:"Total Txns", color: tickColor, font:{ size:11 } },
          },
        },
      },
    });
  }, [data, view]);

  // Derived summary stats
  const summary = data ? (() => {
    const total  = data.length;
    const fraud  = data.filter(t => t.is_fraud).length;
    const high   = data.filter(t => t.risk_level === "HIGH").length;
    const avgP   = total ? (data.reduce((s,t) => s + t.fraud_probability, 0) / total * 100).toFixed(1) : 0;
    return { total, fraud, high, avgP };
  })() : null;

  return (
    <div>
      <div className="page-header">
        <h2>Risk Score Trend</h2>
        <p>Fraud rate and probability trends over time</p>
      </div>

      {summary && (
        <div className="metrics" style={{ gridTemplateColumns:"repeat(4,1fr)", marginBottom:16 }}>
          {[
            { label:"Total Analyzed", val: summary.total, cls:"info" },
            { label:"Fraud Detected", val: summary.fraud, cls:"danger" },
            { label:"High Risk",      val: summary.high,  cls:"warn" },
            { label:"Avg Fraud Prob", val: summary.avgP+"%", cls:"danger" },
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
        <div style={{ display:"flex", alignItems:"center", justifyContent:"space-between", marginBottom:16 }}>
          <div className="card-title" style={{ margin:0 }}>Fraud Trend Over Time</div>
          <div style={{ display:"flex", gap:4, background:"var(--surface2)", borderRadius:8, padding:4 }}>
            {[["7d","Last 7 Days"],["30d","Last 30 Days"],["all","All Time"]].map(([v,l]) => (
              <button key={v} onClick={() => setView(v)}
                style={{ padding:"5px 12px", borderRadius:6, border:"none",
                         fontFamily:"'Syne',sans-serif", fontSize:11, fontWeight:600, cursor:"pointer",
                         background: view===v ? "var(--accent)" : "transparent",
                         color: view===v ? "#000" : "var(--muted)", transition:".15s" }}>
                {l}
              </button>
            ))}
          </div>
        </div>

        {/* Custom legend */}
        <div style={{ display:"flex", gap:20, marginBottom:12, flexWrap:"wrap" }}>
          {[
            { color:"#ff3d71", label:"Fraud Rate (%)", dash:false },
            { color:"#ffa500", label:"Avg Fraud Probability (%)", dash:true },
            { color:"#00e5ff", label:"Total Transactions (right axis)", dash:false },
          ].map(l => (
            <div key={l.label} style={{ display:"flex", alignItems:"center", gap:6, fontSize:12, color:"var(--muted)" }}>
              <div style={{ width:24, height:2, background:l.dash?"transparent":l.color,
                            borderTop: l.dash ? `2px dashed ${l.color}` : "none" }} />
              {!l.dash && <div style={{ width:8, height:8, borderRadius:"50%", background:l.color }} />}
              {l.label}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="loading">Loading trend data…</div>
        ) : !data || data.length === 0 ? (
          <div style={{ textAlign:"center", padding:"60px 0", color:"var(--muted)" }}>
            <div style={{ fontSize:32, marginBottom:8 }}>📈</div>
            <div>No transaction data yet. Run some predictions first!</div>
          </div>
        ) : (
          <div style={{ position:"relative", height:320 }}>
            <canvas ref={chartRef} />
          </div>
        )}
      </div>

      {/* Bank breakdown */}
      {data && data.length > 0 && (() => {
        const bankMap = {};
        data.forEach(t => {
          if (!bankMap[t.bank]) bankMap[t.bank] = { total:0, fraud:0 };
          bankMap[t.bank].total++;
          if (t.is_fraud) bankMap[t.bank].fraud++;
        });
        const banks = Object.entries(bankMap)
          .map(([bank, v]) => ({ bank, ...v, rate: +(v.fraud/v.total*100).toFixed(1) }))
          .sort((a,b) => b.rate - a.rate);
        const maxRate = Math.max(...banks.map(b => b.rate), 1);

        return (
          <div className="card" style={{ marginTop:16 }}>
            <div className="card-title">Fraud Rate by Bank</div>
            {banks.map(b => (
              <div key={b.bank} style={{ display:"flex", alignItems:"center", gap:12, marginBottom:12 }}>
                <span style={{ width:55, fontSize:13, fontWeight:600 }}>{b.bank}</span>
                <div style={{ flex:1, height:8, background:"var(--surface2)", borderRadius:4, overflow:"hidden" }}>
                  <div style={{ height:"100%", width:`${b.rate/maxRate*100}%`,
                                background: b.rate>5 ? "#ff3d71" : b.rate>2 ? "#ffa500" : "#00e5ff",
                                borderRadius:4, transition:"width .5s" }} />
                </div>
                <span style={{ fontFamily:"monospace", fontSize:12, color:"var(--muted)", width:45, textAlign:"right" }}>
                  {b.rate}%
                </span>
                <span style={{ fontSize:11, color:"var(--muted)", width:60, textAlign:"right" }}>
                  {b.fraud}/{b.total} txns
                </span>
              </div>
            ))}
          </div>
        );
      })()}

      <script src="https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js" />
    </div>
  );
}
