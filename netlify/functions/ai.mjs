// Ponte entre o jogo e a IA. A chave fica só aqui no servidor (variável de ambiente), nunca no site.
const hits = new Map();
const LIMIT = 40, WINDOW = 10 * 60 * 1000;

function limited(ip) {
  const now = Date.now();
  const h = (hits.get(ip) || []).filter((t) => now - t < WINDOW);
  h.push(now);
  hits.set(ip, h);
  if (hits.size > 5000) hits.clear();
  return h.length > LIMIT;
}

const json = (obj, status = 200) =>
  new Response(JSON.stringify(obj), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });

export default async (req, context) => {
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body;
  try { body = await req.json(); } catch (e) { return json({ error: "bad_json" }, 400); }

  const codes = String(process.env.ACCESS_CODE || "").split(",").map((s) => s.trim().toLowerCase()).filter(Boolean);
  const code = String(body.code || "").trim().toLowerCase();
  if (!codes.length || !code || !codes.includes(code)) return json({ error: "auth" }, 401);
  if (body.check) return json({ ok: true });

  const ip = (context && context.ip) || req.headers.get("x-nf-client-connection-ip") || "x";
  if (limited(ip)) return json({ error: "rate_limited" }, 429);

  const prompt = String(body.prompt || "").slice(0, 12000);
  if (!prompt) return json({ error: "empty" }, 400);
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return json({ error: "no_key" }, 500);

  const call = (version) =>
    fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": key, "anthropic-version": version },
      body: JSON.stringify({
        model: process.env.AI_MODEL || "claude-haiku-5-5",
        max_tokens: 1000,
        messages: [{ role: "user", content: prompt }],
      }),
    });
  let r;
  try {
    r = await call(process.env.ANTHROPIC_VERSION || "2026-10-21");
    if (r.status === 400 && !process.env.ANTHROPIC_VERSION) r = await call("2023-06-01");
  } catch (e) {
    return json({ error: "network", detail: String((e && e.message) || e).slice(0, 160) }, 502);
  }
  if (r.status === 429) return json({ error: "rate_limited" }, 429);
  if (!r.ok) {
    // Mensagem de erro da API (nunca contém a chave), para facilitar o diagnóstico.
    let detail = "";
    try { const e = await r.json(); detail = String((e.error && (e.error.type + ": " + e.error.message)) || "").slice(0, 200); } catch (e) {}
    return json({ error: "upstream", status: r.status, detail }, 502);
  }
  const data = await r.json();
  let text = "";
  if (Array.isArray(data.content)) text = data.content.filter((c) => c && c.type === "text").map((c) => c.text).join("");
  else if (typeof data.content === "string") text = data.content;
  if (!text) return json({ error: "empty_reply", detail: JSON.stringify(data).slice(0, 200) }, 502);
  return json({ text });
};

export const config = { path: "/api/ai" };
