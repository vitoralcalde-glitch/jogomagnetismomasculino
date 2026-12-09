# Desafio 7 Dias de Magnetismo

Jogo no navegador (um arquivo só, `index.html`) com a IA rodando por uma função do Netlify.

## Como colocar no ar (Netlify)

1. No Netlify: **Add new site > Import an existing project > GitHub** e escolha este repositório. Não precisa de comando de build.
2. Em **Site configuration > Environment variables**, crie:
   - `ANTHROPIC_API_KEY`: a chave da IA. Fica só no servidor.
   - `WEBHOOK_SECRET`: uma senha inventada por você, usada no endereço que a Kiwify chama.
   - `ADMIN_SECRET`: outra senha inventada por você, para o painel em `/admin.html`.
   - `ACCESS_CODE` (opcional): código de teste que entra sem compra. Aceita vários separados por vírgula.
   - `KIWIFY_PRODUCT` (opcional): parte do nome ou o id do produto, para ignorar avisos de outros produtos.
   - `AI_MODEL` (opcional): modelo usado. Padrão `claude-haiku-5-5`.
3. Faça um novo deploy (**Deploys > Trigger deploy**) para as variáveis valerem.

## Acesso por e-mail da compra (Kiwify)

1. Na Kiwify: **Apps > Webhooks > Criar webhook**.
2. URL do webhook: `https://SEU-SITE.netlify.app/api/kiwify?k=SUA_WEBHOOK_SECRET`
3. Eventos: compra aprovada, reembolso e chargeback. Escolha só o produto do jogo.
4. Na entrega do produto, coloque o link do jogo. O comprador entra com o e-mail da compra.

Compra aprovada libera o e-mail. Reembolso ou chargeback bloqueia. Cada e-mail vale em até 3 aparelhos.
O painel `/admin.html` libera ou bloqueia e-mails na mão, zera aparelhos e mostra o último aviso recebido da Kiwify.

## Estrutura

- `index.html`: o jogo inteiro.
- `admin.html`: painel de acessos.
- `img/`: retratos dos arquétipos e das Sombras.
- `netlify/functions/api.mjs`: acesso, IA, progresso salvo, aviso da Kiwify e painel.
- `manifest.json`: permite instalar na tela inicial do celular.

O progresso fica salvo no aparelho e também no servidor, por e-mail, para continuar em outro aparelho.
