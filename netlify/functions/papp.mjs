// v2 // App do Protocolo Magnetismo Masculino: acesso pelo e-mail da compra, progresso dos 21 dias,
// diário e lembrete no celular. Mora em /app/ (e em magnetismomasculino.com.br/app/ pelo proxy).
import { createHmac, timingSafeEqual } from "node:crypto";
import { pbuyers, pstate, normEmail, validEmail, keyOf, hojeBRT, diaAtual, vapid, enviar, fmtHora } from "../lib/papp-core.mjs";
import { DIAS, COMECE, PILARES, pilarDoDia } from "../lib/papp-dias.mjs";

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
const safeEq = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};
const codes = () => String(process.env.ACCESS_CODE || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
const codeOk = (c) => { const v = String(c || "").trim().toLowerCase(); return !!v && codes().includes(v); };

const tries = new Map();
function tooMany(id, max) {
  const now = Date.now(), h = (tries.get(id) || []).filter((x) => now - x < 600000);
  h.push(now); tries.set(id, h); if (tries.size > 5000) tries.clear();
  return h.length > max;
}

// quem pode entrar: comprador ativo do Protocolo, ou o código de teste do Vitor
async function access(body) {
  const email = normEmail(body.email);
  if (!validEmail(email)) return { ok: false, status: 401, error: "auth" };
  if (codeOk(body.code)) return { ok: true, email, teste: true };
  const rec = await pbuyers().get(keyOf(email), { type: "json" });
  if (!rec) return { ok: false, status: 401, error: "not_found" };
  if (rec.status !== "active") return { ok: false, status: 403, error: "revoked" };
  return { ok: true, email, compra: rec.manual ? "" : (rec.at || "") };
}

async function carregar(email, compra) {
  const st = pstate(), k = keyOf(email);
  let s = await st.get(k, { type: "json" });
  if (!s) {
    // o Dia 1 é o dia da compra; sem data de compra, é o primeiro acesso
    const inicio = compra ? hojeBRT(Date.parse(compra)) : hojeBRT();
    s = { email, inicio, feito: {}, comece: {}, notas: {}, push: null, criado: new Date().toISOString() };
    await st.setJSON(k, s);
  }
  return s;
}

function visao(s) {
  const hoje = diaAtual(s.inicio);
  const dia = Math.min(hoje, 21);
  // sequência: dias seguidos feitos, contando de hoje (ou de ontem, se hoje ainda não foi feito)
  let seq = 0;
  for (let n = s.feito[dia] ? dia : dia - 1; n >= 1 && s.feito[n]; n--) seq++;
  const feitos = Object.keys(s.feito).filter((n) => s.feito[n]).length;
  return {
    inicio: s.inicio, hoje, dia, concluido: hoje > 21, pilar: PILARES[pilarDoDia(dia)],
    feito: s.feito, comece: s.comece || {}, notas: s.notas || {}, sequencia: seq, feitos,
    lembrete: s.push ? { hora: s.push.hora, ativo: true } : null,
    onboard: !!s.onboard,
    dias: DIAS.slice(1).map((d, i) => ({ n: i + 1, t: d.t, m: d.m, pilar: PILARES[pilarDoDia(i + 1)] })),
    comeceAulas: COMECE,
  };
}

async function entrar(body) {
  const a = await access(body);
  if (!a.ok) return json({ error: a.error }, a.status);
  const s = await carregar(a.email, a.compra);
  return json({ ok: true, email: a.email, teste: !!a.teste, ...visao(s) });
}

async function marcar(body) {
  const a = await access(body);
  if (!a.ok) return json({ error: a.error }, a.status);
  const st = pstate(), k = keyOf(a.email), s = await carregar(a.email, a.compra);
  const hoje = Math.min(diaAtual(s.inicio), 21);
  if (body.tipo === "comece") {
    const i = parseInt(body.n, 10);
    if (!(i >= 0 && i < COMECE.length)) return json({ error: "bad_n" }, 400);
    s.comece = s.comece || {}; s.comece[i] = body.feito ? new Date().toISOString() : null;
  } else {
    const n = parseInt(body.n, 10);
    // só dá para marcar dias que já chegaram
    if (!(n >= 1 && n <= hoje)) return json({ error: "bloqueado" }, 400);
    s.feito[n] = body.feito ? new Date().toISOString() : null;
    if (typeof body.nota === "string") { s.notas = s.notas || {}; s.notas[n] = body.nota.trim().slice(0, 280); }
  }
  s.at = Date.now();
  await st.setJSON(k, s);
  return json({ ok: true, ...visao(s) });
}

// acerta o calendário do aluno: pergunta do primeiro acesso ("em que dia você está?")
// e o botão "Concluí a aula de hoje" que vem das aulas da Kiwify
async function ajustar(body) {
  const a = await access(body);
  if (!a.ok) return json({ error: a.error }, a.status);
  const st = pstate(), k = keyOf(a.email), s = await carregar(a.email, a.compra);
  const d = parseInt(body.dia, 10);
  if (!(d >= 1 && d <= 21)) return json({ error: "bad_dia" }, 400);
  const agora = Date.now(), hoje = diaAtual(s.inicio);
  // na pergunta inicial o aluno escolhe o dia; vindo da aula, o calendário só anda para frente
  if (body.reset || d > hoje) s.inicio = hojeBRT(agora - (d - 1) * 86400000);
  const iso = new Date(agora).toISOString();
  if (body.anteriores) for (let n = 1; n < d; n++) if (!s.feito[n]) s.feito[n] = iso;
  if (body.feitoHoje && !s.feito[d]) s.feito[d] = iso;
  s.onboard = true; s.at = agora;
  await st.setJSON(k, s);
  return json({ ok: true, ...visao(s) });
}

async function lembrete(body) {
  const a = await access(body);
  if (!a.ok) return json({ error: a.error }, a.status);
  const st = pstate(), k = keyOf(a.email), s = await carregar(a.email, a.compra);
  if (body.desligar) { s.push = null; }
  else {
    const sub = body.sub, hora = Number(body.hora);
    if (!sub || !sub.endpoint || !/^https:\/\//.test(sub.endpoint) || !sub.keys) return json({ error: "bad_sub" }, 400);
    if (!(hora >= 5 && hora <= 23 && Number.isInteger(hora * 2))) return json({ error: "bad_hora" }, 400);
    s.push = { sub, hora, em: new Date().toISOString() };
    if (body.testar) {
      const r = await enviar(sub, { title: "Lembrete ativado", body: `Todo dia às ${fmtHora(hora)} eu te lembro do treino do dia.`, url: "./" });
      if (r === "gone") return json({ error: "sub_invalida" }, 400);
    }
  }
  await st.setJSON(k, s);
  return json({ ok: true, ...visao(s) });
}

// pega um valor do corpo do webhook da Kiwify, que muda de formato conforme o evento
function pick(o, paths) {
  for (const p of paths) {
    let v = o;
    for (const part of p.split(".")) { if (v && typeof v === "object" && part in v) v = v[part]; else { v = undefined; break; } }
    if (v !== undefined && v !== null && v !== "") return v;
  }
  return "";
}

// compra do Protocolo na Kiwify libera o app; reembolso ou chargeback bloqueia
async function kiwify(req, url) {
  const secret = process.env.WEBHOOK_SECRET || "";
  if (!secret || !safeEq(url.searchParams.get("k") || "", secret)) return json({ error: "auth" }, 401);
  const raw = await req.text();
  let b; try { b = JSON.parse(raw); } catch (e) { return json({ error: "bad_json" }, 400); }
  const ev = String(pick(b, ["webhook_event_type", "event", "type", "order.webhook_event_type"])).toLowerCase();
  const stt = String(pick(b, ["order_status", "status", "order.order_status", "data.order_status", "data.status"])).toLowerCase();
  const email = normEmail(pick(b, ["Customer.email", "customer.email", "order.Customer.email", "data.Customer.email", "data.customer.email", "buyer.email", "email"]));
  const product = String(pick(b, ["Product.product_name", "product.name", "order.Product.product_name", "data.product.name"])).slice(0, 120);
  const quando = String(pick(b, ["approved_date", "created_at", "order.approved_date", "order.created_at", "data.approved_date"]));
  const what = ev + " " + stt;
  const p = product.toLowerCase();
  // só o Protocolo Magnetismo Masculino (não o 7 Sombras nem os guias)
  const match = p.includes("protocolo magnetismo masculino") || (p.includes("magnetismo masculino") && !p.includes("sombras"));
  let action = "ignored";
  const store = pbuyers();
  if (validEmail(email) && match) {
    const k = keyOf(email), cur = (await store.get(k, { type: "json" })) || { email };
    if (/refund|reembols|chargeback|chargedback|cancel/.test(what)) {
      cur.status = "revoked"; cur.revokedAt = new Date().toISOString(); action = "revoked";
    } else if (/(^|[^a-z])(approved|aprovad[a-z]*|paid|pago|completed?)([^a-z]|$)/.test(what)) {
      const t = Date.parse(quando.replace(" ", "T"));
      cur.status = "active"; cur.product = product; cur.at = cur.at || (Number.isFinite(t) ? new Date(t).toISOString() : new Date().toISOString()); action = "granted";
    }
    if (action !== "ignored") await store.setJSON(k, cur);
  }
  await store.setJSON("_last", { at: new Date().toISOString(), event: ev, status: stt, hasEmail: validEmail(email), product, match, action });
  return json({ ok: true, action });
}

// painel: listar alunos do app, liberar ou bloquear à mão. Protegido pelo ADMIN_SECRET do jogo.
async function admin(body) {
  const secret = process.env.ADMIN_SECRET || "";
  if (!secret || !safeEq(body.secret || "", secret)) return json({ error: "auth" }, 401);
  const store = pbuyers();
  if (body.action === "list") {
    const { blobs } = await store.list(), st = pstate(), out = [];
    for (const b of blobs.slice(0, 500)) {
      if (b.key.startsWith("_")) continue;
      const r = await store.get(b.key, { type: "json" }); if (!r) continue;
      const s = await st.get(b.key, { type: "json" });
      const v = s ? visao(s) : null;
      out.push({ email: r.email, status: r.status, manual: !!r.manual, at: r.at || "",
        dia: v ? v.dia : null, feitos: v ? v.feitos : 0, sequencia: v ? v.sequencia : 0, lembrete: !!(s && s.push), visto: s && s.at ? s.at : 0 });
    }
    return json({ ok: true, alunos: out, last: await store.get("_last", { type: "json" }) });
  }
  if (body.action === "add_many") {
    const lista = [...new Set((Array.isArray(body.emails) ? body.emails : []).map(normEmail).filter(validEmail))].slice(0, 500);
    let novos = 0, ja = 0;
    for (const em of lista) {
      const k = keyOf(em), cur = (await store.get(k, { type: "json" })) || { email: em };
      if (cur.status === "active") { ja++; continue; }
      if (cur.status === "revoked" && !cur.manual) { continue; } // reembolso/chargeback não volta sozinho
      cur.status = "active"; cur.manual = true; cur.at = cur.at || new Date().toISOString();
      await store.setJSON(k, cur); novos++;
    }
    return json({ ok: true, total: lista.length, novos, ja });
  }
  const email = normEmail(body.email);
  if (!validEmail(email)) return json({ error: "bad_email" }, 400);
  const k = keyOf(email), cur = (await store.get(k, { type: "json" })) || { email };
  if (body.action === "add") { cur.status = "active"; cur.manual = true; cur.at = cur.at || new Date().toISOString(); }
  else if (body.action === "remove") { cur.status = "revoked"; cur.revokedAt = new Date().toISOString(); }
  else return json({ error: "bad_action" }, 400);
  await store.setJSON(k, cur);
  return json({ ok: true, email, status: cur.status });
}

export default async (req, context) => {
  const url = new URL(req.url);
  const rota = url.pathname.replace(/^.*\/api\//, "");
  try {
    if (req.method === "GET" && rota === "vapid") return json({ publicKey: (await vapid()).publicKey });
    if (req.method !== "POST") return json({ error: "method" }, 405);
    if (rota === "kiwify") return await kiwify(req, url);
    let body; try { body = await req.json(); } catch (e) { return json({ error: "bad_json" }, 400); }
    if (!body || typeof body !== "object") return json({ error: "bad_json" }, 400);
    const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "x";
    if (tooMany("p:" + ip, rota === "entrar" ? 30 : 120)) return json({ error: "rate_limited" }, 429);
    if (rota === "entrar") return await entrar(body);
    if (rota === "marcar") return await marcar(body);
    if (rota === "lembrete") return await lembrete(body);
    if (rota === "ajustar") return await ajustar(body);
    if (rota === "admin") return await admin(body);
    return json({ error: "not_found" }, 404);
  } catch (e) {
    return json({ error: "server", detail: String((e && e.message) || e).slice(0, 160) }, 500);
  }
};

export const config = { path: ["/app/api/vapid", "/app/api/entrar", "/app/api/marcar", "/app/api/lembrete", "/app/api/ajustar", "/app/api/kiwify", "/app/api/admin"] };
