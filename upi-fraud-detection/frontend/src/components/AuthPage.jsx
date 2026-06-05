import { useState } from "react";
import { login, register, setToken, setUser } from "../api";

export default function AuthPage({ onAuth }) {
  const [mode, setMode]       = useState("login"); // login | register
  const [form, setForm]       = useState({ username:"", email:"", password:"", alertEmail:"" });
  const [loading, setLoading] = useState(false);
  const [error, setError]     = useState(null);

  const set = (k, v) => setForm(f => ({ ...f, [k]: v }));

  const submit = async () => {
    setLoading(true); setError(null);
    try {
      let data;
      if (mode === "login") {
        data = await login(form.username, form.password);
      } else {
        if (!form.username || !form.email || !form.password)
          throw new Error("All fields are required");
        data = await register(form.username, form.email, form.password, form.alertEmail);
      }
      setToken(data.access_token);
      setUser({ username: data.username, email: data.email });
      onAuth();
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{
      minHeight: "100vh", background: "var(--bg)",
      display: "flex", alignItems: "center", justifyContent: "center",
    }}>
      <div style={{ width: 380 }}>
        {/* Logo */}
        <div style={{ textAlign:"center", marginBottom:32 }}>
          <div style={{ fontSize:40, marginBottom:8 }}>🛡</div>
          <h1 style={{ fontSize:22, fontWeight:700, color:"var(--accent)", letterSpacing:".05em" }}>FRAUD SHIELD</h1>
          <p style={{ fontSize:13, color:"var(--muted)", marginTop:4 }}>UPI Fraud Detection System</p>
        </div>

        <div className="card">
          {/* Tab toggle */}
          <div style={{ display:"flex", gap:4, marginBottom:20, background:"var(--surface2)", borderRadius:8, padding:4 }}>
            {["login","register"].map(m => (
              <button key={m} onClick={() => { setMode(m); setError(null); }}
                style={{
                  flex:1, padding:"7px 0", borderRadius:6, border:"none",
                  fontFamily:"'Syne',sans-serif", fontSize:13, fontWeight:600, cursor:"pointer",
                  background: mode===m ? "var(--accent)" : "transparent",
                  color: mode===m ? "#000" : "var(--muted)", transition:".15s",
                }}>
                {m === "login" ? "Sign In" : "Register"}
              </button>
            ))}
          </div>

          <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
            <div className="form-group">
              <label className="form-label">Username</label>
              <input className="form-input" value={form.username}
                onChange={e => set("username", e.target.value)}
                onKeyDown={e => e.key === "Enter" && submit()}
                placeholder="e.g. vignesh" />
            </div>

            {mode === "register" && (
              <div className="form-group">
                <label className="form-label">Email</label>
                <input className="form-input" type="email" value={form.email}
                  onChange={e => set("email", e.target.value)} placeholder="you@example.com" />
              </div>
            )}

            <div className="form-group">
              <label className="form-label">Password</label>
              <input className="form-input" type="password" value={form.password}
                onChange={e => set("password", e.target.value)}
                onKeyDown={e => e.key === "Enter" && submit()}
                placeholder="••••••••" />
            </div>

            {mode === "register" && (
              <div className="form-group">
                <label className="form-label">Alert Email (for fraud notifications)</label>
                <input className="form-input" type="email" value={form.alertEmail}
                  onChange={e => set("alertEmail", e.target.value)}
                  placeholder="Same as email or different" />
              </div>
            )}

            {error && (
              <div className="error-box">{error}</div>
            )}

            <button className="btn btn-primary" onClick={submit} disabled={loading}
              style={{ width:"100%", marginTop:4 }}>
              {loading ? "Please wait…" : mode === "login" ? "Sign In" : "Create Account"}
            </button>
          </div>

          {mode === "login" && (
            <p style={{ fontSize:12, color:"var(--muted)", textAlign:"center", marginTop:16 }}>
              No account?{" "}
              <span style={{ color:"var(--accent)", cursor:"pointer" }} onClick={() => setMode("register")}>
                Register here
              </span>
            </p>
          )}
        </div>
      </div>
    </div>
  );
}
