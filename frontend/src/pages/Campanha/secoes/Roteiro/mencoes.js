/*
 * Menções do texto livre da missão. No texto guardado, uma menção é `[[tipo:id]]`
 * (ex.: "[[mapa:12]]"); o editor mostra uma etiqueta com o nome atual da coisa.
 */
export const TIPOS_DE_MENCAO = [
  { id: 'mapa', rotulo: 'Mapa' },
  { id: 'ficha', rotulo: 'Ficha' },
  { id: 'item', rotulo: 'Item' },
  { id: 'puzzle', rotulo: 'Puzzle' },
];

export const PADRAO_DE_MENCAO = /\[\[(mapa|ficha|item|puzzle):(\d+)\]\]/g;

const rotuloDoTipo = (tipo) => (tipo === 'ficha' ? 'Ficha' : TIPOS_DE_MENCAO.find((t) => t.id === tipo)?.rotulo ?? tipo);

/** Tudo o que pode ser mencionado: [{ tipo, id, nome, detalhe }] */
export function opcoesDeMencao({ fichas = [], mapas = [], itens = [], puzzles = [] }) {
  const lista = [
    ...fichas.map((f) => ({ tipo: 'ficha', id: f.id, nome: f.nome, detalhe: { npc: 'NPC', monstro: 'Monstro', jogador: 'Jogador' }[f.tipo] ?? 'Ficha' })),
    ...mapas.map((m) => ({ tipo: 'mapa', id: m.id, nome: m.nome, detalhe: 'Mapa' })),
    ...itens.map((i) => ({ tipo: 'item', id: i.id, nome: i.nome, detalhe: 'Item' })),
    ...puzzles.map((p) => ({ tipo: 'puzzle', id: p.id, nome: p.nome ?? p.titulo, detalhe: 'Puzzle' })),
  ];
  return lista.filter((o) => o.nome);
}

export const chaveDeMencao = (tipo, id) => `${tipo}:${id}`;

/** Quem foi mencionado no texto: [{ tipo, id }] sem repetir */
export function mencoesDoTexto(texto = '') {
  const vistos = new Set();
  const lista = [];
  for (const [, tipo, id] of texto.matchAll(PADRAO_DE_MENCAO)) {
    if (vistos.has(`${tipo}:${id}`)) continue;
    vistos.add(`${tipo}:${id}`);
    lista.push({ tipo, id: Number(id) });
  }
  return lista;
}

export { rotuloDoTipo };
