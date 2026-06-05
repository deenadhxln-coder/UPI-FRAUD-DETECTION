import { useEffect, useState } from "react";
import { getAnalytics } from "../api";

export default function Dashboard() {
  const [data, setData] = useState(null);

  useEffect(() => {
    getAnalytics().then(setData).catch(() => {
      // fallback static data if backend not running
      setData({
        total_transactions_today: 8472, fraud_detected_today: 134,
        fraud_rate_today: 1.58, amount_saved: 2847500,
        hourly_fraud: Array.from({length:24}, (_,h) => ({
          hour:h, fraud: [0,1,2,3,23].includes(h) ? 12+Math.random()*8|0 : 2+Math.random()*6|0
        })),
        fraud_by_type: [{type:"P2P",count:64},{type:"P2M",count:38},{type:"QR",count:21},{type:"BILL",count:11}],
        top_risk_banks: [{bank:"PNB",fraud_rate:3.2},{bank:"AXIS",fraud_rate:2.1},{bank:"SBI",fraud_rate:1.8},{bank:"ICICI",fraud_rate:1.2},{bank:"HDFC",fraud_rate:0.9}],
        recent_alerts: [
          {id:"TXN8821",amount:98500,risk:"HIGH",bank:"PNB",time:"14:32"},
          {id:"TXN7743",amount:0.01,risk:"HIGH",bank:"AXIS",time:"14:28"},
          {id:"TXN6612",amount:149999,risk:"HIGH",bank:"SBI",time:"14:15"},
          {id:"TXN5500",amount:10000,risk:"MEDIUM",bank:"ICICI",time:"14:02"},
        ]
      });
    });
  }, []);

  if (!data) return <div className="loading">Loading dashboard…</div>;

  const maxH = Math.max(...data.hourly_fraud.map(h => h.fraud));
  const RISK_COLOR = r => r === "HIGH" ? "#ff3d71" : "#ffa500";

  return (
    <div>
      <div className="page-header">
        <h2>Live Dashboard</h2>
        <p>Real-time UPI fraud detection analytics</p>
      </div>

      <div className="metrics">
        {[
          { label:"Transactions Today", val: data.total_transactions_today.toLocaleString(), cls:"info" },
          { label:"Fraud Detected", val: data.fraud_detected_today, cls:"danger" },
          { label:"Amount Saved", val:"₹" + (data.amount_saved/100000).toFixed(1) + "L", cls:"success" },
          { label:"Fraud Rate", val: data.fraud_rate_today + "%", cls:"warn" },
        ].map(m => (
          <div className="metric-card" key={m.label}>
            <div className="metric-label">{m.label}</div>
            <div className={`metric-value ${m.cls}`}>{m.val}</div>
          </div>
        ))}
      </div>

      <div className="grid2">
        <div className="card">
          <div className="card-title">Fraud by Hour of Day</div>
          <div className="hourly-bars">
            {data.hourly_fraud.map(h => (
              <div className="hour-bar-wrap" key={h.hour}>
                <div className="hour-bar"
                  style={{
                    height: Math.max(4, h.fraud/maxH*80) + "px",
                    background: [0,1,2,3,23].includes(h.hour) ? "#ff3d71" : "#00e5ff"
                  }} />
              </div>
            ))}
          </div>
          <div style={{display:"flex",justifyContent:"space-between",fontSize:9,color:"var(--muted)",marginTop:4}}>
            <span>12AM</span><span>6AM</span><span>12PM</span><span>6PM</span><span>11PM</span>
          </div>
        </div>
        <div className="card">
          <div className="card-title">Fraud by Transaction Type</div>
          {data.fraud_by_type.map((t, i) => {
            const colors = ["#00e5ff","#ff3d71","#a8ff78","#ffa500"];
            const max = Math.max(...data.fraud_by_type.map(x => x.count));
            return (
              <div key={t.type} style={{ marginBottom:12 }}>
                <div style={{ display:"flex", justifyContent:"space-between", fontSize:12, marginBottom:4 }}>
                  <span>{t.type}</span>
                  <span style={{ fontFamily:"monospace", color:"var(--muted)" }}>{t.count}</span>
                </div>
                <div style={{ height:6, background:"var(--surface2)", borderRadius:3, overflow:"hidden" }}>
                  <div style={{ height:"100%", width:`${t.count/max*100}%`, background:colors[i], borderRadius:3 }} />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <div className="grid2">
        <div className="card">
          <div className="card-title">Top Risk Banks</div>
          {data.top_risk_banks.map(b => (
            <div className="risk-row" key={b.bank}>
              <span style={{ width:50, fontSize:13, fontWeight:500 }}>{b.bank}</span>
              <div style={{ flex:1, height:6, background:"var(--surface2)", borderRadius:3, overflow:"hidden" }}>
                <div style={{ height:"100%", width:`${b.fraud_rate/3.2*100}%`, background:"#ff3d71", borderRadius:3 }} />
              </div>
              <span style={{ fontFamily:"monospace", fontSize:12, color:"#ff3d71", width:40, textAlign:"right" }}>{b.fraud_rate}%</span>
            </div>
          ))}
        </div>
        <div className="card">
          <div className="card-title">Recent Fraud Alerts</div>
          {data.recent_alerts.map(a => (
            <div key={a.id} className="alert-item" style={{ borderLeftColor: RISK_COLOR(a.risk) }}>
              <span style={{ fontFamily:"monospace", fontSize:12, color:"#00e5ff", width:70 }}>{a.id}</span>
              <span style={{ fontFamily:"monospace", fontSize:13, flex:1 }}>₹{a.amount.toLocaleString()}</span>
              <span style={{ fontSize:11, color:"var(--muted)" }}>{a.bank} · {a.time}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
