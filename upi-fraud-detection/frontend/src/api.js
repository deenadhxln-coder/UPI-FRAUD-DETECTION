const BASE = import.meta.env.VITE_API_URL || "http://localhost:8000";

// ─── Token Storage ────────────────────────────────────────────────────────
export const getToken  = () => localStorage.getItem("token");
export const setToken  = (t) => localStorage.setItem("token", t);
export const clearToken= () => localStorage.removeItem("token");
export const getUser   = () => JSON.parse(localStorage.getItem("user") || "null");
export const setUser   = (u) => localStorage.setItem("user", JSON.stringify(u));
export const clearUser = () => localStorage.removeItem("user");

function authHeaders() {
  const t = getToken();
  return t ? { Authorization: `Bearer ${t}` } : {};
}

async function apiFetch(path, options = {}) {
  const res = await fetch(`${BASE}${path}`, {
    ...options,
    headers: { "Content-Type": "application/json", ...authHeaders(), ...(options.headers || {}) },
  });
  if (res.status === 401) { clearToken(); clearUser(); window.location.reload(); }
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: res.statusText }));
    throw new Error(err.detail || "Request failed");
  }
  return res.json();
}

// ─── Auth ─────────────────────────────────────────────────────────────────
export async function register(username, email, password, alertEmail) {
  return apiFetch("/auth/register", {
    method: "POST",
    body: JSON.stringify({ username, email, password, alert_email: alertEmail }),
  });
}

export async function login(username, password) {
  const form = new URLSearchParams({ username, password });
  const res  = await fetch(`${BASE}/auth/login`, { method: "POST", body: form });
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || "Login failed"); }
  return res.json();
}

export async function getMe() { return apiFetch("/auth/me"); }

export async function updateAlertEmail(email) {
  return apiFetch("/auth/alert-email", { method: "PUT", body: JSON.stringify({ alert_email: email }) });
}

export async function updateWhatsApp(number) {
  return apiFetch("/auth/whatsapp", { method: "PUT", body: JSON.stringify({ whatsapp_number: number }) });
}

// ─── Predict ──────────────────────────────────────────────────────────────
export async function predictSingle(txn) {
  return apiFetch("/predict", { method: "POST", body: JSON.stringify(txn) });
}

export async function predictBatch(file) {
  const form = new FormData();
  form.append("file", file);
  const res = await fetch(`${BASE}/predict-batch`, { method: "POST", headers: authHeaders(), body: form });
  if (!res.ok) { const e = await res.json(); throw new Error(e.detail || "Batch failed"); }
  return res.json();
}

// ─── History ──────────────────────────────────────────────────────────────
export async function getHistory(limit = 50, offset = 0, risk = null) {
  let url = `/history?limit=${limit}&offset=${offset}`;
  if (risk) url += `&risk=${risk}`;
  return apiFetch(url);
}

export async function getHistoryStats() { return apiFetch("/history/stats"); }

export async function deleteTransaction(txnId) {
  return apiFetch(`/history/${txnId}`, { method: "DELETE" });
}

// ─── Export ───────────────────────────────────────────────────────────────
async function fetchBlob(path, filename) {
  const res  = await fetch(`${BASE}${path}`, { headers: authHeaders() });
  const blob = await res.blob();
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

export const exportCSV   = () => fetchBlob("/export/csv",   "fraud_history.csv");
export const exportExcel = () => fetchBlob("/export/excel", "fraud_report.xlsx");

// ─── Analytics & Model ────────────────────────────────────────────────────
export async function getAnalytics() { return apiFetch("/analytics/summary"); }
export async function getModelInfo() { return apiFetch("/model-info"); }

// ─── WebSocket ────────────────────────────────────────────────────────────
export function connectAlertSocket(onMessage) {
  const ws = new WebSocket("ws://localhost:8000/ws/alerts");
  ws.onmessage = (e) => onMessage(JSON.parse(e.data));
  ws.onerror   = () => console.warn("WebSocket unavailable");
  return ws;
}
