import { useState, useEffect, useCallback } from "react";
import { getMe, updateAlertEmail, updateWhatsApp } from "../api";

// Inline CodeBlock to avoid layout shift
const Code = ({ children }) => (
  <code style={{ background:"var(--surface2)", padding:"2px 6px",
                 borderRadius:4, fontSize:12, fontFamily:"monospace" }}>
    {children}
  </code>
);

// Collapsible guide section — only renders content when open
function GuideSection({ title, children }) {
  const [open, setOpen] = useState(false);
  return (
    <div style={{ border:"1px solid var(--border)", borderRadius:8, overflow:"hidden", marginTop:12 }}>
      <button onClick={() => setOpen(o => !o)}
        style={{ width:"100%", display:"flex", alignItems:"center", justifyContent:"space-between",
                 padding:"10px 14px", background:"var(--surface2)", border:"none",
                 fontFamily:"'Syne',sans-serif", fontSize:13, fontWeight:600,
                 color:"var(--muted)", cursor:"pointer", textAlign:"left" }}>
        {title}
        <span style={{ transition:".2s", transform: open?"rotate(180deg)":"none" }}>▾</span>
      </button>
      {open && <div style={{ padding:"12px 14px" }}>{children}</div>}
    </div>
  );
}

// Single save field component to avoid repetition
function SaveField({ label, value, onChange, type="text", placeholder, onSave, saving, hint }) {
  return (
    <div>
      {hint && <p style={{ fontSize:13, color:"var(--muted)", marginBottom:10, lineHeight:1.6 }}>{hint}</p>}
      <div style={{ display:"flex", gap:8, alignItems:"flex-end", flexWrap:"wrap" }}>
        <div className="form-group" style={{ flex:1, minWidth:200, maxWidth:340 }}>
          <label className="form-label">{label}</label>
          <input className="form-input" type={type} value={value}
            onChange={e => onChange(e.target.value)} placeholder={placeholder} />
        </div>
        <button className="btn btn-primary" onClick={onSave} disabled={saving}
          style={{ flexShrink:0, marginBottom:1 }}>
          {saving ? "Saving…" : "Save"}
        </button>
      </div>
    </div>
  );
}

export default function SettingsPage() {
  const [user,       setUser]      = useState(() => {
    // Try to use cached user from localStorage to avoid loading flash
    try { return JSON.parse(localStorage.getItem("user") || "null"); } catch { return null; }
  });
  const [alertEmail, setAlert]     = useState("");
  const [whatsapp,   setWa]        = useState("");
  const [saving,     setSaving]    = useState("");
  const [toast,      setToast]     = useState(null);

  // Fetch full profile only once, merge into state
  useEffect(() => {
    getMe().then(u => {
      setUser(u);
      setAlert(u.alert_email || "");
      setWa(u.whatsapp_number || "");
    }).catch(() => {});
  }, []);

  const showToast = useCallback((type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  }, []);

  const saveEmail = async () => {
    setSaving("email");
    try { await updateAlertEmail(alertEmail); showToast("success", "✓ Alert email saved"); }
    catch(e) { showToast("error", e.message); }
    setSaving("");
  };

  const saveWa = async () => {
    setSaving("wa");
    try { await updateWhatsApp(whatsapp); showToast("success", "✓ WhatsApp number saved"); }
    catch(e) { showToast("error", e.message); }
    setSaving("");
  };

  return (
    <div>
      <div className="page-header">
        <h2>Settings</h2>
        <p>Account and notification preferences</p>
      </div>

      {/* Toast notification */}
      {toast && (
        <div style={{ position:"fixed", top:20, right:20, zIndex:999,
                      padding:"10px 16px", borderRadius:8, fontSize:13, fontWeight:600,
                      background: toast.type==="success" ? "rgba(168,255,120,.15)" : "rgba(255,61,113,.15)",
                      color:       toast.type==="success" ? "var(--accent3)" : "var(--accent2)",
                      border:`1px solid ${toast.type==="success" ? "rgba(168,255,120,.3)" : "rgba(255,61,113,.3)"}`,
                      boxShadow:"0 4px 20px rgba(0,0,0,.3)", animation:"slideIn .2s ease" }}>
          {toast.text}
        </div>
      )}

      {/* Profile — renders immediately from cache */}
      <div className="card" style={{ marginBottom:16 }}>
        <div className="card-title">Profile</div>
        <div style={{ display:"flex", alignItems:"center", gap:14 }}>
          <div style={{ width:48, height:48, borderRadius:"50%", flexShrink:0,
                        background:"rgba(0,229,255,.12)", border:"2px solid var(--accent)",
                        display:"flex", alignItems:"center", justifyContent:"center",
                        fontSize:18, fontWeight:700, color:"var(--accent)" }}>
            {user?.username?.[0]?.toUpperCase() || "?"}
          </div>
          <div>
            <div style={{ fontWeight:600, fontSize:15 }}>{user?.username || "—"}</div>
            <div style={{ fontSize:13, color:"var(--muted)" }}>{user?.email || "—"}</div>
            {user?.created_at && (
              <div style={{ fontSize:11, color:"var(--muted)", marginTop:3 }}>
                Member since {user.created_at.slice(0,10)}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Notifications card */}
      <div className="card" style={{ marginBottom:16 }}>
        <div className="card-title">Notifications</div>

        {/* Email */}
        <SaveField
          label="Alert Email Address"
          value={alertEmail}
          onChange={setAlert}
          type="email"
          placeholder="you@example.com"
          onSave={saveEmail}
          saving={saving==="email"}
          hint="Receive an email when a HIGH risk transaction is detected."
        />

        <div style={{ height:1, background:"var(--border)", margin:"16px 0" }} />

        {/* WhatsApp */}
        <SaveField
          label="WhatsApp Number (with country code)"
          value={whatsapp}
          onChange={setWa}
          type="tel"
          placeholder="+919876543210"
          onSave={saveWa}
          saving={saving==="wa"}
          hint="Receive a WhatsApp message for every HIGH risk transaction via Twilio."
        />

        {/* Setup guides — collapsed by default, zero cost until opened */}
        <GuideSection title="📧 Gmail SMTP Setup">
          <div style={{ background:"var(--surface2)", borderRadius:6, padding:12,
                        fontFamily:"monospace", fontSize:12, lineHeight:2 }}>
            <div style={{ color:"var(--muted)" }}># Google Account → Security → App Passwords → Generate</div>
            <div><span style={{ color:"var(--accent3)" }}>SMTP_USER</span>     = <span style={{ color:"#ffa500" }}>"your@gmail.com"</span></div>
            <div><span style={{ color:"var(--accent3)" }}>SMTP_PASSWORD</span> = <span style={{ color:"#ffa500" }}>"xxxx xxxx xxxx xxxx"</span></div>
          </div>
        </GuideSection>

        <GuideSection title="📱 Twilio WhatsApp Setup">
          <ol style={{ paddingLeft:16, fontSize:13, color:"var(--muted)", lineHeight:2 }}>
            <li>Go to <span style={{ color:"var(--accent)" }}>console.twilio.com</span> → create free account</li>
            <li>Messaging → Try it out → Send a WhatsApp message</li>
            <li>Send join code from your WhatsApp to <b>+1 415 523 8886</b></li>
            <li>Copy your Account SID and Auth Token</li>
            <li>Paste into <Code>backend/main.py</Code> and run <Code>pip install twilio</Code></li>
          </ol>
          <div style={{ background:"var(--surface2)", borderRadius:6, padding:12,
                        fontFamily:"monospace", fontSize:12, lineHeight:2, marginTop:8 }}>
            <div><span style={{ color:"var(--accent3)" }}>TWILIO_ACCOUNT_SID</span> = <span style={{ color:"#ffa500" }}>"ACxxxxxxxxx"</span></div>
            <div><span style={{ color:"var(--accent3)" }}>TWILIO_AUTH_TOKEN</span>  = <span style={{ color:"#ffa500" }}>"your_token"</span></div>
          </div>
        </GuideSection>
      </div>

      <style>{`
        @keyframes slideIn { from{opacity:0;transform:translateY(-8px)} to{opacity:1;transform:translateY(0)} }
      `}</style>
    </div>
  );
}
