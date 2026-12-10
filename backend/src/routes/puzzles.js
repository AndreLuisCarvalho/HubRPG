import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db } from '../db.js';
import { ehMestre, soMestre } from '../permissoes.js';
import { publicar } from '../tempoReal.js';
import { darRecompensas, registrarNaSessao, textoDoRegistro } from '../puzzleRecompensas.js';

/*
 * Puzzles da campanha (aba Puzzles).
 * - "dados": o puzzle como o mestre montou (tipo, enunciado, resposta, variações, modo, limite de
 *   tentativas, lado negativo, texto final, liberado). Só o mestre muda (PUT).
 * - "estado": o que aconteceu na mesa (tentativas, travas, resolvido, penalidades). Só o servidor
 *   muda, em /tentar, /destravar e /reiniciar — assim o mestre editar o texto não apaga tentativas.
 * Jogador: só vê os liberados, NUNCA a resposta nem as variações (o acerto é conferido aqui);
 * o texto final só depois de resolvido. No modo individual ele vê só as tentativas dele.
 *
 * Lado negativo: o servidor só decide (quem sofre, quanto); quem aplica na ficha é a tela do dono
 * do agente (o máximo de PV/SAN é calculado pelas regras do sistema, no site). Cada penalidade
 * guarda as fichas "pendentes"; a tela pede /aplicar (vale uma vez só) e então desconta.
 */
const router = Router({ caseSensitive: true });

const LIMITE_LOG = 80;
const lerJson = (t) => { try { return JSON.parse(t || '{}'); } catch { return {}; } };
const buscar = (id) => db.get('SELECT * FROM puzzles WHERE id = ?', Number(id));
const novoId = () => randomBytes(6).toString('hex');
const avisar = (req, id, acao = 'mudou') => publicar(req.campanhaId, { tabela: 'puzzles', id, acao, origem: req.get('x-origem') ?? null });

// "Hospital  São Lucas" = "hospital sao lucas"
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// Cifra: só letras e números contam ("A chave, no porão!" = "a chave no porao")
const normalizarCifra = (t) => normalizar(t).replace(/[^a-z0-9]/g, '');

/*
 * estado (além das tentativas):
 *   dicas: [ids] liberadas para todos · dicasPor: { [usuarioId]: [ids] } (ganhas no teste, modo individual)
 *   teste: { aberto, feitos: [{ usuarioId, nome, agente, pericia, total, ganhou, manual, em }] } (o teste de dicas)
 *   cronometro: { rodando, ate (ms, rodando), restante (ms, parado), esgotado } · travadoPorTempo
 */
const estadoVazio = () => ({
  resolvido: false, erros: 0, errosPor: {}, log: [], penalidades: [],
  dicas: [], dicasPor: {}, teste: { aberto: false, feitos: [] }, cronometro: null, travadoPorTempo: false,
});
const lerEstado = (p) => ({ ...estadoVazio(), ...lerJson(p.estado) });

// Quantos erros contam para esta conta (compartilhado: do grupo; individual: os dela)
const errosDe = (d, e, usuarioId) => (d.modo === 'individual' ? Number(e.errosPor?.[usuarioId] ?? 0) : Number(e.erros ?? 0));
const limiteDe = (d) => Math.max(0, Number(d.limite) || 0);
const travadoPara = (d, e, usuarioId) => !e.resolvido
  && (Boolean(e.travadoPorTempo) || (limiteDe(d) > 0 && errosDe(d, e, usuarioId) >= limiteDe(d)));

/* ---------- Dicas e tempo ---------- */
const MAX_DICAS = 3;
const dicasDe = (d) => (Array.isArray(d.dicas) ? d.dicas : []).filter((x) => x?.id).slice(0, MAX_DICAS);
// As dicas que um teste com este total ganha: cada dica tem a sua DT (sem DT = só o mestre libera)
const dicasGanhas = (d, total) => dicasDe(d).filter((x) => Number(x.dt) > 0 && total >= Number(x.dt)).map((x) => x.id);
const minutosDe = (d) => Math.max(0, Math.min(600, Number(d.tempo?.minutos) || 0));

// Quanto falta (ms). null = sem relógio. Vai como "restante" para a tela contar a partir de quando recebeu
// (assim o relógio do celular de cada um não importa)
function restanteDe(d, e, agora = Date.now()) {
  const c = e.cronometro;
  if (!minutosDe(d)) return null;
  if (!c) return minutosDe(d) * 60000;
  if (c.esgotado) return 0;
  return c.rodando ? Math.max(0, c.ate - agora) : Math.max(0, c.restante);
}
const cronometroParaTela = (d, e) => (minutosDe(d)
  ? { rodando: Boolean(e.cronometro?.rodando && !e.cronometro?.esgotado), restante: restanteDe(d, e), esgotado: Boolean(e.cronometro?.esgotado) }
  : null);

/* ---------- O que cada um vê ---------- */
function paraMestre(p) {
  const d = lerJson(p.dados);
  const e = lerEstado(p);
  return { ...p, dados: d, estado: { ...e, cronometro: cronometroParaTela(d, e) } };
}

function paraJogador(p, usuarioId) {
  const d = lerJson(p.dados);
  if (!d.liberado) return null;
  const e = lerEstado(p);
  // A recompensa e a cena ligada são do mestre (o jogador só vê o que ganhou, depois de resolver)
  const { resposta: _r, variacoes: _v, notaMestre: _n, recompensas: _rc, ligacao: _l, textoFinal, ...visivel } = d;
  // Cifra: o segredo (deslocamento, que símbolo é cada letra) nunca vai para o jogador
  if (visivel.cifra) {
    const { segredo: _s, ...cifra } = visivel.cifra;
    visivel.cifra = cifra;
  }
  const individual = d.modo === 'individual';
  // Dicas: só as que esta conta já tem (liberadas pelo mestre ou ganhas no teste), sem a DT
  const minhas = new Set([...(e.dicas ?? []), ...(individual ? e.dicasPor?.[usuarioId] ?? [] : [])]);
  const todas = dicasDe(d);
  visivel.dicas = todas.filter((x) => minhas.has(x.id)).map(({ id, texto, imagem }) => ({ id, texto: texto ?? '', imagem: imagem ?? '' }));
  visivel.totalDicas = todas.length;
  const feitos = e.teste?.feitos ?? [];
  return {
    id: p.id,
    campanha_id: p.campanha_id,
    nome: p.nome,
    dados: { ...visivel, ...(e.resolvido && { textoFinal: textoFinal ?? '' }) },
    estado: {
      teste: {
        aberto: Boolean(e.teste?.aberto),
        feitos: individual ? feitos.filter((f) => f.usuarioId === usuarioId) : feitos,
        jaFiz: feitos.some((f) => f.usuarioId === usuarioId),
      },
      cronometro: cronometroParaTela(d, e),
      travadoPorTempo: Boolean(e.travadoPorTempo),
      recompensas: e.resolvido ? (e.recompensas ?? []).map(({ oculto: _o, ...r }) => r) : [],
      registro: e.registro ?? null,
      // Cifra: a tabela de anotação (do grupo, ou a minha no modo individual)
      ...(d.tipo === 'cifra' && { tabela: individual ? (e.tabelas?.[usuarioId] ?? {}) : (e.tabela ?? {}) }),
      resolvido: e.resolvido,
      resolvidoPor: e.resolvidoPor ?? null,
      resolvidoEm: e.resolvidoEm ?? null,
      erros: errosDe(d, e, usuarioId),
      travado: travadoPara(d, e, usuarioId),
      // Individual: só as minhas tentativas (o acerto de quem resolveu aparece para todos)
      log: individual ? e.log.filter((l) => l.usuarioId === usuarioId || l.certo) : e.log,
    },
  };
}

const ver = (req, p) => (ehMestre(req) ? paraMestre(p) : paraJogador(p, req.usuario.id));

/* ---------- Mestre: montar ---------- */
router.get('/campanhas/:campanhaId/puzzles', async (req, res) => {
  const linhas = await db.all('SELECT * FROM puzzles WHERE campanha_id = ? ORDER BY id DESC', req.campanhaId);
  res.json(linhas.map((p) => ver(req, p)).filter(Boolean));
});

router.get('/puzzles/:id', async (req, res, next) => {
  if (!/^\d+$/.test(req.params.id)) return next();
  const p = await buscar(req.params.id);
  const visto = p && p.campanha_id === req.campanhaId && ver(req, p);
  if (!visto) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  res.json(visto);
});

router.post('/campanhas/:campanhaId/puzzles', soMestre, async (req, res) => {
  const { nome = '', dados = {} } = req.body ?? {};
  if (!String(nome).trim()) return res.status(400).json({ erro: 'Dê um nome ao puzzle' });
  const { lastInsertRowid } = await db.run(
    'INSERT INTO puzzles (campanha_id, nome, dados, estado) VALUES (?, ?, ?, ?)',
    req.campanhaId, String(nome).slice(0, 120), JSON.stringify(dados ?? {}), JSON.stringify(estadoVazio()),
  );
  res.status(201).json(paraMestre(await buscar(lastInsertRowid)));
});

// Só nome e dados (o estado da mesa não muda por aqui)
router.put('/puzzles/:id', soMestre, async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const nome = req.body?.nome !== undefined ? String(req.body.nome).slice(0, 120) : p.nome;
  const dados = req.body?.dados !== undefined ? JSON.stringify(req.body.dados ?? {}) : p.dados;
  await db.run('UPDATE puzzles SET nome = ?, dados = ? WHERE id = ?', nome, dados, p.id);
  res.json(paraMestre(await buscar(p.id)));
});

router.delete('/puzzles/:id', soMestre, async (req, res) => {
  const { changes } = await db.run('DELETE FROM puzzles WHERE id = ? AND campanha_id = ?', Number(req.params.id), req.campanhaId);
  if (!changes) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  res.status(204).end();
});

/* ---------- Mesa ---------- */
// Os agentes de uma conta nesta campanha (quem errou sofre o lado negativo)
const agentesDe = async (campanhaId, usuarioId) => (await db.all(
  "SELECT id FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id = ?", campanhaId, usuarioId,
)).map((f) => f.id);
const agentesDoGrupo = async (campanhaId) => (await db.all(
  "SELECT id FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id IS NOT NULL", campanhaId,
)).map((f) => f.id);

/*
 * O tempo acabou? Marca esgotado e faz o que o mestre escolheu (dados.tempo.aoAcabar):
 *   'avisa' = só mostra "Tempo esgotado" · 'trava' = ninguém tenta mais · 'negativo' = trava e o grupo sofre
 * o lado negativo do puzzle. Muda "e" e devolve true só na vez em que acabou.
 */
async function esgotarSeAcabou(campanhaId, d, e, nomeDoPuzzle) {
  const c = e.cronometro;
  if (e.resolvido || !minutosDe(d) || !c?.rodando || c.esgotado || Date.now() < c.ate) return false;
  e.cronometro = { rodando: false, restante: 0, esgotado: true };
  const aoAcabar = d.tempo?.aoAcabar ?? 'avisa';
  const entrada = { id: novoId(), usuarioId: null, nome: 'Tempo', texto: '', certo: false, tempo: true, em: new Date().toISOString() };
  if (aoAcabar === 'trava' || aoAcabar === 'negativo') {
    e.travadoPorTempo = true;
    entrada.travou = true;
  }
  const neg = d.negativo ?? {};
  const recurso = ['san', 'pv'].includes(neg.efeito) ? neg.efeito : null;
  if (aoAcabar === 'negativo' && (recurso || neg.texto)) {
    const quantidade = recurso ? Math.max(0, Math.min(999, Number(neg.quantidade) || 0)) : 0;
    const fichas = recurso && quantidade ? await agentesDoGrupo(campanhaId) : [];
    const penalidade = {
      id: novoId(), texto: String(neg.texto ?? '').slice(0, 300), recurso, quantidade,
      alvo: 'grupo', quem: 'Tempo', fichas, pendentes: fichas, em: entrada.em,
    };
    e.penalidades = [...(e.penalidades ?? []), penalidade].slice(-30);
    entrada.penalidade = { texto: penalidade.texto, recurso, quantidade, alvo: 'grupo' };
  }
  e.log = [...e.log, entrada].slice(-LIMITE_LOG);
  const como = e.travadoPorTempo ? 'o tempo acabou e travou' : 'o tempo acabou';
  e.registro = await registrarNaSessao(campanhaId, `${nomeDoPuzzle}: ${textoDoRegistro(d, e, como)}`) ?? e.registro ?? null;
  return true;
}

/*
 * Tentar uma resposta: { resposta, teste? }.
 * teste = o mestre experimentando antes de liberar: confere, mas não conta nada.
 * Devolve { certo, puzzle, penalidade? } (penalidade = o texto e o efeito, para a tela mostrar).
 */
router.post('/puzzles/:id/tentar', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const d = lerJson(p.dados);
  const mestre = ehMestre(req);
  if (!mestre && !d.liberado) return res.status(404).json({ erro: 'Puzzle não encontrado' });

  const resposta = String(req.body?.resposta ?? '').slice(0, 200);
  if (!normalizar(resposta)) return res.status(400).json({ erro: 'Escreva uma resposta' });
  const comparar = d.tipo === 'cifra' ? normalizarCifra : normalizar;
  const aceitas = [d.resposta, ...(Array.isArray(d.variacoes) ? d.variacoes : [])].map(comparar).filter(Boolean);
  const certo = aceitas.includes(comparar(resposta));

  // Mestre testando: só confere
  if (mestre && req.body?.teste) return res.json({ certo, teste: true });

  const e = lerEstado(p);
  const usuarioId = req.usuario.id;
  if (e.resolvido) return res.status(409).json({ erro: 'Esse puzzle já foi resolvido' });
  // O tempo pode ter acabado sem nenhuma tela avisar (todo mundo com a aba fechada)
  if (await esgotarSeAcabou(req.campanhaId, d, e, p.nome)) {
    await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
    await avisar(req, p.id);
  }
  if (e.travadoPorTempo) return res.status(423).json({ erro: 'O tempo acabou. Só o mestre destrava' });
  if (travadoPara(d, e, usuarioId)) return res.status(423).json({ erro: 'Travado: sem tentativas. Só o mestre destrava' });

  const nome = req.usuario.nome || 'Alguém';
  const entrada = { id: novoId(), usuarioId, nome, texto: resposta, certo, em: new Date().toISOString() };
  let penalidade = null;

  if (certo) {
    Object.assign(e, { resolvido: true, resolvidoPor: { usuarioId, nome }, resolvidoEm: entrada.em });
    // Resolveu: o relógio para onde estava
    if (e.cronometro?.rodando) e.cronometro = { rodando: false, restante: Math.max(0, e.cronometro.ate - Date.now()), esgotado: false };
  } else {
    if (d.modo === 'individual') e.errosPor = { ...e.errosPor, [usuarioId]: errosDe(d, e, usuarioId) + 1 };
    else e.erros = Number(e.erros ?? 0) + 1;

    // Lado negativo: a cada erro, ou quando acabam as tentativas
    const neg = d.negativo ?? {};
    const travouAgora = travadoPara(d, e, usuarioId);
    const dispara = (neg.quando === 'erro') || (neg.quando === 'limite' && travouAgora);
    if (dispara && (neg.texto || neg.efeito === 'san' || neg.efeito === 'pv')) {
      const recurso = ['san', 'pv'].includes(neg.efeito) ? neg.efeito : null;
      const quantidade = recurso ? Math.max(0, Math.min(999, Number(neg.quantidade) || 0)) : 0;
      // Mestre errando (sem agente) não machuca ninguém se o alvo é "quem errou"
      const fichas = !recurso || !quantidade ? []
        : neg.alvo === 'grupo' ? await agentesDoGrupo(req.campanhaId)
          : mestre ? [] : await agentesDe(req.campanhaId, usuarioId);
      penalidade = {
        id: novoId(), texto: String(neg.texto ?? '').slice(0, 300), recurso, quantidade,
        alvo: neg.alvo === 'grupo' ? 'grupo' : 'quem', quem: nome, fichas, pendentes: fichas, em: entrada.em,
      };
      e.penalidades = [...(e.penalidades ?? []), penalidade].slice(-30);
      entrada.penalidade = { texto: penalidade.texto, recurso, quantidade, alvo: penalidade.alvo };
    }
    if (travouAgora) entrada.travou = true;
  }

  e.log = [...e.log, entrada].slice(-LIMITE_LOG);
  if (certo) {
    // Resolveu: libera as recompensas na hora e anota na sessão
    const { dadas, entregas } = await darRecompensas(req.campanhaId, d, usuarioId);
    e.recompensas = dadas;
    e.entregas = [...(e.entregas ?? []), ...entregas].slice(-30);
    e.registro = await registrarNaSessao(req.campanhaId, `${p.nome}: ${textoDoRegistro(d, e, `resolvido por ${nome}`)}`) ?? e.registro ?? null;
  }
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
  await avisar(req, p.id);
  res.json({ certo, puzzle: ver(req, await buscar(p.id)), penalidade: entrada.penalidade ?? null });
});

/*
 * Girar ao vivo (cadeado e relógio, no modo do grupo): o jogador gira e a tela dos outros gira junto.
 * Nada fica salvo nem conta como tentativa; o servidor só repassa a posição pelo Ably.
 * posicao: [2, 3, 5, 5] (rodinhas) ou { h, m } (ponteiros).
 */
function posicaoValida(p) {
  if (Array.isArray(p)) return p.length >= 1 && p.length <= 6 && p.every((n) => Number.isInteger(n) && n >= 0 && n < 60);
  return p && Number.isInteger(p.h) && p.h >= 1 && p.h <= 12 && Number.isInteger(p.m) && p.m >= 0 && p.m < 60;
}

router.put('/campanhas/:campanhaId/puzzles/:id/girar', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const d = lerJson(p.dados);
  if (!ehMestre(req) && !d.liberado) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const posicao = req.body?.posicao;
  if (!posicaoValida(posicao)) return res.status(400).json({ erro: 'Posição inválida' });
  if (d.modo === 'individual' || lerEstado(p).resolvido) return res.status(204).end();   // cada um gira o seu
  const { h, m } = posicao;
  await publicar(req.campanhaId, {
    tabela: 'puzzle-girando', id: p.id, origem: req.get('x-origem') ?? null,
    posicao: Array.isArray(posicao) ? posicao : { h, m },
    quem: { usuarioId: req.usuario.id, nome: req.usuario.nome || 'Alguém' },
  });
  res.status(204).end();
});

/*
 * Cifra: anotar na tabela { unidade, letra } (letra '' apaga). Fica salva: no modo do grupo, uma tabela
 * só para todos (ao vivo); no individual, uma por conta. As letras reveladas pelo mestre não mudam.
 */
router.put('/puzzles/:id/tabela', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const d = lerJson(p.dados);
  if ((!ehMestre(req) && !d.liberado) || d.tipo !== 'cifra') return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const e = lerEstado(p);
  if (e.resolvido) return res.status(409).json({ erro: 'Essa cifra já foi resolvida' });

  const unidade = String(req.body?.unidade ?? '');
  const letra = String(req.body?.letra ?? '').toUpperCase();
  if (!unidade.trim() || unidade.length > 12 || !(d.cifra?.cifrado ?? []).includes(unidade)) return res.status(400).json({ erro: 'Esse pedaço não está na cifra' });
  if (d.cifra?.reveladas?.[unidade]) return res.status(400).json({ erro: 'Essa letra o mestre já revelou' });
  if (letra && !/^[A-Z0-9]$/.test(letra)) return res.status(400).json({ erro: 'Use uma letra ou número' });

  const mexer = (tabela) => {
    const nova = { ...(tabela ?? {}) };
    if (letra) nova[unidade] = letra;
    else delete nova[unidade];
    return nova;
  };
  if (d.modo === 'individual') e.tabelas = { ...e.tabelas, [req.usuario.id]: mexer(e.tabelas?.[req.usuario.id]) };
  else e.tabela = mexer(e.tabela);

  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
  if (d.modo !== 'individual') await avisar(req, p.id);   // individual: só a minha tela muda
  res.json(ver(req, await buscar(p.id)));
});

// Mestre destrava: zera os erros (de uma conta, no individual; sem conta = de todos)
router.post('/puzzles/:id/destravar', soMestre, async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const e = lerEstado(p);
  const usuarioId = Number(req.body?.usuarioId) || null;
  if (usuarioId) e.errosPor = { ...e.errosPor, [usuarioId]: 0 };
  else Object.assign(e, { erros: 0, errosPor: {}, travadoPorTempo: false });
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
  await avisar(req, p.id);
  res.json(paraMestre(await buscar(p.id)));
});

// Mestre recomeça o puzzle do zero (tentativas, travas, resolvido)
router.post('/puzzles/:id/reiniciar', soMestre, async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  // O que ainda não chegou nas fichas (lado negativo, item ganho) e o registro da sessão continuam
  const e = lerEstado(p);
  const novo = {
    ...estadoVazio(),
    penalidades: (e.penalidades ?? []).filter((x) => x.pendentes?.length),
    entregas: (e.entregas ?? []).filter((x) => x.pendente),
    registro: e.registro ?? null,
  };
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(novo), p.id);
  await avisar(req, p.id);
  res.json(paraMestre(await buscar(p.id)));
});

/* ---------- Dicas ---------- */
const PUZZLE_SUMIU = { erro: 'Puzzle não encontrado' };
async function doMestre(req, res) {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) { res.status(404).json(PUZZLE_SUMIU); return null; }
  return { p, d: lerJson(p.dados), e: lerEstado(p) };
}
async function salvarEAvisar(req, res, p, e) {
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
  await avisar(req, p.id);
  res.json(ver(req, await buscar(p.id)));
}

// Mestre libera (ou esconde) uma dica para todos: { liberada }
router.post('/puzzles/:id/dicas/:dicaId', soMestre, async (req, res) => {
  const achado = await doMestre(req, res);
  if (!achado) return;
  const { p, d, e } = achado;
  const dicaId = req.params.dicaId;
  if (!dicasDe(d).some((x) => x.id === dicaId)) return res.status(404).json({ erro: 'Dica não encontrada' });
  const sem = (lista) => (lista ?? []).filter((x) => x !== dicaId);
  if (req.body?.liberada === false) {
    e.dicas = sem(e.dicas);
    e.dicasPor = Object.fromEntries(Object.entries(e.dicasPor ?? {}).map(([u, l]) => [u, sem(l)]));
  } else {
    e.dicas = [...sem(e.dicas), dicaId];
  }
  await salvarEAvisar(req, res, p, e);
});

// Mestre abre o teste de dicas (cada um pode testar de novo: começa outra rodada) ou fecha: { aberto }
router.post('/puzzles/:id/teste', soMestre, async (req, res) => {
  const achado = await doMestre(req, res);
  if (!achado) return;
  const { p, e } = achado;
  e.teste = req.body?.aberto ? { aberto: true, feitos: [] } : { ...e.teste, aberto: false };
  await salvarEAvisar(req, res, p, e);
});

/*
 * Resultado de um teste de dicas.
 *   Jogador (o site rolou com a ficha): { fichaId, pericia, total } — o teste precisa estar aberto, uma vez por rodada.
 *   Mestre (rolaram na mesa e ele digita): { total, pericia?, usuarioId? } — no individual diz de quem é.
 * Ganha as dicas cuja DT o total alcançou: no modo do grupo para todos, no individual só para quem testou.
 */
router.post('/puzzles/:id/testar', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json(PUZZLE_SUMIU);
  const d = lerJson(p.dados);
  const mestre = ehMestre(req);
  if (!mestre && !d.liberado) return res.status(404).json(PUZZLE_SUMIU);
  const e = lerEstado(p);
  if (e.resolvido) return res.status(409).json({ erro: 'Esse puzzle já foi resolvido' });

  const total = Number(req.body?.total);
  if (!Number.isInteger(total) || total < -20 || total > 200) return res.status(400).json({ erro: 'Resultado inválido' });
  const pericias = Array.isArray(d.testeDicas?.pericias) ? d.testeDicas.pericias : [];
  const pericia = String(req.body?.pericia ?? '').slice(0, 40);
  const individual = d.modo === 'individual';
  let usuarioId;
  let nome;
  let agente = '';

  if (mestre) {
    usuarioId = Number(req.body?.usuarioId) || null;
    if (individual && !usuarioId) return res.status(400).json({ erro: 'Diga de quem é o teste' });
    const ficha = usuarioId && await db.get(
      "SELECT f.nome AS agente, u.nome FROM fichas f JOIN usuarios u ON u.id = f.dono_id WHERE f.campanha_id = ? AND f.dono_id = ? AND f.tipo = 'jogador'",
      req.campanhaId, usuarioId,
    );
    if (usuarioId && !ficha) return res.status(400).json({ erro: 'Esse jogador não tem agente nesta campanha' });
    nome = ficha?.nome ?? 'Mesa';
    agente = ficha?.agente ?? '';
  } else {
    if (!e.teste?.aberto) return res.status(423).json({ erro: 'O mestre ainda não abriu o teste' });
    usuarioId = req.usuario.id;
    if ((e.teste.feitos ?? []).some((f) => f.usuarioId === usuarioId)) return res.status(409).json({ erro: 'Você já fez esse teste' });
    if (!pericias.includes(pericia)) return res.status(400).json({ erro: 'Essa perícia não vale para este teste' });
    const ficha = await db.get('SELECT nome, dono_id FROM fichas WHERE id = ? AND campanha_id = ?', Number(req.body?.fichaId), req.campanhaId);
    if (!ficha || ficha.dono_id !== usuarioId) return res.status(403).json({ erro: 'Esse agente não é seu' });
    nome = req.usuario.nome || 'Alguém';
    agente = ficha.nome ?? '';
  }

  const ganhas = dicasGanhas(d, total);
  if (individual) {
    const antes = e.dicasPor?.[usuarioId] ?? [];
    e.dicasPor = { ...e.dicasPor, [usuarioId]: [...new Set([...antes, ...ganhas])] };
  } else {
    e.dicas = [...new Set([...(e.dicas ?? []), ...ganhas])];
  }
  const feito = { usuarioId, nome, agente, pericia, total, ganhou: ganhas.length, manual: mestre, em: new Date().toISOString() };
  e.teste = { aberto: Boolean(e.teste?.aberto), feitos: [...(e.teste?.feitos ?? []), feito].slice(-30) };
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
  await avisar(req, p.id);
  res.json({ ganhou: ganhas.length, puzzle: ver(req, await buscar(p.id)) });
});

/* ---------- Tempo ---------- */
/*
 * Mestre controla o relógio: { acao: 'iniciar' | 'pausar' | 'zerar' | 'mais', minutos? }
 * iniciar = começa ou continua de onde parou · zerar = volta ao tempo cheio, parado (e tira a trava do tempo)
 * mais = soma minutos (padrão 1), mesmo depois de esgotado
 */
router.post('/puzzles/:id/tempo', soMestre, async (req, res) => {
  const achado = await doMestre(req, res);
  if (!achado) return;
  const { p, d, e } = achado;
  const cheio = minutosDe(d) * 60000;
  if (!cheio) return res.status(400).json({ erro: 'Esse puzzle não tem tempo' });
  const agora = Date.now();
  const restante = restanteDe(d, e, agora);
  const acao = req.body?.acao;

  if (acao === 'iniciar') {
    if (e.resolvido) return res.status(409).json({ erro: 'Esse puzzle já foi resolvido' });
    if (restante <= 0) return res.status(400).json({ erro: 'O tempo já acabou: zere ou dê mais tempo' });
    e.cronometro = { rodando: true, ate: agora + restante, esgotado: false };
  } else if (acao === 'pausar') {
    e.cronometro = { rodando: false, restante, esgotado: restante <= 0 && Boolean(e.cronometro?.esgotado) };
  } else if (acao === 'zerar') {
    e.cronometro = null;
    e.travadoPorTempo = false;
  } else if (acao === 'mais') {
    const mais = Math.max(1, Math.min(60, Number(req.body?.minutos) || 1)) * 60000;
    const rodando = Boolean(e.cronometro?.rodando);
    e.cronometro = rodando ? { ...e.cronometro, ate: e.cronometro.ate + mais } : { rodando: false, restante: restante + mais, esgotado: false };
    e.travadoPorTempo = false;
  } else {
    return res.status(400).json({ erro: 'Ação inválida' });
  }
  await salvarEAvisar(req, res, p, e);
});

// Uma tela viu o relógio chegar a zero: o servidor confere a hora e faz o "acabou" (uma vez só)
router.post('/puzzles/:id/tempo/acabou', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json(PUZZLE_SUMIU);
  const d = lerJson(p.dados);
  if (!ehMestre(req) && !d.liberado) return res.status(404).json(PUZZLE_SUMIU);
  const e = lerEstado(p);
  if (await esgotarSeAcabou(req.campanhaId, d, e, p.nome)) {
    // Só grava se ninguém fez antes (várias telas chegam a zero juntas)
    const { changes } = await db.run('UPDATE puzzles SET estado = ? WHERE id = ? AND estado = ?', JSON.stringify(e), p.id, p.estado);
    if (changes) await avisar(req, p.id);
  }
  res.json(ver(req, await buscar(p.id)));
});

/*
 * Penalidades que ESTA tela deve aplicar: as pendentes nos agentes da conta.
 * [{ puzzleId, puzzle, penalidadeId, fichaId, recurso, quantidade, texto }]
 */
router.get('/campanhas/:campanhaId/puzzles/penalidades', async (req, res) => {
  const minhas = new Set(await agentesDe(req.campanhaId, req.usuario.id));
  if (!minhas.size) return res.json([]);
  const lista = [];
  for (const p of await db.all('SELECT id, nome, estado FROM puzzles WHERE campanha_id = ?', req.campanhaId)) {
    for (const pen of lerEstado(p).penalidades ?? []) {
      for (const fichaId of pen.pendentes ?? []) {
        if (minhas.has(fichaId)) {
          lista.push({ puzzleId: p.id, puzzle: p.nome, penalidadeId: pen.id, fichaId, recurso: pen.recurso, quantidade: pen.quantidade, texto: pen.texto });
        }
      }
    }
  }
  res.json(lista);
});

/*
 * Itens ganhos em puzzle que ESTA tela deve pôr na ficha (agentes da conta):
 * [{ puzzleId, puzzle, entregaId, fichaId, item: { id, nome, dados } }]
 */
router.get('/campanhas/:campanhaId/puzzles/entregas', async (req, res) => {
  const minhas = new Set(await agentesDe(req.campanhaId, req.usuario.id));
  if (!minhas.size) return res.json([]);
  const lista = [];
  for (const p of await db.all('SELECT id, nome, estado FROM puzzles WHERE campanha_id = ?', req.campanhaId)) {
    for (const en of lerEstado(p).entregas ?? []) {
      if (!en.pendente || !minhas.has(en.fichaId)) continue;
      const item = await db.get('SELECT id, nome, dados FROM itens WHERE id = ? AND campanha_id = ?', en.itemId, req.campanhaId);
      if (!item) continue;
      // A nota do mestre sobre o item não vai para o jogador
      const { notaMestre: _nota, ...dadosDoItem } = lerJson(item.dados);
      lista.push({ puzzleId: p.id, puzzle: p.nome, entregaId: en.id, fichaId: en.fichaId, item: { ...item, dados: dadosDoItem } });
    }
  }
  res.json(lista);
});

/*
 * "Vou pôr na ficha": { fichaId, dono: { fichaId, nome, uid, ataqueId } } (o dono que a tela montou).
 * Marca a entrega como feita (uma vez só) e o item fica com o agente no catálogo.
 * { aplicar: false } = outra tela já fez, ou o item foi parar com outro agente.
 */
router.post('/puzzles/:id/entregas/:entregaId/aplicar', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json(PUZZLE_SUMIU);
  const fichaId = Number(req.body?.fichaId);
  const ficha = await db.get('SELECT nome, dono_id FROM fichas WHERE id = ? AND campanha_id = ?', fichaId, req.campanhaId);
  if (!ficha || ficha.dono_id !== req.usuario.id) return res.status(403).json({ erro: 'Esse agente não é seu' });
  const dono = req.body?.dono ?? {};
  if (Number(dono.fichaId) !== fichaId || !String(dono.uid ?? '').trim()) return res.status(400).json({ erro: 'Entrega inválida' });

  const e = lerEstado(p);
  const en = (e.entregas ?? []).find((x) => x.id === req.params.entregaId);
  if (!en || !en.pendente || en.fichaId !== fichaId) return res.json({ aplicar: false });
  en.pendente = false;
  const { changes } = await db.run('UPDATE puzzles SET estado = ? WHERE id = ? AND estado = ?', JSON.stringify(e), p.id, p.estado);
  if (!changes) return res.json({ aplicar: false });

  const item = await db.get('SELECT dados FROM itens WHERE id = ? AND campanha_id = ?', en.itemId, req.campanhaId);
  const idd = item && lerJson(item.dados);
  if (!item || idd.dono) return res.json({ aplicar: false });
  const novoDono = { fichaId, nome: ficha.nome, uid: String(dono.uid).slice(0, 40), ataqueId: dono.ataqueId ? String(dono.ataqueId).slice(0, 60) : null };
  await db.run('UPDATE itens SET dados = ? WHERE id = ?', JSON.stringify({ ...idd, dono: novoDono }), en.itemId);
  await publicar(req.campanhaId, { tabela: 'itens', id: en.itemId, acao: 'mudou', origem: null });
  res.json({ aplicar: true });
});

// "Vou aplicar": tira a ficha das pendentes. Só vale uma vez ({ aplicar: false } = outra tela já aplicou)
router.post('/puzzles/:id/penalidades/:penalidadeId/aplicar', async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  const fichaId = Number(req.body?.fichaId);
  const ficha = await db.get('SELECT dono_id FROM fichas WHERE id = ? AND campanha_id = ?', fichaId, req.campanhaId);
  if (!ficha || ficha.dono_id !== req.usuario.id) return res.status(403).json({ erro: 'Esse agente não é seu' });

  const e = lerEstado(p);
  const pen = (e.penalidades ?? []).find((x) => x.id === req.params.penalidadeId);
  if (!pen || !(pen.pendentes ?? []).includes(fichaId)) return res.json({ aplicar: false });
  pen.pendentes = pen.pendentes.filter((f) => f !== fichaId);
  // Só grava se ninguém tirou antes (duas telas da mesma conta ao mesmo tempo)
  const { changes } = await db.run('UPDATE puzzles SET estado = ? WHERE id = ? AND estado = ?', JSON.stringify(e), p.id, p.estado);
  res.json({ aplicar: changes > 0 });
});

export default router;
