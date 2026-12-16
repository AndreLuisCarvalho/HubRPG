import { db } from './db.js';

/*
 * O que o JOGADOR pode ver e mexer (o mestre pode tudo na campanha dele).
 * req.papel vem do exigirCampanha (auth.js).
 */

export const ehMestre = (req) => req.papel === 'mestre';

/** Para rotas que o jogador não usa de jeito nenhum */
export function soMestre(req, res, next) {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre pode fazer isso' });
  next();
}

/** Fichas que estão num combate em andamento (o jogador precisa delas para a luta; as ocultas, não) */
export async function fichasEmCombate(campanhaId) {
  const combates = await db.all('SELECT dados FROM combates WHERE campanha_id = ?', Number(campanhaId));
  const ids = new Set();
  for (const { dados } of combates) {
    try {
      const d = JSON.parse(dados || '{}');
      if (d.estado !== 'andamento') continue;
      for (const p of d.participantes ?? []) if (p.fichaId && !p.oculto) ids.add(Number(p.fichaId));
    } catch { /* combate com dados quebrados: ignora */ }
  }
  return ids;
}

// O "básico" de um agente de outro jogador: nome, foto e a linha de resumo (classe, NEX, origem)
const CAMPOS_BASICOS = ['classe', 'nex', 'origem', 'trilha', 'jogador'];
export function fichaBasica(ficha) {
  const dados = Object.fromEntries(CAMPOS_BASICOS.filter((c) => ficha.dados?.[c] != null).map((c) => [c, ficha.dados[c]]));
  return {
    id: ficha.id, campanha_id: ficha.campanha_id, tipo: ficha.tipo, nome: ficha.nome, imagem: ficha.imagem,
    dono_id: ficha.dono_id, basica: true, dados,
  };
}

// Na arena, a ficha de quem não é dele: só o que as regras da luta usam (recursos, defesa, atributos).
// Sai o resto: história, anotações, inventário, rituais, ataques, perícias, dados.
const FORA_DA_LUTA = [
  'descricao', 'notas', 'inventario', 'rituais', 'ataques', 'kits', 'dado',
  'pericias', 'periciasOutros', 'proficiencias', 'proficienciasExtras',
];
export function fichaDaLuta(ficha) {
  const dados = Object.fromEntries(Object.entries(ficha.dados ?? {}).filter(([c]) => !FORA_DA_LUTA.includes(c)));
  return { ...ficha, dados, daLuta: true };
}

const lerJson = (t) => {
  if (t && typeof t === 'object') return t;
  try { return JSON.parse(t || '{}'); } catch { return null; }
};

/*
 * O combate que o JOGADOR recebe (nem pelas ferramentas do navegador ele vê o que é do mestre):
 * - quem está oculto vira uma "sombra": só a posição no turno, o lado e se ainda está de pé
 *   (sem nome, ficha, PV ou ações). A tela já mostra "algo nas sombras" na vez dele;
 * - o registro vai só com as linhas dos jogadores (as do mestre somem; as outras com o texto deles);
 * - o relatório, sem os ocultos, sem os números das ameaças e sem o dano causado.
 * fichas: { id: dados } das fichas da campanha (para saber se o oculto ainda está de pé).
 */
function caidoOculto(p, fichas) {
  if (p.catalogo || p.copia) return Number(p.pv) <= 0;   // cópia (livro ou ficha): o PV mora nela
  const d = fichas[p.fichaId];
  if (!d) return false;
  if (d.modelo === 'monstro') return (d.pvMax ?? 0) > 0 && (d.pv ?? 0) === 0;
  if (d.modelo === 'simples') return (d.npc?.pvMax ?? 0) > 0 && (d.npc?.pv ?? 0) === 0;
  return d.atuais?.pv === 0;
}

const sombra = (p, fichas) => ({
  id: p.id,
  lado: p.lado,
  oculto: true,
  sombra: true,
  iniciativa: p.iniciativa ?? null,
  // Uma "cópia do livro" vazia: de pé = 1/1 PV, caído = 0/1 (a vez pula, e a vitória conta certo)
  catalogo: 'sombra',
  nome: '?',
  pv: caidoOculto(p, fichas) ? 0 : 1,
  pvMax: 1,
  defesa: '—',
  iniciativaFormula: '1d20',
});

function relatorioParaJogador(r) {
  return {
    ...r,
    participantes: (r.participantes ?? []).filter((p) => !p.oculto).map(({ danoCausado: _dc, ...p }) => (
      p.lado === 'ameacas' ? (({ pv: _pv, danoSofrido: _ds, ...resto }) => resto)(p) : p
    )),
    momentos: (r.momentos ?? []).filter((m) => m.textoJogadores).map((m) => ({ ...m, texto: m.textoJogadores })),
  };
}

export async function combatesParaJogador(combates, campanhaId) {
  const fichas = Object.fromEntries((await db.all('SELECT id, dados FROM fichas WHERE campanha_id = ?', Number(campanhaId)))
    .map((f) => [f.id, lerJson(f.dados) ?? {}]));
  return combates.map((c) => {
    const d = lerJson(c.dados) ?? {};
    const visto = {
      ...d,
      participantes: (d.participantes ?? []).map((p) => (p.oculto ? sombra(p, fichas) : p)),
      log: (d.log ?? []).filter((e) => e.textoJogadores).map((e) => ({ ...e, texto: e.textoJogadores })),
      ...(d.relatorio && { relatorio: relatorioParaJogador(d.relatorio) }),
    };
    return { ...c, dados: JSON.stringify(visto) };
  });
}

/*
 * O que vale quando o JOGADOR salva o combate (ele age na luta e grava o combate inteiro, mas só
 * recebeu a versão dele). O mestre continua podendo tudo; o jogador fica com o que a luta precisa:
 * - combate encerrado (ou de estado desconhecido): nada muda;
 * - preparando: só a iniciativa (a rolagem dele) e linhas novas no registro;
 * - em andamento: age (PV de quem não tem ficha, condições, ações, pedidos de reação/resistência,
 *   vez e rodada), mas não mexe no estado, no início, nos dados físicos nem no relatório;
 * - de cada participante fica como o mestre deixou o que é fixo (lado, ficha, nome, máximos,
 *   defesa…); o PV vai de 0 ao máximo. Participante novo vindo do jogador é ignorado; o que
 *   faltar volta para a mesma posição; os ocultos voltam inteiros (a "sombra" não substitui nada);
 * - a vez precisa ser de alguém da luta; a rodada fica igual ou avança uma;
 * - o registro: o que já estava (com as linhas do mestre), intocado, + até 10 linhas novas por vez,
 *   com texto limitado.
 */
const FIXOS_DO_PARTICIPANTE = [
  'oculto', 'lado', 'fichaId', 'copia', 'catalogo', 'grupo', 'numero', 'nome',
  'pvMax', 'peMax', 'sanMax', 'defesa', 'elemento', 'iniciativaFormula',
  'olhar',   // furtividade: para onde o guarda olha é do mestre
];
const NO_TOPO_SO_DO_MESTRE = ['estado', 'inicio', 'dadosFisicos', 'relatorio', 'furtivo'];
const LIMITE_LOG = 150;
const LINHAS_POR_VEZ = 10;
const TEXTO_DA_LINHA = 500;
const CARIMBOS = ['acerto', 'falha', 'critico', 'sucesso', 'fracasso'];

const numeroEntre = (v, min, max) => {
  const n = Number(v);
  return v !== null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : undefined;
};
const textoCurto = (t) => (t == null ? null : String(t).slice(0, TEXTO_DA_LINHA));

// Furtividade: o jogador anda só com o próprio agente, dentro da planta, fora de paredes e até 6 casas (um Movimento)
const ALCANCE_MAXIMO = 6;
function posDoJogador(p, original, antes, minhas) {
  const mapa = antes.furtivo?.mapa;
  const novo = p.pos;
  if (!mapa || !novo || !original.pos || original.lado !== 'agentes' || !minhas.has(original.fichaId)) return original.pos;
  const x = Number(novo.x);
  const y = Number(novo.y);
  const dentro = Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < mapa.l && y < mapa.a;
  const perto = dentro && Math.max(Math.abs(x - original.pos.x), Math.abs(y - original.pos.y)) <= ALCANCE_MAXIMO;
  return perto && !(mapa.paredes ?? []).includes(`${x},${y}`) ? { x, y } : original.pos;
}

function participanteDoJogador(p, original, preparando, antes = {}, minhas = new Set()) {
  if (original.oculto) return original;
  if (preparando) {
    // Antes da luta: só a iniciativa que ele rolou
    const iniciativa = numeroEntre(p.iniciativa, -50, 200);
    return {
      ...original,
      ...(p.iniciativa !== undefined && { iniciativa: p.iniciativa === null ? null : iniciativa ?? original.iniciativa }),
      ...(p.iniRolagem && typeof p.iniRolagem === 'object' && { iniRolagem: p.iniRolagem }),
    };
  }
  const mudado = { ...p };
  for (const c of FIXOS_DO_PARTICIPANTE) {
    if (c in original) mudado[c] = original[c];
    else delete mudado[c];
  }
  const pos = posDoJogador(p, original, antes, minhas);
  if (pos === undefined) delete mudado.pos; else mudado.pos = pos;
  if ('pv' in original || 'pv' in p) {
    const max = Number.isFinite(Number(original.pvMax)) ? Number(original.pvMax) : 9999;
    mudado.pv = numeroEntre(p.pv, 0, max) ?? original.pv;
  }
  if (p.iniciativa !== undefined) mudado.iniciativa = p.iniciativa === null ? null : numeroEntre(p.iniciativa, -50, 200) ?? original.iniciativa;
  return mudado;
}

function linhaDoJogador(e, rodada) {
  const extra = e.dados && typeof e.dados === 'object' && JSON.stringify(e.dados).length <= 2000 ? e.dados : undefined;
  return {
    id: String(e.id).slice(0, 40),
    rodada,
    tipo: String(e.tipo ?? 'acao').slice(0, 20),
    texto: textoCurto(e.texto) ?? '',
    textoJogadores: textoCurto(e.textoJogadores),
    carimbo: CARIMBOS.includes(e.carimbo) ? e.carimbo : null,
    ...(extra && { dados: extra }),
  };
}

export function combateDoJogador(corpo, atual, minhas = new Set()) {
  const antes = lerJson(atual.dados) ?? {};
  const pedido = corpo.dados === undefined ? null : lerJson(corpo.dados);
  if (!pedido) return {};
  const preparando = antes.estado === 'preparando';
  if (!preparando && antes.estado !== 'andamento') return {};   // encerrado: o jogador não mexe mais

  const deAntes = new Map((antes.participantes ?? []).map((p) => [p.id, p]));
  const participantes = (Array.isArray(pedido.participantes) ? pedido.participantes : [])
    .filter((p, i, lista) => p && deAntes.has(p.id) && lista.findIndex((x) => x?.id === p.id) === i)
    .map((p) => participanteDoJogador(p, deAntes.get(p.id), preparando, antes, minhas));
  const vieram = new Set(participantes.map((p) => p.id));
  (antes.participantes ?? []).forEach((p, i) => {
    if (!vieram.has(p.id)) participantes.splice(Math.min(i, participantes.length), 0, p);
  });

  const rodadaAntes = Number(antes.rodada) || 0;
  const rodada = preparando ? antes.rodada : (numeroEntre(pedido.rodada, rodadaAntes, rodadaAntes + 1) ?? antes.rodada);

  const jaTinha = new Set((antes.log ?? []).map((e) => e.id));
  const novas = (Array.isArray(pedido.log) ? pedido.log : [])
    .filter((e) => e?.id && !jaTinha.has(e.id))
    .slice(0, LINHAS_POR_VEZ)
    .map((e) => linhaDoJogador(e, rodada));
  const log = [...(antes.log ?? []), ...novas].slice(-LIMITE_LOG);

  // Preparando: o resto do combate fica como estava
  if (preparando) return { dados: JSON.stringify({ ...antes, participantes, log }) };

  const dados = { ...pedido, participantes, log, rodada };
  for (const c of NO_TOPO_SO_DO_MESTRE) {
    if (c in antes) dados[c] = antes[c];
    else delete dados[c];
  }
  // Furtividade: o medidor de ruído é do mestre, mas o barulho do grupo o faz subir. O jogador manda uma linha
  // do registro com dados.ruido (1 a 3) e é o servidor quem soma (o medidor vai no máximo a 3)
  if (antes.furtivo && typeof antes.furtivo === 'object') {
    const soma = novas.reduce((s, e) => s + ([1, 2, 3].includes(e.dados?.ruido) ? e.dados.ruido : 0), 0);
    const atual = numeroEntre(antes.furtivo.ruido, 0, 3) ?? 0;
    dados.furtivo = { ...antes.furtivo, ruido: Math.min(3, atual + soma) };
    // Isca sonora: o agente aponta uma casa livre da planta (a última linha válida vale)
    const mapa = antes.furtivo.mapa;
    const pontos = novas.map((e) => e.dados?.isca).filter((i) => i && mapa);
    // Esconder corpo: um agente do jogador, encostado no guarda caído, arrasta o corpo até um esconderijo perto dele
    const caidos = new Set(antes.furtivo.caidos ?? []);
    for (const c of novas.map((e) => e.dados?.corpo).filter((c) => c && mapa)) {
      const i = participantes.findIndex((p) => p.id === c.id);
      const corpo = participantes[i];
      const x = Number(c.x);
      const y = Number(c.y);
      if (i < 0 || !caidos.has(c.id) || corpo.lado !== 'ameacas' || !corpo.pos || !Number.isInteger(x) || !Number.isInteger(y)) continue;
      const perto = (a, b) => Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y));
      const encostado = participantes.some((a) => a.lado === 'agentes' && minhas.has(a.fichaId) && a.pos && perto(a.pos, corpo.pos) <= 1);
      if (encostado && perto(corpo.pos, { x, y }) <= 2 && (mapa.esconderijos ?? []).includes(`${x},${y}`)) {
        participantes[i] = { ...corpo, pos: { x, y } };
        dados.participantes = participantes;
      }
    }
    for (const i of pontos) {
      const x = Number(i.x);
      const y = Number(i.y);
      if (Number.isInteger(x) && Number.isInteger(y) && x >= 0 && y >= 0 && x < mapa.l && y < mapa.a && !(mapa.paredes ?? []).includes(`${x},${y}`)) {
        dados.furtivo.isca = { x, y };
      }
    }
  }
  if (!vieram.has(dados.vez) && !deAntes.has(dados.vez)) dados.vez = antes.vez ?? null;
  return { dados: JSON.stringify(dados) };
}

/*
 * Na luta o jogador mexe nos recursos de quem está no combate (dano nas ameaças, cura nos aliados),
 * mas só nos valores atuais: números de 0 ao máximo (quando o máximo está gravado na ficha), nunca
 * os máximos, atributos ou o resto. Devolve o pedaço de "dados" que vale, ou null se o pedido traz
 * outra coisa.
 */
const DADOS_DE_COMBATE = ['atuais', 'temporarios', 'contagens', 'pv', 'npc'];
const TETO = 999;
export function dadosDeCombateDoJogador(corpo, fichaAtual) {
  const chaves = Object.keys(corpo ?? {});
  const pedido = corpo?.dados;
  if (!pedido || typeof pedido !== 'object' || !chaves.every((c) => c === 'dados')) return null;
  if (!Object.keys(pedido).every((c) => DADOS_DE_COMBATE.includes(c))) return null;
  const d = fichaAtual?.dados ?? {};
  const maximoDe = (k, ...onde) => {
    const m = onde.map((o) => Number(o?.[`${k}Max`])).find((x) => Number.isFinite(x) && x >= 0);
    return m ?? TETO;
  };
  // Mescla só números (0 ao limite) no objeto que já existe; chaves de máximo não mudam
  const numeros = (vindo, original, limite) => {
    if (!vindo || typeof vindo !== 'object' || Array.isArray(vindo)) return undefined;
    const novo = { ...(original ?? {}) };
    for (const [k, v] of Object.entries(vindo)) {
      if (k.endsWith('Max') || k.length > 30) continue;
      const n = numeroEntre(v, 0, limite(k));
      if (n !== undefined) novo[k] = Math.round(n);
    }
    return novo;
  };

  const limpo = {};
  if (pedido.atuais !== undefined) limpo.atuais = numeros(pedido.atuais, d.atuais, (k) => maximoDe(k, d, d.atuais));
  if (pedido.temporarios !== undefined) limpo.temporarios = numeros(pedido.temporarios, d.temporarios, () => TETO);
  if (pedido.contagens !== undefined) limpo.contagens = numeros(pedido.contagens, d.contagens, () => 10);
  if (pedido.pv !== undefined) {
    const pv = numeroEntre(pedido.pv, 0, maximoDe('pv', d));
    if (pv !== undefined) limpo.pv = Math.round(pv);
  }
  if (pedido.npc !== undefined && d.npc && typeof d.npc === 'object') {
    // NPC simples: só o PV atual muda; o resto do bloco fica como o mestre deixou
    const pv = numeroEntre(pedido.npc?.pv, 0, maximoDe('pv', d.npc));
    if (pv !== undefined) limpo.npc = { ...d.npc, pv: Math.round(pv) };
  }
  for (const k of Object.keys(limpo)) if (limpo[k] === undefined) delete limpo[k];
  return limpo;
}
