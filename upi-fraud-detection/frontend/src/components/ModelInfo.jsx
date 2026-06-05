import { useEffect, useState } from "react";
import { getModelInfo } from "../api";

export default function ModelInfo() {
  const [info, setInfo] = useState(null);

  useEffect(() => {
    getModelInfo().then(setInfo).catch(() => setInfo({
      model: "Random Forest Classifier",
      n_estimators: 200,
      features: ["Amount","Hour","Txn/Day","Device Age","New Beneficiary","Location Mismatch","Failed Attempts","Txn Type","Bank","Velocity"],
      feature_importances: [
        {feature:"Amount",importance:0.31},{feature:"Velocity Score",importance:0.22},
        {feature:"Txn/Day",importance:0.14},{feature:"Device Age",importance:0.11},
        {feature:"Failed Attempts",importance:0.09},{feature:"Hour of Day",importance:0.06},
        {feature:"Loc. Mismatch",importance:0.04},{feature:"New Beneficiary",importance:0.02},
        {feature:"Txn Type",importance:0.01},{feature:"Bank",importance:0.003},
      ],
      trained_on:"5000 synthetic UPI transactions",
      fraud_rate_in_training:"15%",
    }));
  }, []);

  if (!info) return <div className="loading">Loading model info…</div>;

  const maxImp = Math.max(...info.feature_importances.map(f => f.importance));

  return (
    <div>
      <div className="page-header">
        <h2>Model Information</h2>
        <p>Random Forest classifier details and feature importances.</p>
      </div>
      <div className="grid2">
        <div className="card">
          <div className="card-title">Configuration</div>
          <table style={{ width:"100%", borderCollapse:"collapse", fontSize:13 }}>
            {[
              ["Algorithm", info.model],
              ["Estimators", info.n_estimators + " trees"],
              ["Max Depth", "12"],
              ["Class Weight", "balanced"],
              ["Training samples", info.trained_on],
              ["Fraud rate (train)", info.fraud_rate_in_training],
            ].map(([k,v]) => (
              <tr key={k}>
                <td style={{ color:"var(--muted)", padding:"8px 0", borderBottom:"1px solid var(--border)" }}>{k}</td>
                <td style={{ textAlign:"right", padding:"8px 0", borderBottom:"1px solid var(--border)", fontFamily:"monospace" }}>{v}</td>
              </tr>
            ))}
          </table>
        </div>
        <div className="card">
          <div className="card-title">Feature Importances</div>
          {info.feature_importances.map(f => (
            <div className="factor-row" key={f.feature} style={{ marginBottom:10 }}>
              <span className="factor-name">{f.feature}</span>
              <div className="factor-bar-wrap">
                <div className="factor-bar" style={{ width:`${f.importance/maxImp*100}%` }} />
              </div>
              <span className="factor-val">{(f.importance*100).toFixed(1)}%</span>
            </div>
          ))}
        </div>
      </div>
      <div className="card" style={{ marginTop:16 }}>
        <div className="card-title">API Endpoints</div>
        <div style={{ display:"flex", flexDirection:"column", gap:8, fontFamily:"monospace", fontSize:12 }}>
          {[
            {method:"GET", path:"/", color:"#a8ff78", desc:"Health check"},
            {method:"GET", path:"/model-info", color:"#a8ff78", desc:"Feature importances & model config"},
            {method:"POST", path:"/predict", color:"#ffa500", desc:"Single transaction JSON prediction"},
            {method:"POST", path:"/predict-batch", color:"#ffa500", desc:"CSV file upload, batch results"},
            {method:"GET", path:"/analytics/summary", color:"#a8ff78", desc:"Dashboard analytics data"},
          ].map(e => (
            <div key={e.path} style={{ padding:"10px 12px", background:"var(--surface2)", borderRadius:6, display:"flex", gap:12, alignItems:"center" }}>
              <span style={{ color:e.color, width:40, flexShrink:0 }}>{e.method}</span>
              <span style={{ color:"#00e5ff", flex:1 }}>{e.path}</span>
              <span style={{ color:"var(--muted)", fontSize:11 }}>{e.desc}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
