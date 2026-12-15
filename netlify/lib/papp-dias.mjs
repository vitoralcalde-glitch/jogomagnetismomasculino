// Roteiro do App do Protocolo. Os títulos são os mesmos das aulas na área de membros da Kiwify.
// As missões são um resumo curto do exercício de cada dia; o Vitor revisa antes de lançar.
export const PILARES = { 1: "Presença", 2: "Postura", 3: "Posicionamento" };

export const COMECE = [
  { t: "Antes de começar", m: "Leia como funcionam os 21 dias e escolha um horário fixo para o seu treino." },
  { t: "Raio-X: você está sendo visto?", m: "Observe com honestidade como você entra nos lugares, como conversa e se deixa marca." },
  { t: "O ajuste de 2 minutos", m: "Faça o ajuste de 2 minutos antes de sair de casa." },
  { t: "O Método 3P", m: "Entenda os 3 pilares e faça o Teste 3P para marcar o seu ponto de partida." },
];

export const DIAS = [
  null,
  { t: "O que você comunica antes de falar", m: "Em cada lugar que entrar hoje, repare no que o seu corpo diz nos primeiros 3 segundos: cabeça, ombros e olhar." },
  { t: "Como corrigir a postura", m: "Ajuste a postura em cada ambiente: coluna alinhada, ombros para trás e para baixo, cabeça neutra." },
  { t: "O olhar", m: "Sustente o olhar até o fim da frase em todas as conversas de hoje, sem encarar." },
  { t: "A progressão do olhar e a respiração", m: "Antes de cada conversa, uma respiração lenta pelo nariz. Depois, olhar presente do começo ao fim." },
  { t: "A voz", m: "Fale um pouco mais devagar do que o normal em todas as conversas de hoje." },
  { t: "O final da frase e os erros invisíveis", m: "Termine cada frase com firmeza, sem encolher no final. Troque o \"né?\" por uma pausa." },
  { t: "Revisão da semana 1", m: "Junte postura, olhar, respiração e voz numa conversa de hoje e anote o que mudou." },
  { t: "Reação ou resposta", m: "Diante de qualquer provocação hoje: não reaja na hora, respire e decida a resposta." },
  { t: "As frases-ponte", m: "Quando for pego de surpresa, use uma frase-ponte da aula em vez de responder no impulso." },
  { t: "Pare de pedir aprovação", m: "Dê uma opinião hoje sem perguntar \"faz sentido?\" e sem se justificar depois." },
  { t: "Discordar com respeito", m: "Discorde de alguém hoje, com calma e sem pedir desculpa por pensar diferente." },
  { t: "Limites", m: "Identifique uma situação em que você aceita o que te incomoda. Hoje é só observar." },
  { t: "Como colocar um limite", m: "Coloque um limite pequeno hoje, com frase curta e voz firme." },
  { t: "Pessoas difíceis e revisão da semana 2", m: "Numa conversa difícil, mantenha o controle: pausa, voz baixa e nada de se justificar." },
  { t: "O lugar que você ocupa", m: "Ocupe o seu espaço hoje: sente sem se encolher, mãos à vista, movimentos sem pressa." },
  { t: "Sem pedir desculpa para falar", m: "Fale hoje sem começar com \"desculpa\", \"só uma coisinha\" ou \"posso falar?\"." },
  { t: "A conversa", m: "Em toda conversa de hoje, não faça duas perguntas seguidas sem reagir ao que a pessoa disse." },
  { t: "Quando a conversa trava (e com mulheres)", m: "Quando a conversa travar, comente algo do ambiente ou da última fala, sem pressa de preencher o silêncio." },
  { t: "As suas histórias", m: "Conte uma história curta sua hoje: a situação, o que aconteceu e como terminou." },
  { t: "Em grupo", m: "Num grupo, fale uma vez com calma e sustente a atenção até o fim da frase." },
  { t: "Prova final", m: "Faça a prova final da aula e refaça o Teste 3P para ver o seu antes e depois." },
];

export const pilarDoDia = (n) => (n <= 7 ? 1 : n <= 14 ? 2 : 3);
