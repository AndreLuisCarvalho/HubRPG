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
  { id: 'cadeado', nome: 'Cadeado', pronto: true },
  { id: 'relogio', nome: 'Relógio', pronto: true },
  { id: 'cifra', nome: 'Cifra', pronto: true },
];

/* ---------- Cadeado e relógio: a posição (rodinhas/ponteiros) vira o texto da resposta ---------- */
// A resposta fica guardada como texto (o servidor só compara textos):
// números "2355" · letras "NEIDE" · símbolos "0-3-1-2" (a posição de cada um) · relógio "11:55"
export const LETRAS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
export const CONJUNTOS = {
  numeros: { nome: 'Números' },
  letras: { nome: 'Letras' },
  simbolos: { nome: 'Símbolos' },
};

export const CADEADO_NOVO = { conjunto: 'numeros', rodas: 4, simbolos: [] };
export const RELOGIO_NOVO = { passo: 5 };

/** Quantas posições cada rodinha tem */
export function tamanhoDaRoda(cadeado) {
  if (cadeado?.conjunto === 'letras') return LETRAS.length;
  if (cadeado?.conjunto === 'simbolos') return Math.max(1, cadeado.simbolos?.length ?? 0);
  return 10;
}

export function rodasDe(cadeado) {
  return Math.min(6, Math.max(3, Number(cadeado?.rodas) || 4));
}

/** [2,3,5,5] → "2355" (ou "CDFF", ou "2-3-5-5" nos símbolos) */
export function cadeadoParaTexto(cadeado, posicoes) {
  if (cadeado?.conjunto === 'letras') return posicoes.map((i) => LETRAS[i] ?? '').join('');
  if (cadeado?.conjunto === 'simbolos') return posicoes.join('-');
  return posicoes.join('');
}

/** O caminho de volta (para editar e para mostrar uma tentativa); null se não couber */
export function textoParaCadeado(cadeado, texto) {
  const rodas = rodasDe(cadeado);
  const t = String(texto ?? '');
  let posicoes;
  if (cadeado?.conjunto === 'letras') posicoes = [...t.toUpperCase()].map((l) => LETRAS.indexOf(l));
  else if (cadeado?.conjunto === 'simbolos') posicoes = t.split('-').map(Number);
  else posicoes = [...t].map(Number);
  const tamanho = tamanhoDaRoda(cadeado);
  if (posicoes.length !== rodas || posicoes.some((p) => !Number.isInteger(p) || p < 0 || p >= tamanho)) return null;
  return posicoes;
}

export const cadeadoZerado = (cadeado) => Array(rodasDe(cadeado)).fill(0);

/** { h: 1..12, m: 0..59 } → "11:55" */
export const relogioParaTexto = ({ h, m }) => `${h}:${String(m).padStart(2, '0')}`;
export function textoParaRelogio(texto) {
  const r = /^(\d{1,2}):(\d{2})$/.exec(String(texto ?? '').trim());
  if (!r) return null;
  const h = Number(r[1]);
  const m = Number(r[2]);
  return h >= 1 && h <= 12 && m <= 59 ? { h, m } : null;
}
export const RELOGIO_ZERADO = { h: 12, m: 0 };

/** Posição inicial da mesa para o tipo (o que se gira antes de tentar) */
export function posicaoInicial(dados) {
  if (dados.tipo === 'cadeado') return cadeadoZerado(dados.cadeado);
  if (dados.tipo === 'relogio') return RELOGIO_ZERADO;
  return null;
}

export function posicaoParaTexto(dados, posicao) {
  if (dados.tipo === 'cadeado') return cadeadoParaTexto(dados.cadeado, posicao);
  if (dados.tipo === 'relogio') return relogioParaTexto(posicao);
  return String(posicao ?? '');
}

/** Como mostrar uma resposta na tela (tentativas e gabarito): símbolos viram os nomes deles */
export function respostaLegivel(dados, texto) {
  if (dados.tipo !== 'cadeado' || dados.cadeado?.conjunto !== 'simbolos') return texto;
  const posicoes = textoParaCadeado(dados.cadeado, texto);
  if (!posicoes) return texto;
  return posicoes.map((i) => dados.cadeado.simbolos[i]?.texto || `símbolo ${i + 1}`).join(' · ');
}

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
