// Lembrete diário do App do Protocolo. Roda de meia em meia hora e avisa quem marcou aquele horário
// e ainda não fez o treino do dia.
import { pstate, diaAtual, meiaHoraBRT, fmtHora, enviar } from "../lib/papp-core.mjs";
import { DIAS } from "../lib/papp-dias.mjs";

// linha de cima do lembrete: sequência de dias seguidos (até ontem) ou um convite
function chamada(s, n) {
  const f = s.feito || {};
  let seq = 0;
  for (let k = n - 1; k >= 1 && f[k]; k--) seq++;
  if (seq >= 2) return `🔥 ${seq} dias seguidos. Não quebra hoje.`;
  if (seq === 1) return "🔥 Ontem você treinou. Mantém o ritmo hoje.";
  if (n === 1) return "Seu primeiro treino está te esperando.";
  if (n === 21) return "Último dia. Fecha o Protocolo hoje.";
  return "Seu treino de hoje está te esperando.";
}

export default async () => {
  const st = pstate(), h = meiaHoraBRT();
  let enviados = 0, removidos = 0;
  const { blobs } = await st.list();
  {
    for (const b of blobs) {
      const s = await st.get(b.key, { type: "json" });
      if (!s || !s.push || s.push.hora !== h) continue;
      const n = diaAtual(s.inicio);
      if (n > 21 || (s.feito && s.feito[n])) continue;
      const d = DIAS[n];
      const r = await enviar(s.push.sub, {
        title: `Dia ${n} de 21 · ${d.t}`,
        body: chamada(s, n) + "\n" + d.m,
        url: "./",
        tag: "dia-" + n,
      });
      if (r === "ok") enviados++;
      else if (r === "gone") { s.push = null; await st.setJSON(b.key, s); removidos++; }
    }
  }
  console.log(`lembrete ${fmtHora(h)}: ${enviados} enviados, ${removidos} removidos`);
};

export const config = { schedule: "0,30 * * * *" };
