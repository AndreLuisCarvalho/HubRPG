/*
 * Cifra: o mestre escreve a mensagem e o site cifra (César, Símbolos, Morse); no Livre ele digita os dois.
 * O texto cifrado vira uma lista de "pedaços" (tokens): cada unidade a traduzir (letra cifrada, símbolo
 * "s7", código morse ".-") e o que fica como está (espaço " ", pontuação, número).
 * O segredo (deslocamento, ou que símbolo é cada letra) fica em cifra.segredo: o servidor não manda
 * para o jogador. A resposta é a mensagem (o servidor compara só letras e números).
 */

export const METODOS = {
  cesar: { nome: 'César', descricao: 'Cada letra anda algumas casas no alfabeto (com 3, A vira D).' },
  simbolos: { nome: 'Símbolos', descricao: 'Cada letra vira um símbolo, sorteado para este puzzle.' },
  morse: { nome: 'Morse', descricao: 'Pontos e traços; cada letra é um código.' },
  livre: { nome: 'Livre', descricao: 'Você digita o texto cifrado como quiser; o grupo anota a tabela.' },
};

const ALFABETO = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

export const MORSE = {
  A: '.-', B: '-...', C: '-.-.', D: '-..', E: '.', F: '..-.', G: '--.', H: '....', I: '..', J: '.---',
  K: '-.-', L: '.-..', M: '--', N: '-.', O: '---', P: '.--.', Q: '--.-', R: '.-.', S: '...', T: '-',
  U: '..-', V: '...-', W: '.--', X: '-..-', Y: '-.--', Z: '--..',
};

// 26 sigilos de linha (viewBox 24×24), no traço dos outros ícones do site
export const SIGILOS = [
  'M5 19L12 5l7 14M8 13h8',
  'M6 5v14M6 12h12M18 5v14',
  'M12 4v16M6 8l12 8M18 8L6 16',
  'M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0M12 5v14',
  'M6 6h12v12H6zM6 6l12 12',
  'M12 4l8 8-8 8-8-8zM12 8v8',
  'M5 18h14M8 18V9l4-4 4 4v9',
  'M6 6l12 12M6 18l6-6M18 6l-3 3',
  'M12 4v16M8 8h8M6 14h12',
  'M6 5h12L6 19h12',
  'M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0M5 12h14',
  'M12 5v14M12 9L7 5M12 9l5-4M12 15l-5 4M12 15l5 4',
  'M6 19V5l12 14V5',
  'M5 12l7-7 7 7M5 18l7-7 7 7',
  'M8 5a4 4 0 0 0 8 0M12 9v10M8 15h8',
  'M6 6h12M6 12h12M6 18h12M12 6v12',
  'M18 6a8 8 0 1 0 0 12M12 12h7',
  'M6 5l6 7-6 7M12 5l6 7-6 7',
  'M5 5l14 14M19 5L5 19M5 12h14',
  'M12 4l7 15H5zM12 10v5',
  'M7 5v14h10M7 12h7',
  'M5 9h14M5 15h14M9 5v14M15 5v14',
  'M5 12a7 7 0 1 0 14 0a7 7 0 1 0-14 0M9 12h6M12 9v6',
  'M6 18L18 6M6 6h6v6M18 18h-6v-6',
  'M12 4v16M6 6c4 0 6 3 6 6s2 6 6 6',
  'M5 17l4-10 3 6 3-6 4 10',
];

/** "Ação, já!" → "ACAO, JA!" (sem acentos, maiúsculas) */
export const limpar = (texto) => String(texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase();

/** Sorteia que símbolo é cada letra: { A: 's7', B: 's19', … } */
export function sortearChave() {
  const ordem = SIGILOS.map((_, i) => i);
  for (let i = ordem.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [ordem[i], ordem[j]] = [ordem[j], ordem[i]];
  }
  return Object.fromEntries([...ALFABETO].map((l, i) => [l, `s${ordem[i]}`]));
}

const ehLetra = (c) => c >= 'A' && c <= 'Z';

/** Mensagem → pedaços cifrados (só César, Símbolos e Morse; o Livre é digitado) */
export function cifrar(metodo, mensagem, segredo = {}) {
  const texto = limpar(mensagem);
  if (metodo === 'cesar') {
    const d = ((Number(segredo.deslocamento) || 0) % 26 + 26) % 26;
    return [...texto].map((c) => (ehLetra(c) ? ALFABETO[(ALFABETO.indexOf(c) + d) % 26] : c));
  }
  if (metodo === 'simbolos') return [...texto].map((c) => (ehLetra(c) ? segredo.chave?.[c] ?? c : c));
  if (metodo === 'morse') return [...texto].map((c) => (ehLetra(c) ? MORSE[c] : c));
  return [...String(mensagem ?? '')];   // livre: o que o mestre digitou, caractere por caractere
}

/** O pedaço é algo a traduzir? (espaço, pontuação e números ficam como estão) */
export function ehUnidade(metodo, pedaco) {
  if (metodo === 'simbolos') return /^s\d+$/.test(pedaco);
  if (metodo === 'morse') return /^[.-]+$/.test(pedaco);
  if (metodo === 'cesar') return ehLetra(pedaco);
  return Boolean(pedaco?.trim()) && !/^[\s.,;:!?'"()\-–—]$/.test(pedaco);   // livre
}

/** As unidades diferentes, na ordem em que aparecem (as linhas da tabela) */
export const unidadesDe = (cifra) => [...new Set((cifra?.cifrado ?? []).filter((p) => ehUnidade(cifra.metodo, p)))];

/** A letra verdadeira de uma unidade (o mestre sabe; no Livre não dá para saber) */
export function decifrarUnidade(cifra, unidade) {
  const segredo = cifra?.segredo ?? {};
  if (cifra?.metodo === 'cesar') {
    const d = ((Number(segredo.deslocamento) || 0) % 26 + 26) % 26;
    return ALFABETO[(ALFABETO.indexOf(unidade) - d + 26) % 26];
  }
  if (cifra?.metodo === 'simbolos') return Object.entries(segredo.chave ?? {}).find(([, s]) => s === unidade)?.[0] ?? null;
  if (cifra?.metodo === 'morse') return Object.entries(MORSE).find(([, c]) => c === unidade)?.[0] ?? null;
  return null;
}

/** Monta a cifra para salvar a partir do formulário */
export function montarCifra({ metodo, mensagem, cifradoLivre, segredo, reveladas, imagens }) {
  const cifrado = metodo === 'livre' ? cifrar('livre', cifradoLivre) : cifrar(metodo, mensagem, segredo);
  const unidades = new Set(cifrado.filter((p) => ehUnidade(metodo, p)));
  // Só as reveladas e imagens de unidades que ainda existem no texto
  const filtrar = (obj) => Object.fromEntries(Object.entries(obj ?? {}).filter(([u, v]) => unidades.has(u) && v));
  return {
    metodo,
    cifrado,
    reveladas: filtrar(reveladas),
    ...(metodo === 'simbolos' && { imagens: filtrar(imagens) }),
    segredo: metodo === 'cesar' ? { deslocamento: segredo.deslocamento } : metodo === 'simbolos' ? { chave: segredo.chave } : {},
  };
}

export const CIFRA_NOVA = { metodo: 'cesar', cifrado: [], reveladas: {}, segredo: { deslocamento: 3 } };
