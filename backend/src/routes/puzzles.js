import { Router } from 'express';
import { randomBytes } from 'node:crypto';
import { db } from '../db.js';
import { ehMestre, soMestre } from '../permissoes.js';
import { publicar } from '../tempoReal.js';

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
const router = Router();

const LIMITE_LOG = 80;
const lerJson = (t) => { try { return JSON.parse(t || '{}'); } catch { return {}; } };
const buscar = (id) => db.get('SELECT * FROM puzzles WHERE id = ?', Number(id));
const novoId = () => randomBytes(6).toString('hex');
const avisar = (req, id, acao = 'mudou') => publicar(req.campanhaId, { tabela: 'puzzles', id, acao, origem: req.get('x-origem') ?? null });

// "Hospital  São Lucas" = "hospital sao lucas"
const normalizar = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
// Cifra: só letras e números contam ("A chave, no porão!" = "a chave no porao")
const normalizarCifra = (t) => normalizar(t).replace(/[^a-z0-9]/g, '');

const estadoVazio = () => ({ resolvido: false, erros: 0, errosPor: {}, log: [], penalidades: [] });
const lerEstado = (p) => ({ ...estadoVazio(), ...lerJson(p.estado) });

// Quantos erros contam para esta conta (compartilhado: do grupo; individual: os dela)
const errosDe = (d, e, usuarioId) => (d.modo === 'individual' ? Number(e.errosPor?.[usuarioId] ?? 0) : Number(e.erros ?? 0));
const limiteDe = (d) => Math.max(0, Number(d.limite) || 0);
const travadoPara = (d, e, usuarioId) => !e.resolvido && limiteDe(d) > 0 && errosDe(d, e, usuarioId) >= limiteDe(d);

/* ---------- O que cada um vê ---------- */
function paraMestre(p) {
  return { ...p, dados: lerJson(p.dados), estado: lerEstado(p) };
}

function paraJogador(p, usuarioId) {
  const d = lerJson(p.dados);
  if (!d.liberado) return null;
  const e = lerEstado(p);
  const { resposta: _r, variacoes: _v, notaMestre: _n, textoFinal, ...visivel } = d;
  // Cifra: o segredo (deslocamento, que símbolo é cada letra) nunca vai para o jogador
  if (visivel.cifra) {
    const { segredo: _s, ...cifra } = visivel.cifra;
    visivel.cifra = cifra;
  }
  const individual = d.modo === 'individual';
  return {
    id: p.id,
    campanha_id: p.campanha_id,
    nome: p.nome,
    dados: { ...visivel, ...(e.resolvido && { textoFinal: textoFinal ?? '' }) },
    estado: {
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
  if (travadoPara(d, e, usuarioId)) return res.status(423).json({ erro: 'Travado: sem tentativas. Só o mestre destrava' });

  const nome = req.usuario.nome || 'Alguém';
  const entrada = { id: novoId(), usuarioId, nome, texto: resposta, certo, em: new Date().toISOString() };
  let penalidade = null;

  if (certo) {
    Object.assign(e, { resolvido: true, resolvidoPor: { usuarioId, nome }, resolvidoEm: entrada.em });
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
  else Object.assign(e, { erros: 0, errosPor: {} });
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(e), p.id);
  await avisar(req, p.id);
  res.json(paraMestre(await buscar(p.id)));
});

// Mestre recomeça o puzzle do zero (tentativas, travas, resolvido)
router.post('/puzzles/:id/reiniciar', soMestre, async (req, res) => {
  const p = await buscar(req.params.id);
  if (!p || p.campanha_id !== req.campanhaId) return res.status(404).json({ erro: 'Puzzle não encontrado' });
  await db.run('UPDATE puzzles SET estado = ? WHERE id = ?', JSON.stringify(estadoVazio()), p.id);
  await avisar(req, p.id);
  res.json(paraMestre(await buscar(p.id)));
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
