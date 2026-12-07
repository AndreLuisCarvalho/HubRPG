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
 * recebeu a versão dele):
 * - fica como o mestre deixou: o nome, a sessão, os dados físicos, quem está na luta e, de cada
 *   um, se está oculto, o lado e a ficha. Participante novo vindo do jogador é ignorado; o que
 *   faltar volta para a mesma posição;
 * - os ocultos voltam inteiros (a "sombra" que o jogador tinha não substitui nada);
 * - o registro: o que já estava (com as linhas do mestre) + as linhas novas do jogador;
 * - o relatório não muda pelo jogador.
 */
const DO_MESTRE = ['oculto', 'lado', 'fichaId'];
const LIMITE_LOG = 150;
export function combateDoJogador(corpo, atual) {
  const antes = lerJson(atual.dados) ?? {};
  const pedido = corpo.dados === undefined ? null : lerJson(corpo.dados);
  if (!pedido) return {};

  const deAntes = new Map((antes.participantes ?? []).map((p) => [p.id, p]));
  const participantes = (Array.isArray(pedido.participantes) ? pedido.participantes : [])
    .filter((p) => p && deAntes.has(p.id))
    .map((p) => {
      const original = deAntes.get(p.id);
      if (original.oculto) return original;
      const travado = Object.fromEntries(DO_MESTRE.map((c) => [c, original[c]]));
      return { ...p, ...travado };
    });
  const vieram = new Set(participantes.map((p) => p.id));
  (antes.participantes ?? []).forEach((p, i) => {
    if (!vieram.has(p.id)) participantes.splice(Math.min(i, participantes.length), 0, p);
  });

  const jaTinha = new Set((antes.log ?? []).map((e) => e.id));
  const novas = (Array.isArray(pedido.log) ? pedido.log : []).filter((e) => e?.id && !jaTinha.has(e.id));
  const log = [...(antes.log ?? []), ...novas].slice(-LIMITE_LOG);

  const dados = { ...pedido, participantes, log, dadosFisicos: antes.dadosFisicos, relatorio: antes.relatorio };
  if (antes.dadosFisicos === undefined) delete dados.dadosFisicos;
  if (antes.relatorio === undefined) delete dados.relatorio;
  return { dados: JSON.stringify(dados) };
}

// Na luta o jogador mexe nos recursos de quem está no combate (dano nas ameaças, cura nos aliados)
const DADOS_DE_COMBATE = ['atuais', 'temporarios', 'contagens', 'pv', 'npc'];
export const soDadosDeCombate = (corpo) => {
  const chaves = Object.keys(corpo ?? {});
  const dados = corpo?.dados ?? {};
  return chaves.every((c) => c === 'dados') && Object.keys(dados).every((c) => DADOS_DE_COMBATE.includes(c));
};
