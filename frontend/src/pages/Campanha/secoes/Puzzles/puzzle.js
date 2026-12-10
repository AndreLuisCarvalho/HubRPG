// Puzzle novo (etapa 1: só o tipo Senha; cadeado, relógio e cifra chegam depois)
export const PUZZLE_NOVO = {
  nome: '',
  dados: {
    tipo: 'senha',
    enunciado: '',
    imagem: '',
    resposta: '',
    variacoes: [],
    modo: 'compartilhado',
    limite: 3,
    negativo: { quando: 'nunca', efeito: 'nada', quantidade: 1, alvo: 'quem', texto: '' },
    textoFinal: '',
    notaMestre: '',
    liberado: false,
  },
};

export const TIPOS = [
  { id: 'senha', nome: 'Senha', pronto: true },
  { id: 'cadeado', nome: 'Cadeado' },
  { id: 'relogio', nome: 'Relógio' },
  { id: 'cifra', nome: 'Cifra' },
];

export const nomeDoTipo = (id) => TIPOS.find((t) => t.id === id)?.nome ?? 'Puzzle';

export const MODOS = {
  compartilhado: { nome: 'Do grupo', descricao: 'Todos tentam juntos e as tentativas contam para o grupo.' },
  individual: { nome: 'Cada um no seu', descricao: 'Cada jogador tem as próprias tentativas; quem acertar resolve para todos.' },
};

const RECURSOS = { san: 'SAN', pv: 'PV' };

/** "−3 SAN de quem errou, a cada erro" (para o mestre conferir o que montou) */
export function resumoNegativo(neg) {
  if (!neg || neg.quando === 'nunca' || !neg.quando) return 'Nenhum';
  const quando = neg.quando === 'erro' ? 'a cada erro' : 'ao acabarem as tentativas';
  const efeito = RECURSOS[neg.efeito] ? `−${neg.quantidade} ${RECURSOS[neg.efeito]} ${neg.alvo === 'grupo' ? 'do grupo todo' : 'de quem errou'}` : 'só narrativo';
  return `${efeito}, ${quando}`;
}

/** Situação do puzzle para a lista: resolvido > travado > liberado > rascunho */
export function situacao(puzzle, mestre) {
  const { dados, estado } = puzzle;
  if (estado?.resolvido) return { id: 'resolvido', nome: 'Resolvido' };
  const limite = Number(dados.limite) || 0;
  const travado = mestre
    ? (dados.modo !== 'individual' && limite > 0 && (estado?.erros ?? 0) >= limite)
    : estado?.travado;
  if (travado) return { id: 'travado', nome: 'Travado' };
  if (mestre && !dados.liberado) return { id: 'rascunho', nome: 'Rascunho' };
  return { id: 'aberto', nome: mestre ? 'Liberado' : 'Aberto' };
}
