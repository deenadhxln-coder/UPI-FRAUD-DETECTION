import { useState, useEffect } from "react";
import Dashboard from "./components/Dashboard";
import PredictForm from "./components/PredictForm";
import BatchUpload from "./components/BatchUpload";
import ModelInfo from "./components/ModelInfo";
import HistoryPage from "./components/HistoryPage";
import LiveAlerts from "./components/LiveAlerts";
import SettingsPage from "./components/SettingsPage";
import AuthPage from "./components/AuthPage";
import TrendGraph from "./components/TrendGraph";
import AIChatAssistant from "./components/AIChatAssistant";
import { getToken, clearToken, clearUser, getUser } from "./api";
import "./App.css";

const NAV = [
  { id:"dashboard", label:"Dashboard",    icon:"⊞" },
  { id:"predict",   label:"Predict",      icon:"⊙" },
  { id:"batch",     label:"Batch Upload", icon:"⊟" },
  { id:"history",   label:"History",      icon:"☰" },
  { id:"alerts",    label:"Live Alerts",  icon:"◉" },
  { id:"trend",     label:"Trend Graph",  icon:"↗" },
  { id:"ai",        label:"AI Analyst",   icon:"✦" },
  { id:"model",     label:"Model Info",   icon:"◎" },
  { id:"settings",  label:"Settings",     icon:"⚙" },
];

// Load Chart.js once globally
function loadChartJS() {
  if (window.Chart) return;
  const s = document.createElement("script");
  s.src = "https://cdnjs.cloudflare.com/ajax/libs/Chart.js/4.4.1/chart.umd.js";
  document.head.appendChild(s);
}

export default function App() {
  const [tab,    setTab]   = useState("dashboard");
  const [authed, setAuthed]= useState(!!getToken());
  const [user,   setUser2] = useState(getUser());
  const [theme,  setTheme] = useState(() => localStorage.getItem("theme") || "dark");

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme);
    localStorage.setItem("theme", theme);
  }, [theme]);

  useEffect(() => { loadChartJS(); }, []);

  const toggleTheme = () => setTheme(t => t === "dark" ? "light" : "dark");

  const handleAuth = () => { setAuthed(true); setUser2(getUser()); };
  const handleLogout = () => { clearToken(); clearUser(); setAuthed(false); setUser2(null); setTab("dashboard"); };

  if (!authed) return <AuthPage onAuth={handleAuth} />;

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="logo">
          <div className="logo-icon">🛡</div>
          <h1>FRAUD SHIELD</h1>
          <p>UPI Detection System</p>
        </div>
        <nav>
          {NAV.map(n => (
            <button key={n.id} className={`nav-item ${tab===n.id?"active":""}`} onClick={() => setTab(n.id)}>
              <span className="nav-icon">{n.icon}</span>
              {n.label}
              {n.id==="alerts" && (
                <span style={{ marginLeft:"auto", width:7, height:7, borderRadius:"50%",
                               background:"#a8ff78", boxShadow:"0 0 5px #a8ff78" }} />
              )}
              {n.id==="ai" && (
                <span style={{ marginLeft:"auto", fontSize:9, background:"rgba(0,229,255,.2)",
                               color:"var(--accent)", padding:"2px 5px", borderRadius:8 }}>AI</span>
              )}
            </button>
          ))}
        </nav>

        {/* Theme toggle + user */}
        <div style={{ marginTop:"auto", padding:"14px 16px", borderTop:"1px solid var(--border)" }}>
          {/* Theme toggle */}
          <button onClick={toggleTheme}
            style={{ width:"100%", marginBottom:10, display:"flex", alignItems:"center", gap:8,
                     padding:"7px 10px", background:"var(--surface2)", border:"1px solid var(--border)",
                     borderRadius:8, cursor:"pointer", fontFamily:"'Syne',sans-serif",
                     fontSize:12, color:"var(--muted)", transition:".2s" }}>
            <span style={{ fontSize:14 }}>{theme === "dark" ? "☀️" : "🌙"}</span>
            {theme === "dark" ? "Light Mode" : "Dark Mode"}
          </button>

          {/* User */}
          <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:8 }}>
            <div style={{ width:28, height:28, borderRadius:"50%", background:"rgba(0,229,255,.15)",
                          border:"1px solid var(--accent)", display:"flex", alignItems:"center",
                          justifyContent:"center", fontSize:12, fontWeight:700, color:"var(--accent)", flexShrink:0 }}>
              {user?.username?.[0]?.toUpperCase()}
            </div>
            <div style={{ fontSize:12, fontWeight:600, overflow:"hidden", textOverflow:"ellipsis", whiteSpace:"nowrap" }}>
              {user?.username}
            </div>
          </div>
          <button onClick={handleLogout} className="btn btn-outline"
            style={{ width:"100%", fontSize:11, padding:"6px 0" }}>Sign Out</button>
        </div>
      </aside>

      <main className="main">
        {tab==="dashboard" && <Dashboard />}
        {tab==="predict"   && <PredictForm />}
        {tab==="batch"     && <BatchUpload />}
        {tab==="history"   && <HistoryPage />}
        {tab==="alerts"    && <LiveAlerts />}
        {tab==="trend"     && <TrendGraph />}
        {tab==="ai"        && <AIChatAssistant />}
        {tab==="model"     && <ModelInfo />}
        {tab==="settings"  && <SettingsPage />}
      </main>
    </div>
  );
}
