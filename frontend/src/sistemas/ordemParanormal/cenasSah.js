/*
 * Sobrevivendo ao Horror (p. 81–118): tabelas de cena para o mestre rolar.
 * Resumos com palavras nossas (não é o texto do livro); a página fica em "pagina".
 */

export const dado = (lados) => 1 + Math.floor(Math.random() * lados);

/* ---------- Investigação (p. 82–85) ---------- */
// 2d6 no começo de cada rodada. Cada evento só uma vez por cena: repetido vira "sem evento".
// aplicar: o que o painel pode fazer sozinho ('urgencia' = −1 rodada; 'alvo' = sorteia um agente)
export const EVENTOS_INVESTIGACAO = {
  2: { nome: 'Indício traumático', texto: 'Algo horrível que não é pista, só lembra o perigo. Todos testam Presença (DT 15); quem falhar perde uma ação no próximo interlúdio.' },
  3: { nome: 'Atenção inesperada', texto: 'Um alarme, um vizinho, um cachorro latindo. Alguém gasta a ação desta rodada para resolver, ou a urgência perde 1 rodada.', aplicar: 'urgencia' },
  4: { nome: 'Lembrança opressiva', texto: 'Algo traz à tona as vítimas ou o caso. No fim da cena, cada um que falhou um teste de investigação perde 1 PE.' },
  5: { nome: 'Momento de tensão', texto: 'Um susto bobo (panela caindo, luz piscando). Todos sofrem 1d4 de dano mental; Vontade DT 15 evita.' },
  9: { nome: 'Distração', texto: 'Um indício falso puxa a atenção de um agente: −1d20 nos testes desta rodada.', aplicar: 'alvo' },
  10: { nome: 'Ferimento', texto: 'Um agente se machuca procurando pistas: −2 nos testes do atributo sorteado até curar (Medicina DT 20, gasta a ação de quem trata).', aplicar: 'alvo', atributo: true },
  11: { nome: 'Complicação', texto: 'Queda de luz, janela batendo, prateleira caindo. Todos −1d20 até alguém gastar a ação num teste apropriado (DT 20) para resolver.' },
  12: { nome: 'Auxílio inesperado', texto: 'Um cofre aberto, um diário na página certa. Todos +2 nos testes de investigação desta rodada.' },
};
export const SEM_EVENTO = { nome: 'Sem evento', texto: 'Nada acontece além das ações dos agentes.' };
// Ferimento: 1d10 decide o atributo
export const atributoDoFerimento = (d10) => ['Agilidade', 'Força', 'Intelecto', 'Presença', 'Vigor'][Math.ceil(d10 / 2) - 1];

export const ACOES_INVESTIGACAO = [
  { nome: 'Busca obstinada', texto: 'Como procurar pistas, com +1d20; perde 1d4 de SAN por vez que já fez nesta cena (1d4, 2d4…).' },
  { nome: 'Recapitular', texto: 'O jogador resume em voz alta o que o grupo sabe. Se fizer sentido, Intelecto DT 15 revela uma pista. Uma vez por cena.' },
  { nome: 'Compartilhar', texto: 'Explica uma pista a outro agente; ele faz Intelecto DT 15 (ação livre) e o mestre destaca o que importa. Uma vez por cena.' },
  { nome: 'Sucesso a qualquer custo', texto: 'Sem pista e sem tempo: um agente acha a pista, mas o PE dele cai pelo limite de PE até o fim da missão. Uma vez por missão.' },
];

/* ---------- Perseguição (p. 90–91) ---------- */
export const DT_PERSEGUICAO = [
  { dt: 15, rotulo: 'Pessoas comuns' },
  { dt: 20, rotulo: 'Velozes / animais' },
  { dt: 25, rotulo: 'Criaturas velozes' },
];

// d20: 1–8 nada; obstáculo = teste de todos (falhou: −1d20 no Atletismo); atalho = quem passar +1d20, quem tentar e falhar −1d20
const PERSEGUICAO = [
  [8, null],
  [10, { tipo: 'Obstáculo', nome: 'Entulho fecha o caminho', teste: 'Força DT 15' }],
  [12, { tipo: 'Obstáculo', nome: 'Chão escorregadio', teste: 'Acrobacia DT 20' }],
  [14, { tipo: 'Obstáculo', nome: 'Algo vem rolando na direção deles', teste: 'Reflexos DT 20' }],
  [15, { tipo: 'Obstáculo', nome: 'Multidão no caminho', teste: 'Intimidação DT 20' }],
  [17, { tipo: 'Atalho', nome: 'Caminho curto bloqueado por algo pesado', teste: 'Força DT 15' }],
  [18, { tipo: 'Atalho', nome: 'Vielas onde dá para cortar (ou se perder)', teste: 'Percepção DT 20' }],
  [19, { tipo: 'Atalho', nome: 'Uma porta que corta caminho… trancada', teste: 'Crime DT 25' }],
  [20, { tipo: 'Atalho', nome: 'Trilha escondida no mato', teste: 'Sobrevivência DT 20' }],
];
export const eventoDePerseguicao = (d20) => PERSEGUICAO.find(([ate]) => d20 <= ate)[1];
export const EFEITO_PERSEGUICAO = {
  Obstáculo: 'Todos testam no começo da rodada; quem falhar tem −1d20 no Atletismo dela.',
  Atalho: 'Quem quiser, testa: passou, +1d20 no Atletismo da rodada; falhou, −1d20.',
};

export const ACOES_PERSEGUICAO = [
  { nome: 'Cortar caminho', texto: 'Atletismo com −2d20; passando, conta 2 sucessos.' },
  { nome: 'Esforço extra', texto: '+1d20 no Atletismo, mas perde 1d4 PV por vez na cena (1d4, 2d4…).' },
  { nome: 'Criar obstáculo', texto: 'Presa: −1d20 no Atletismo e Força DT 15; passando, a DT dos caçadores cai 5 na rodada.' },
  { nome: 'Despistar', texto: 'Presa com 1+ sucesso: Furtividade no lugar do Atletismo; passou = 2 sucessos, falhou = 2 falhas.' },
  { nome: 'Sacrifício', texto: 'Para de correr para atrapalhar: falha automática, mas os outros ganham +1d20.' },
  { nome: 'Atrapalhar', texto: 'Presa com tantos sucessos quanto outra: −1d20 e Luta/Reflexos contra ela; vencendo, ela tem −2d20.' },
];

/* ---------- Furtividade (p. 92–93) ---------- */
// Visibilidade começa em 0; com 3 ou mais no fim da rodada, o algoz vê o personagem
export const VISTO = 3;
// d20 no começo de cada rodada. alvo: 'todos' | 'um' (sorteado) | null; mudanca: na visibilidade
const FURTIVIDADE = [
  [2, { nome: 'O algoz chega pertinho', texto: 'Só não é achado se ficar imóvel e quieto, e sofre 1d6 de dano mental (ou metade da Presença Perturbadora, o que for maior).', alvo: 'um', mudanca: 0 }],
  [5, { nome: 'Busca implacável', texto: 'O algoz caça todos com vontade.', alvo: 'todos', mudanca: 2 }],
  [8, { nome: 'O algoz salta na direção de alguém', texto: 'Viu, ouviu ou farejou? Talvez seja acaso.', alvo: 'um', mudanca: 2 }],
  [15, { nome: 'O algoz procura', texto: 'Ele vasculha o lugar.', alvo: 'todos', mudanca: 1 }],
  [17, { nome: 'O algoz avança na direção de alguém', texto: 'Um passo mais perto.', alvo: 'um', mudanca: 1 }],
  [19, { nome: 'O algoz para', texto: 'Recupera o fôlego, ou outro motivo qualquer. Nada muda.', alvo: null, mudanca: 0 }],
  [20, { nome: 'O algoz se distrai', texto: 'Ele olha para o outro lado por um instante.', alvo: 'um', mudanca: -1 }],
];
export const eventoDeFurtividade = (d20) => FURTIVIDADE.find(([ate]) => d20 <= ate)[1];

export const ACOES_FURTIVIDADE = [
  { nome: 'Ação comum', mudanca: 1, texto: 'Falar baixo, andar, investigar normalmente.' },
  { nome: 'Ação discreta', mudanca: 0, texto: 'Com cuidado: metade do deslocamento, sussurrando; testes com −1d20.' },
  { nome: 'Ação chamativa', mudanca: 2, texto: 'Correr, gritar, atacar, conjurar.' },
  { nome: 'Esconder-se', mudanca: -1, texto: 'Furtividade DT 15; passou, −1 (falhou, nada muda).' },
  { nome: 'Distrair', mudanca: -1, texto: 'Enganação DT 15 (+5 por vez na cena); passou, −1 em si ou num aliado perto; falhou, +1 em si.' },
  { nome: 'Chamar atenção', mudanca: 2, texto: 'De propósito: +2 em si e −1 num aliado perto.' },
];

/* ---------- Desastre paranormal (p. 117–118) ---------- */
// Falhar ao conjurar um ritual desconhecido: 1d8
export const DESASTRES = {
  1: { nome: 'Consumido pelo Outro Lado', texto: 'Vira uma criatura do elemento do ritual (VD = 4× o NEX, ou 80 no mínimo) e passa para o mestre na rodada seguinte.' },
  2: { nome: 'Surto elemental', texto: 'Explosão do elemento: o conjurador e todos a 9 m sofrem 3d12 por círculo do ritual; os outros fazem Reflexos (DT do ritual +5) para metade.' },
  3: { nome: 'Assalto psíquico', texto: 'Visões impossíveis: 2d10 de dano mental por círculo do ritual.' },
  4: { nome: 'Decrepitude motora', texto: 'Perde 1 de Agilidade para sempre e fica desprevenido até o fim da cena.' },
  5: { nome: 'Definhamento muscular', texto: 'Perde 1 de Força para sempre e fica debilitado até o fim da cena.' },
  6: { nome: 'Oblívio mental', texto: 'Perde 1 de Intelecto para sempre e fica esmorecido até o fim da cena.' },
  7: { nome: 'Eu perdido', texto: 'Perde 1 de Presença para sempre e fica alquebrado até o fim da cena.' },
  8: { nome: 'Dor profunda', texto: 'Perde 1 de Vigor para sempre e fica enjoado até o fim da cena.' },
};
