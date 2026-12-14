/*
 * Restaurar uma campanha como nova muda os ids. Aqui se trocam os ids antigos pelos novos, nas
 * colunas e dentro dos JSON ("dados", "estado"). Quando um campo novo guardar o id de outra coisa,
 * ele precisa entrar aqui.
 * ids: { fichas: Map(antigo → novo), mapas, sessoes, arquivos, itens, leques, missoes, combates,
 *        puzzles, imagens_dado, campanhas, usuarios }
 */

// Chave do JSON → de que tabela é o id que ela guarda
const CHAVES = {
  fichaId: 'fichas', liderId: 'fichas', mapaId: 'mapas', paiId: 'mapas', sessaoId: 'sessoes',
  combateId: 'combates', missaoId: 'missoes', lequeId: 'leques', itemId: 'itens', catalogoId: 'itens',
  puzzleId: 'puzzles', arquivoId: 'arquivos', campanhaId: 'campanhas', usuarioId: 'usuarios',
};
// Listas só de ids
const LISTAS = { fichas: 'fichas', pendentes: 'fichas', membros: 'fichas', sessoes: 'sessoes' };
// Objetos { id: valor }
const CHAVEADOS = { quantos: 'fichas', dicasPor: 'usuarios', errosPor: 'usuarios' };
// { tipo, id } dos pinos (link) e das recompensas de puzzle
const POR_TIPO = { mapa: 'mapas', arquivo: 'arquivos', item: 'itens', ficha: 'fichas', sessao: 'sessoes', puzzle: 'puzzles' };

const NUMERO = /^\d+$/;
const ehId = (v) => (Number.isInteger(v) && v > 0) || (typeof v === 'string' && NUMERO.test(v));

/** O id novo, do mesmo jeito (número ou texto). O que já não existia vira -1, que não é de ninguém */
export function trocarId(ids, tabela, valor) {
  if (!ehId(valor)) return valor;
  const novo = ids[tabela]?.get(Number(valor)) ?? -1;
  return typeof valor === 'string' ? String(novo) : novo;
}

function trocarEm(ids, valor, chave) {
  if (Array.isArray(valor)) {
    if (LISTAS[chave]) return valor.map((v) => (ehId(v) ? trocarId(ids, LISTAS[chave], v) : trocarEm(ids, v)));
    return valor.map((v) => trocarEm(ids, v, chave));
  }
  if (!valor || typeof valor !== 'object') return CHAVES[chave] ? trocarId(ids, CHAVES[chave], valor) : valor;

  const novo = {};
  for (const [k, v] of Object.entries(valor)) {
    if (CHAVEADOS[chave]) novo[trocarId(ids, CHAVEADOS[chave], k)] = v;
    else novo[k] = trocarEm(ids, v, k);
  }
  if ((chave === 'link' || chave === 'recompensas') && POR_TIPO[valor.tipo]) novo.id = trocarId(ids, POR_TIPO[valor.tipo], valor.id);
  // Peça do kit de dados: { imagem: id, ficha: id | 'conta' }
  if (ehId(valor.imagem) && 'ficha' in valor) {
    if (valor.ficha !== 'conta') {
      novo.imagem = trocarId(ids, 'imagens_dado', valor.imagem);
      novo.ficha = trocarId(ids, 'fichas', valor.ficha);
    }
  }
  return novo;
}

/** O texto JSON com os ids trocados (texto que não é JSON volta como veio) */
export function trocarNoJson(ids, texto, chave) {
  let valor;
  try { valor = JSON.parse(texto); } catch { return texto; }
  if (!valor || typeof valor !== 'object') return texto;
  const novo = JSON.stringify(trocarEm(ids, valor, chave));
  return novo === JSON.stringify(valor) ? texto : novo;
}

// Colunas que guardam um id direto
const COLUNAS = {
  campanhas: { foco_mapa: 'mapas' },
  combates: { sessao_id: 'sessoes' },
  relatorios_mapa: { sessao_id: 'sessoes' },
  pistas_do_grupo: { missao_id: 'missoes', usuario_id: 'usuarios' },
  parentes: { ficha_id: 'fichas' },
  membros: { usuario_id: 'usuarios' },
  fichas: { dono_id: 'usuarios' },
  imagens_dado: { ficha_id: 'fichas', usuario_id: 'usuarios' },
  fundos_combate: { combate_id: 'combates' },
};
const JSONS = ['dados', 'estado'];

/** O valor final de uma coluna de uma linha da tabela */
export function valorNovo(ids, tabela, coluna, valor) {
  if (valor === null || valor === undefined) return valor;
  const alvo = COLUNAS[tabela]?.[coluna];
  if (alvo) {
    // Conta que não existe mais: o campo fica vazio
    if (alvo === 'usuarios') return ids.usuarios.get(Number(valor)) ?? null;
    return trocarId(ids, alvo, valor);
  }
  if (tabela === 'sessoes' && coluna === 'mapas') {
    try { return JSON.stringify(JSON.parse(valor).map((id) => trocarId(ids, 'mapas', id))); } catch { return valor; }
  }
  return JSONS.includes(coluna) ? trocarNoJson(ids, valor) : valor;
}
