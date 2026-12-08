# Desafio 7 Dias de Magnetismo

Jogo no navegador (um arquivo só, `index.html`) com a IA rodando por uma função do Netlify.

## Como colocar no ar (Netlify)

1. No Netlify: **Add new site > Import an existing project > GitHub** e escolha este repositório. Não precisa de comando de build.
2. Em **Site configuration > Environment variables**, crie:
   - `ANTHROPIC_API_KEY`: a chave da IA (criada em console.anthropic.com). Fica só no servidor.
   - `ACCESS_CODE`: o código que o jogador digita para entrar. Aceita vários separados por vírgula (ex.: `vitor2026,fernanda2026`).
   - `AI_MODEL` (opcional): modelo usado. Padrão `claude-haiku-5-5`.
3. Faça um novo deploy (**Deploys > Trigger deploy**) para as variáveis valerem.

## Estrutura

- `index.html`: o jogo inteiro.
- `img/`: retratos dos arquétipos e das Sombras.
- `netlify/functions/ai.mjs`: recebe o relato, confere o código de acesso e chama a IA.
- `manifest.json`: permite instalar na tela inicial do celular, já deitado.

## Limites desta versão

- O progresso fica salvo no aparelho do jogador (se trocar de celular, começa de novo).
- O acesso é por código compartilhado. Liberação automática por compra (Kiwify) ainda não está ligada.
