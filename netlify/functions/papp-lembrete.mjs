// Lembrete diário do App do Protocolo. Roda de hora em hora e avisa quem marcou aquele horário
// e ainda não fez o treino do dia.
import { pstate, diaAtual, horaBRT, enviar } from "../lib/papp-core.mjs";
import { DIAS } from "../lib/papp-dias.mjs";

export default async () => {
  const st = pstate(), h = horaBRT();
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
        body: d.m,
        url: "./",
        tag: "dia-" + n,
      });
      if (r === "ok") enviados++;
      else if (r === "gone") { s.push = null; await st.setJSON(b.key, s); removidos++; }
    }
  }
  console.log(`lembrete ${h}h: ${enviados} enviados, ${removidos} removidos`);
};

export const config = { schedule: "0 * * * *" };
