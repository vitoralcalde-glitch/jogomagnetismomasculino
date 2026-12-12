// Servidor do jogo: acesso por e-mail da compra (Kiwify), IA, progresso salvo e administração.
// Segredos ficam só em variáveis de ambiente do Netlify, nunca no site.
import { getStore } from "@netlify/blobs";
import { createHmac, createHash, timingSafeEqual } from "node:crypto";

const MAX_DEVICES = 3;
const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

const buyers = () => getStore({ name: "buyers", consistency: "strong" });
const progress = () => getStore({ name: "progress", consistency: "strong" });
const normEmail = (e) => String(e || "").trim().toLowerCase().slice(0, 160);
const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
const keyOf = (email) => encodeURIComponent(email);
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const codes = () => String(process.env.ACCESS_CODE || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const codeOk = (c) => { const v = String(c || "").trim().toLowerCase(); return !!v && codes().includes(v); };

// limite simples para a IA (por e-mail ou IP)
const hits = new Map();
function limited(id) {
  const now = Date.now(), h = (hits.get(id) || []).filter((t) => now - t < 600000);
  h.push(now); hits.set(id, h); if (hits.size > 5000) hits.clear();
  return h.length > 40;
}

// limite de tentativas de entrada e de painel, por IP
const tries = new Map();
function tooMany(id, max) {
  const now = Date.now(), h = (tries.get(id) || []).filter((x) => now - x < 600000);
  h.push(now); tries.set(id, h); if (tries.size > 5000) tries.clear();
  return h.length > max;
}
// teto diário de chamadas de IA por comprador, gravado no Blobs
const DAILY_AI = (() => { const n = parseInt(process.env.DAILY_AI || "80", 10); return Number.isFinite(n) && n > 0 ? n : 80; })();
const usage = () => getStore({ name: "usage", consistency: "strong" });
async function overDaily(email) {
  try {
    const k = keyOf(email) + "_" + new Date().toISOString().slice(0, 10), st = usage();
    const cur = (await st.get(k, { type: "json" })) || { n: 0 };
    if (cur.n >= DAILY_AI) return true;
    cur.n += 1; await st.setJSON(k, cur); return false;
  } catch (e) { return false; }
}

// Confere se quem chama tem acesso: código de teste (ACCESS_CODE) ou e-mail de comprador ativo.
async function access(body, register) {
  if (codeOk(body.code)) return { ok: true, admin: true };
  const email = normEmail(body.email), device = String(body.device || "").slice(0, 64);
  if (!validEmail(email) || !device) return { ok: false, status: 401, error: "auth" };
  const store = buyers(), rec = await store.get(keyOf(email), { type: "json" });
  if (!rec) return { ok: false, status: 401, error: "not_found" };
  if (rec.status !== "active") return { ok: false, status: 403, error: "revoked" };
  const devs = Array.isArray(rec.devices) ? rec.devices : [];
  if (!devs.includes(device)) {
    if (!register) return { ok: false, status: 401, error: "auth" };
    // passou do limite: sai o aparelho que entrou primeiro, entra o novo (o progresso fica no e-mail)
    while (devs.length >= MAX_DEVICES) devs.shift();
    devs.push(device); rec.devices = devs; rec.lastLogin = new Date().toISOString();
    await store.setJSON(keyOf(email), rec);
  } else if (!rec.lastSeen || Date.now() - Date.parse(rec.lastSeen) > 5 * 60 * 1000) {
    // último acesso, para o painel (grava no máximo a cada 5 minutos)
    rec.lastSeen = new Date().toISOString();
    try { await store.setJSON(keyOf(email), rec); } catch (e) {}
  }
  return { ok: true, email };
}

async function login(body) {
  const a = await access(body, true);
  if (!a.ok) return json({ error: a.error }, a.status);
  let saved = null;
  if (a.email) { try { saved = await progress().get(keyOf(a.email), { type: "json" }); } catch (e) {} }
  return json({ ok: true, progress: saved });
}

// ---------- mural da cidade: só números e "Nº · arquétipo", nunca nome ou e-mail ----------
const MURAL_MIN = (() => { const n = parseInt(process.env.MURAL_MIN || "50", 10); return Number.isFinite(n) && n > 0 ? n : 50; })();
const mural = () => getStore({ name: "mural", consistency: "strong" });
const hashOf = (email) => createHash("sha256").update("7s:" + email).digest("hex").slice(0, 16);
function muralEntry(state) {
  if (!state || !state.pacto) return null;
  const days = state.days && typeof state.days === "object" ? state.days : {};
  let n = 0; for (let i = 1; i <= 7; i++) if (days[i] && days[i].status === "ok") n++;
  const num = Math.max(0, Math.min(9999, parseInt(state.num, 10) || 0));
  const arq = ["aguia", "lobo", "leao"].includes(state.arq) ? state.arq : "";
  return { n, f: "", num, arq };
}
function muralView(all, min, peek) {
  const list = Object.values((all && all.p) || {}).filter((e) => e && typeof e === "object");
  const total = list.length, on = total >= min;
  if (!on && !peek) return { ok: true, on: false };
  const d = [0, 0, 0, 0, 0, 0, 0];
  for (const e of list) for (let i = 0; i < Math.min(7, e.n || 0); i++) d[i]++;
  const fim = list.filter((e) => e.f).sort((a, b) => (a.f < b.f ? 1 : a.f > b.f ? -1 : 0));
  return { ok: true, on, total, d, fim: fim.length, last: fim.slice(0, 6).map((e) => ({ num: e.num, arq: e.arq })) };
}
async function muralTouch(email, state) {
  try {
    const e = muralEntry(state); if (!e) return;
    const st = mural(), all = (await st.get("all", { type: "json" })) || { p: {} }, k = hashOf(email), cur = all.p[k];
    // o progresso no mural nunca anda para trás, e a data de chegada é a do servidor, gravada uma vez só
    if (cur) e.n = Math.max(e.n, cur.n || 0);
    e.f = e.n === 7 ? ((cur && cur.f) || new Date().toISOString()) : "";
    if (cur && cur.n === e.n && cur.f === e.f && cur.num === e.num && cur.arq === e.arq) return;
    all.p[k] = e; await st.setJSON("all", all);
  } catch (err) { console.error("mural", String((err && err.message) || err).slice(0, 120)); }
}
// acesso revogado (reembolso ou bloqueio): sai do mural
async function muralDrop(email) {
  try {
    const st = mural(), all = await st.get("all", { type: "json" }), k = hashOf(email);
    if (all && all.p && all.p[k]) { delete all.p[k]; await st.setJSON("all", all); }
  } catch (err) { console.error("mural", String((err && err.message) || err).slice(0, 120)); }
}
async function muralGet(body) {
  const a = await access(body, false);
  if (!a.ok) return json({ error: a.error }, a.status);
  const all = (await mural().get("all", { type: "json" })) || { p: {} };
  return json(muralView(all, MURAL_MIN, !!a.admin));
}

async function saveProgress(body) {
  const a = await access(body, false);
  if (!a.ok) return json({ error: a.error }, a.status);
  if (!a.email) return json({ ok: true, skipped: true });
  if (!body.state || typeof body.state !== "object" || JSON.stringify(body.state).length > 300000) return json({ error: "bad_state" }, 400);
  await progress().setJSON(keyOf(a.email), { at: Date.now(), state: body.state });
  await muralTouch(a.email, body.state);
  return json({ ok: true });
}

async function ai(body, req, context) {
  const a = await access(body, false);
  if (!a.ok) return json({ error: a.error }, a.status);
  const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "x";
  if (limited(a.email || ip)) return json({ error: "rate_limited" }, 429);
  if (a.email && (await overDaily(a.email))) return json({ error: "rate_limited" }, 429);
  const prompt = String(body.prompt || "").slice(0, 12000);
  if (!prompt) return json({ error: "empty" }, 400);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: "no_key" }, 500);
  // O pensamento do modelo conta no limite de tokens. Pedimos sem pensamento e, se o modelo
  // não aceitar esse pedido (400), tentamos de novo no padrão, com folga para ele pensar e responder.
  const call = (version, extra, max) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": version },
      body: JSON.stringify(Object.assign({ model: process.env.AI_MODEL || "claude-haiku-5-5", max_tokens: max || 4000, messages: [{ role: "user", content: prompt }] }, extra || {})),
    });
  const ver = process.env.ANTHROPIC_VERSION || "2026-10-21";
  const textOf = (data) => {
    if (Array.isArray(data.content)) return data.content.filter((c) => c && c.type === "text").map((c) => c.text).join("");
    return typeof data.content === "string" ? data.content : "";
  };
  let r;
  try {
    r = await call(ver, { thinking: { type: "disabled" } });
    if (r.status === 400) r = await call(ver);
    if (r.status === 400 && !process.env.ANTHROPIC_VERSION) r = await call("2023-06-01");
  } catch (e) {
    return json({ error: "network", detail: String((e && e.message) || e).slice(0, 160) }, 502);
  }
  if (r.status === 429) return json({ error: "rate_limited" }, 429);
  if (!r.ok) {
    // mensagem de erro da API (nunca contém a chave), para facilitar o diagnóstico
    let detail = "";
    try { const e = await r.json(); detail = String((e.error && e.error.type + ": " + e.error.message) || "").slice(0, 200); } catch (e) {}
    return json({ error: "upstream", status: r.status, detail }, 502);
  }
  let data = await r.json();
  let text = textOf(data);
  if (!text && data.stop_reason === "max_tokens") {
    // o limite acabou antes do texto: uma única nova tentativa, com mais folga
    try { const r2 = await call(ver, null, 8000); if (r2.ok) { data = await r2.json(); text = textOf(data); } } catch (e) {}
  }
  if (!text) return json({ error: "empty_reply", detail: "stop: " + String(data.stop_reason || "") }, 502);
  return json({ text });
}

// Aviso de compra da Kiwify. Protegido pelo segredo na URL (?k=WEBHOOK_SECRET).
function pick(o, paths) {
  for (const p of paths) {
    let v = o;
    for (const k of p.split(".")) v = v && typeof v === "object" ? v[k] : undefined;
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return "";
}
async function kiwify(req, url) {
  const secret = process.env.WEBHOOK_SECRET || "";
  if (!secret || !safeEq(url.searchParams.get("k") || "", secret)) return json({ error: "auth" }, 401);
  const rawBody = await req.text();
  let b; try { b = JSON.parse(rawBody); } catch (e) { return json({ error: "bad_json" }, 400); }
  const store = buyers();
  const ev = String(pick(b, ["webhook_event_type", "event", "type", "order.webhook_event_type"])).toLowerCase();
  const st = String(pick(b, ["order_status", "status", "order.order_status", "data.order_status", "data.status"])).toLowerCase();
  const email = normEmail(pick(b, ["Customer.email", "customer.email", "order.Customer.email", "data.Customer.email", "data.customer.email", "buyer.email", "email"]));
  const name = String(pick(b, ["Customer.full_name", "Customer.first_name", "customer.full_name", "customer.name", "order.Customer.full_name", "data.customer.name"])).slice(0, 80);
  const product = String(pick(b, ["Product.product_name", "product.name", "order.Product.product_name", "data.product.name"])).slice(0, 120);
  const productId = String(pick(b, ["Product.product_id", "product.id", "order.Product.product_id", "data.product.id"])).slice(0, 80);
  const order = String(pick(b, ["order_id", "order.order_id", "data.order_id", "id"])).slice(0, 80);
  // assinatura da Kiwify (HMAC-SHA1 do corpo com o token do webhook): só registrada, para diagnóstico
  let sig = "none";
  const got = url.searchParams.get("signature");
  if (got && process.env.KIWIFY_TOKEN) sig = safeEq(createHmac("sha1", process.env.KIWIFY_TOKEN).update(rawBody).digest("hex"), got) ? "ok" : "mismatch";
  const what = ev + " " + st;
  let action = "ignored";
  const want = String(process.env.KIWIFY_PRODUCT || "").trim().toLowerCase();
  const productMatch = !want || product.toLowerCase().includes(want) || productId.toLowerCase() === want;
  if (validEmail(email) && productMatch) {
    const k = keyOf(email), cur = (await store.get(k, { type: "json" })) || { email, devices: [] };
    if (/refund|reembols|chargeback|chargedback|cancel/.test(what)) {
      cur.status = "revoked"; cur.revokedAt = new Date().toISOString(); action = "revoked";
      await store.setJSON(k, cur); await muralDrop(email);
    } else if (/(^|[^a-z])(approved|aprovad[a-z]*|paid|pago|completed?)([^a-z]|$)/.test(what)) {
      cur.status = "active"; cur.name = name || cur.name || ""; cur.order = order; cur.product = product; cur.at = cur.at || new Date().toISOString(); action = "granted";
      await store.setJSON(k, cur);
    }
  }
  // guarda só um resumo do último aviso, para conferir se a integração está chegando
  await store.setJSON("_last", { at: new Date().toISOString(), event: ev, status: st, hasEmail: validEmail(email), product, productMatch, action, signature: sig, keys: Object.keys(b).slice(0, 30) });
  return json({ ok: true, action });
}

// Administração: liberar, bloquear, zerar aparelhos e listar. Protegida pelo ADMIN_SECRET.
// resumo do personagem para o painel: nível, XP, % para o próximo nível e Sombras vencidas
const RANK = ["Invisível", "Notado", "Presente", "Ouvido", "Firme", "Respeitado", "Influente", "Magnético"];
const ARQ_NOME = { aguia: "Águia", lobo: "Lobo", leao: "Leão" };
async function resumoJogo(email) {
  try {
    const p = await progress().get(keyOf(email), { type: "json" });
    const st = p && p.state;
    if (!st || typeof st !== "object") return null;
    const xp = Math.max(0, parseInt(st.xp, 10) || 0);
    const days = st.days && typeof st.days === "object" ? st.days : {};
    let n = 0; for (let i = 1; i <= 7; i++) if (days[i] && days[i].status === "ok") n++;
    return {
      pacto: !!st.pacto, nome: String(st.nome || "").slice(0, 40), arq: ARQ_NOME[st.arq] || "",
      nivel: Math.floor(xp / 150) + 1, xp, pctNivel: Math.round((xp % 150) / 150 * 100),
      sombras: n, pctJogo: Math.round(n / 7 * 100), patente: RANK[n] || "", salvo: p.at || 0,
    };
  } catch (e) { return null; }
}

async function admin(body) {
  const secret = process.env.ADMIN_SECRET || "";
  if (!secret || !safeEq(body.secret || "", secret)) return json({ error: "auth" }, 401);
  const store = buyers(), email = normEmail(body.email), k = keyOf(email);
  if (body.action === "list") {
    const { blobs } = await store.list();
    const out = [];
    for (const b of blobs.slice(0, 500)) {
      if (b.key === "_last") continue;
      const r = await store.get(b.key, { type: "json" });
      if (r) out.push({ email: r.email, status: r.status, devices: (r.devices || []).length, at: r.at || "", manual: !!r.manual, visto: [r.lastSeen, r.lastLogin].filter(Boolean).sort().pop() || "", jogo: await resumoJogo(r.email) });
    }
    return json({ ok: true, buyers: out, last: await store.get("_last", { type: "json" }) });
  }
  if (!validEmail(email)) return json({ error: "bad_email" }, 400);
  const cur = (await store.get(k, { type: "json" })) || { email, devices: [] };
  if (body.action === "add") { cur.status = "active"; cur.manual = true; cur.at = cur.at || new Date().toISOString(); }
  else if (body.action === "remove") { cur.status = "revoked"; cur.revokedAt = new Date().toISOString(); }
  else if (body.action === "reset_devices") { cur.devices = []; }
  else return json({ error: "bad_action" }, 400);
  await store.setJSON(k, cur);
  if (body.action === "remove") await muralDrop(email);
  return json({ ok: true, email, status: cur.status, devices: (cur.devices || []).length });
}

export default async (req, context) => {
  const url = new URL(req.url);
  if (req.method !== "POST") return json({ error: "method" }, 405);
  try {
    if (url.pathname === "/api/kiwify") return await kiwify(req, url);
    let body; try { body = await req.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
    if (!body || typeof body !== "object") return json({ error: "bad_json" }, 400);
    const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "x";
    // código de acesso errado: limite de tentativas em qualquer rota
    if (body.code && !codeOk(body.code) && tooMany("c:" + ip, 20)) return json({ error: "rate_limited" }, 429);
    if (url.pathname === "/api/mural" && tooMany("m:" + ip, 40)) return json({ error: "rate_limited" }, 429);
    if ((url.pathname === "/api/login" || (url.pathname === "/api/ai" && body.check)) && tooMany("l:" + ip, 20)) return json({ error: "rate_limited" }, 429);
    if (url.pathname === "/api/admin" && tooMany("a:" + ip, 30)) return json({ error: "rate_limited" }, 429);
    if (url.pathname === "/api/check") {
      if (tooMany("k:" + ip, 60)) return json({ error: "rate_limited" }, 429);
      const a = await access(body, false);
      return a.ok ? json({ ok: true }) : json({ error: a.error }, a.status);
    }
    if (url.pathname === "/api/login") return await login(body);
    if (url.pathname === "/api/save") return await saveProgress(body);
    if (url.pathname === "/api/admin") return await admin(body);
    if (url.pathname === "/api/mural") return await muralGet(body);
    if (url.pathname === "/api/ai") return body.check ? await login(body) : await ai(body, req, context);
    return json({ error: "not_found" }, 404);
  } catch (e) {
    return json({ error: "server", detail: String((e && e.message) || e).slice(0, 160) }, 500);
  }
};

export const config = { path: ["/api/ai", "/api/login", "/api/save", "/api/kiwify", "/api/admin", "/api/mural", "/api/check"] };
