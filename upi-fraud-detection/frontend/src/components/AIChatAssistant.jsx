import { useState, useRef, useEffect } from "react";
import { getHistoryStats, getHistory } from "../api";

const ANTHROPIC_API = "https://api.anthropic.com/v1/messages";

const WELCOME = {
  role: "assistant",
  content: "Hi! I'm your Fraud Analysis Assistant 🛡\n\nI can answer questions about your UPI transaction data. Try asking:\n• \"What is my overall fraud rate?\"\n• \"Which bank has the most fraud?\"\n• \"How many high risk transactions did I have?\"\n• \"What patterns do you see in my fraud data?\"",
};

export default function AIChatAssistant() {
  const [messages, setMessages] = useState([WELCOME]);
  const [input,    setInput]    = useState("");
  const [loading,  setLoading]  = useState(false);
  const [context,  setContext]  = useState(null);
  const bottomRef = useRef(null);

  // Load user's fraud data context on mount
  useEffect(() => {
    loadContext();
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior:"smooth" });
  }, [messages]);

  const loadContext = async () => {
    try {
      const [stats, history] = await Promise.all([
        getHistoryStats(),
        getHistory(200, 0, null),
      ]);

      // Build a rich context summary for Claude
      const txns = history.transactions;
      const bankFraud = {};
      const hourFraud = {};
      const typeFraud = {};

      txns.forEach(t => {
        if (!bankFraud[t.bank]) bankFraud[t.bank] = { total:0, fraud:0 };
        bankFraud[t.bank].total++;
        if (t.is_fraud) bankFraud[t.bank].fraud++;

        const h = t.hour_of_day;
        if (!hourFraud[h]) hourFraud[h] = { total:0, fraud:0 };
        hourFraud[h].total++;
        if (t.is_fraud) hourFraud[h].fraud++;

        if (!typeFraud[t.txn_type]) typeFraud[t.txn_type] = { total:0, fraud:0 };
        typeFraud[t.txn_type].total++;
        if (t.is_fraud) typeFraud[t.txn_type].fraud++;
      });

      const topBanks = Object.entries(bankFraud)
        .map(([b,v]) => `${b}: ${v.fraud}/${v.total} fraud (${(v.fraud/v.total*100).toFixed(1)}%)`)
        .join(", ");

      const topTypes = Object.entries(typeFraud)
        .map(([t,v]) => `${t}: ${v.fraud}/${v.total} fraud`)
        .join(", ");

      const recentHighRisk = txns.filter(t => t.risk_level === "HIGH").slice(0, 5)
        .map(t => `TXN ${t.txn_id}: ₹${t.amount} via ${t.bank} (${(t.fraud_probability*100).toFixed(1)}% prob)`).join("; ");

      const ctx = `
USER'S FRAUD DETECTION DATA SUMMARY:
- Total transactions analyzed: ${stats.total}
- Fraud detected: ${stats.fraud_count} (${stats.fraud_rate}% fraud rate)
- Legitimate: ${stats.legitimate_count}
- Total fraud amount: ₹${stats.fraud_amount?.toLocaleString() || 0}
- By risk level: ${stats.by_risk?.map(r => `${r.risk_level}: ${r.cnt}`).join(", ") || "N/A"}
- By bank (fraud/total): ${topBanks || "N/A"}
- By transaction type: ${topTypes || "N/A"}
- Recent HIGH risk transactions: ${recentHighRisk || "None"}
- ML Model: Random Forest (200 trees), trained on 5000 synthetic UPI transactions
- Key fraud signals: late night hours (12AM-4AM), high velocity, new devices, location mismatch, large/micro amounts
      `.trim();

      setContext(ctx);
    } catch(e) {
      console.error("Failed to load context:", e);
      setContext("No transaction data available yet. User hasn't run any predictions.");
    }
  };

  const send = async () => {
    const text = input.trim();
    if (!text || loading) return;
    setInput("");

    const userMsg = { role:"user", content: text };
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const systemPrompt = `You are a UPI Fraud Detection AI Assistant. You help users understand their fraud detection data and provide actionable insights.

Here is the user's current fraud data:
${context || "No data loaded yet."}

Guidelines:
- Be concise, friendly, and specific to their data
- Use ₹ for Indian Rupees
- Highlight patterns and give practical advice
- If asked about something not in the data, say so honestly
- Keep responses under 200 words unless detailed analysis is requested
- Use bullet points for lists`;

      // Build conversation history (skip welcome message, keep last 10)
      const history = messages
        .filter(m => m !== WELCOME)
        .slice(-10)
        .map(m => ({ role: m.role, content: m.content }));

      const response = await fetch(ANTHROPIC_API, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          model: "claude-sonnet-4-20250514",
          max_tokens: 1000,
          system: systemPrompt,
          messages: [...history, { role:"user", content: text }],
        }),
      });

      const data = await response.json();
      const reply = data.content?.[0]?.text || "Sorry, I couldn't get a response.";
      setMessages(prev => [...prev, { role:"assistant", content: reply }]);
    } catch(e) {
      setMessages(prev => [...prev, {
        role:"assistant",
        content: "⚠️ Couldn't connect to AI. Make sure you're using the Claude.ai interface which provides API access automatically.",
      }]);
    }
    setLoading(false);
  };

  const clear = () => { setMessages([WELCOME]); loadContext(); };

  const SUGGESTIONS = [
    "What is my fraud rate?",
    "Which bank has the most fraud?",
    "What time of day are fraud attempts highest?",
    "Give me a risk summary",
  ];

  return (
    <div style={{ display:"flex", flexDirection:"column", height:"calc(100vh - 100px)" }}>
      <div className="page-header">
        <h2>AI Fraud Analyst</h2>
        <p>Ask Claude anything about your UPI fraud data</p>
      </div>

      {/* Context loaded indicator */}
      <div style={{ display:"flex", alignItems:"center", gap:8, marginBottom:12,
                    padding:"8px 12px", background:"var(--surface)", border:"1px solid var(--border)",
                    borderRadius:8, fontSize:12 }}>
        <div style={{ width:7, height:7, borderRadius:"50%",
                      background: context ? "#a8ff78" : "#ffa500",
                      boxShadow: context ? "0 0 5px #a8ff78" : "none" }} />
        <span style={{ color: context ? "#a8ff78" : "var(--muted)" }}>
          {context ? "Fraud data loaded — AI has full context of your transactions" : "Loading your transaction data…"}
        </span>
        <button onClick={clear} className="btn btn-outline"
          style={{ marginLeft:"auto", fontSize:10, padding:"4px 10px" }}>Clear Chat</button>
      </div>

      {/* Messages */}
      <div className="card" style={{ flex:1, overflowY:"auto", marginBottom:12, padding:12 }}>
        <div style={{ display:"flex", flexDirection:"column", gap:12 }}>
          {messages.map((m, i) => (
            <div key={i} style={{
              display:"flex", gap:10,
              flexDirection: m.role === "user" ? "row-reverse" : "row",
              alignItems:"flex-start",
            }}>
              {/* Avatar */}
              <div style={{
                width:32, height:32, borderRadius:"50%", flexShrink:0,
                display:"flex", alignItems:"center", justifyContent:"center", fontSize:14,
                background: m.role==="user" ? "rgba(0,229,255,.15)" : "rgba(168,255,120,.12)",
                border: `1px solid ${m.role==="user" ? "var(--accent)" : "#a8ff78"}44`,
              }}>
                {m.role === "user" ? "👤" : "🛡"}
              </div>

              {/* Bubble */}
              <div style={{
                maxWidth:"75%", padding:"10px 14px", borderRadius:12,
                background: m.role==="user" ? "rgba(0,229,255,.08)" : "var(--surface2)",
                border: `1px solid ${m.role==="user" ? "rgba(0,229,255,.2)" : "var(--border)"}`,
                fontSize:13, lineHeight:1.7, whiteSpace:"pre-wrap",
                borderTopRightRadius: m.role==="user" ? 4 : 12,
                borderTopLeftRadius:  m.role==="user" ? 12 : 4,
              }}>
                {m.content}
              </div>
            </div>
          ))}

          {loading && (
            <div style={{ display:"flex", gap:10, alignItems:"flex-start" }}>
              <div style={{ width:32, height:32, borderRadius:"50%", flexShrink:0,
                            display:"flex", alignItems:"center", justifyContent:"center",
                            background:"rgba(168,255,120,.12)", border:"1px solid #a8ff7844" }}>🛡</div>
              <div style={{ padding:"12px 14px", background:"var(--surface2)",
                            border:"1px solid var(--border)", borderRadius:12,
                            borderTopLeftRadius:4 }}>
                <div style={{ display:"flex", gap:5 }}>
                  {[0,1,2].map(i => (
                    <div key={i} style={{ width:6, height:6, borderRadius:"50%", background:"var(--muted)",
                                          animation:`bounce .8s ${i*0.15}s infinite` }} />
                  ))}
                </div>
              </div>
            </div>
          )}
          <div ref={bottomRef} />
        </div>
      </div>

      {/* Quick suggestions */}
      {messages.length <= 1 && (
        <div style={{ display:"flex", gap:8, flexWrap:"wrap", marginBottom:10 }}>
          {SUGGESTIONS.map(s => (
            <button key={s} onClick={() => { setInput(s); }}
              style={{ padding:"6px 12px", background:"var(--surface2)", border:"1px solid var(--border)",
                       borderRadius:20, fontSize:12, color:"var(--muted)", cursor:"pointer",
                       fontFamily:"'Syne',sans-serif", transition:".15s" }}
              onMouseEnter={e => e.target.style.borderColor="var(--accent)"}
              onMouseLeave={e => e.target.style.borderColor="var(--border)"}>
              {s}
            </button>
          ))}
        </div>
      )}

      {/* Input */}
      <div style={{ display:"flex", gap:10 }}>
        <input className="form-input" value={input}
          onChange={e => setInput(e.target.value)}
          onKeyDown={e => e.key === "Enter" && !e.shiftKey && send()}
          placeholder="Ask about your fraud data… (Enter to send)"
          style={{ flex:1 }} />
        <button className="btn btn-primary" onClick={send} disabled={loading || !input.trim()}
          style={{ flexShrink:0, minWidth:80 }}>
          {loading ? "…" : "Send ↗"}
        </button>
      </div>

      <style>{`
        @keyframes bounce {
          0%,60%,100% { transform: translateY(0); }
          30% { transform: translateY(-5px); }
        }
      `}</style>
    </div>
  );
}
