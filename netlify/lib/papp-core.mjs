// Núcleo do App do Protocolo: lojas, datas no horário de Brasília e envio de notificação.
import { getStore } from "@netlify/blobs";
import webpush from "web-push";

export const pbuyers = () => getStore({ name: "papp-buyers", consistency: "strong" });
export const pstate = () => getStore({ name: "papp", consistency: "strong" });
const pconfig = () => getStore({ name: "papp-config", consistency: "strong" });

export const normEmail = (e) => String(e || "").trim().toLowerCase().slice(0, 160);
export const validEmail = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e);
export const keyOf = (email) => encodeURIComponent(email);

// data de hoje (AAAA-MM-DD) e hora atual no horário de Brasília (UTC-3, sem horário de verão)
export const brt = (t = Date.now()) => new Date(t - 3 * 3600 * 1000);
export const hojeBRT = (t) => brt(t).toISOString().slice(0, 10);
export const horaBRT = (t) => brt(t).getUTCHours();
// faixa de meia hora no horário de Brasília: 7, 7.5, 8...
export const meiaHoraBRT = (t) => { const d = brt(t); return d.getUTCHours() + (d.getUTCMinutes() >= 30 ? 0.5 : 0); };
// 7 -> "7h", 7.5 -> "7h30"
export const fmtHora = (h) => Math.floor(h) + "h" + (h % 1 ? "30" : "");
const diaMs = 86400000;

// em que dia do protocolo a pessoa está: 1 no dia da compra (ou do primeiro acesso), até 21
export function diaAtual(inicio, t = Date.now()) {
  if (!inicio) return 1;
  const a = Date.parse(inicio + "T00:00:00Z"), b = Date.parse(hojeBRT(t) + "T00:00:00Z");
  return Math.max(1, Math.floor((b - a) / diaMs) + 1);
}

// chaves VAPID: criadas uma vez e guardadas só no servidor
export async function vapid() {
  const st = pconfig();
  let k = await st.get("vapid", { type: "json" });
  if (!k || !k.publicKey) { k = webpush.generateVAPIDKeys(); await st.setJSON("vapid", k); }
  webpush.setVapidDetails("mailto:contato@magnetismomasculino.com.br", k.publicKey, k.privateKey);
  return k;
}

export async function enviar(sub, payload) {
  await vapid();
  try {
    await webpush.sendNotification(sub, JSON.stringify(payload), { TTL: 6 * 3600, urgency: "normal" });
    return "ok";
  } catch (e) {
    const code = e && e.statusCode;
    return code === 404 || code === 410 ? "gone" : "error:" + (code || String(e && e.message).slice(0, 60));
  }
}
