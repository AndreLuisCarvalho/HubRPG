import { Router } from 'express';
import { createHttpClient } from '@ably/pubsub-server';
import { db } from './db.js';
import { assinaturaDaFoto, assinaturaDoPino } from './auth.js';

/*
 * Tempo real com o Ably (ably.com).
 * - Cada campanha tem um canal ("campanha-12"). Depois de toda mudança que deu certo (POST, PUT, DELETE),
 *   o servidor publica nele só o AVISO do que mudou: { tabela, id, acao } — nunca o conteúdo.
 *   Cada tela que recebe o aviso busca de novo pela API, que já filtra o que aquela conta pode ver.
 * - O site entra no canal com um token curto (só "ouvir", só a campanha dele) pedido em
 *   GET /campanhas/:id/tempo-real. Sem ABLY_KEY, nada disso liga e o site funciona como antes.
 * - "origem" (cabeçalho X-Origem) identifica a aba que fez a mudança, para ela não reagir ao próprio aviso.
 * - "liberou": quando o mestre libera um arquivo/item ou revela um mapa, vai o nome junto (para o aviso
 *   na tela do jogador; é o que ele vai ver de qualquer jeito).
 */

const chave = () => process.env.ABLY_KEY?.trim() || null;
const nomeDoCanal = (campanhaId) => `campanha-${campanhaId}`;

// Cliente do Ably para servidor (sem conexão aberta: cada aviso é um pedido HTTP)
let cliente = null;
function ably() {
  if (!cliente) cliente = createHttpClient({ key: chave() });
  return cliente;
}

export async function publicar(campanhaId, evento) {
  if (!chave()) return;
  try {
    await Promise.race([
      ably().channels.get(nomeDoCanal(campanhaId)).publish('mudou', evento),
      new Promise((_, falhar) => setTimeout(() => falhar(new Error('demorou demais')), 2000)),
    ]);
  } catch (erro) {
    // O aviso é um extra: se o Ably falhar, a mudança já está salva
    console.warn('Ably: não foi possível avisar', erro.message);
  }
}

/* ---------- O que mudou ---------- */
// Tabelas cujas mudanças viram aviso, e a "chave de liberar" de cada uma
// missoes: só o aviso (sem conteúdo); o quadro de investigação dos jogadores recarrega com ele
const TABELAS = ['fichas', 'sessoes', 'itens', 'combates', 'arquivos', 'mapas', 'parentes', 'membros', 'campanhas', 'missoes', 'puzzles', 'leques', 'musica'];
const LIBERAVEIS = {
  puzzles: { tipo: 'puzzle', liberado: (d) => Boolean(d.liberado) },
  itens: { tipo: 'item', liberado: (d) => Boolean(d.liberado) },
  arquivos: { tipo: 'arquivo', liberado: (d) => Boolean(d.liberado) },
  mapas: { tipo: 'mapa', liberado: (d) => !d.oculto },
};

function lerDados(texto) {
  try { return JSON.parse(texto || '{}'); } catch { return {}; }
}

// "/campanhas/3/itens" → criar item; "/itens/9" → mudar/apagar; "/campanhas/3" → a campanha
function oQueMudou(req) {
  const [a, b, c, d] = req.path.toLowerCase().split('/').filter(Boolean);
  if (a === 'campanhas' && /^\d+$/.test(b ?? '')) {
    if (!c) return { tabela: 'campanhas', id: Number(b) };
    if (c === 'membros') return { tabela: 'membros', id: Number(d) || null };
    if (c === 'pistas-do-grupo') return { tabela: 'pistas-do-grupo', id: Number(d) || null };
    if (!d && TABELAS.includes(c)) return { tabela: c, id: null };
    return null;
  }
  if (TABELAS.includes(a) && /^\d+$/.test(b ?? '') && !c) return { tabela: a, id: Number(b) };
  return null;   // /arquivos/9/destrancar, /campanhas/entrar, /auth…
}

const ACOES = { POST: 'criou', PUT: 'mudou', DELETE: 'apagou' };

/** Middleware: depois de uma mudança que deu certo, avisa a campanha (antes de a resposta sair) */
export async function avisarMudancas(req, res, next) {
  const acao = ACOES[req.method];
  const alvo = acao && chave() && oQueMudou(req);
  if (!alvo || !req.campanhaId) return next();

  // Para saber se o mestre acabou de liberar: como estava antes
  const liberavel = LIBERAVEIS[alvo.tabela];
  let antes = null;
  if (liberavel && alvo.id) {
    const linha = await db.get(`SELECT dados FROM ${alvo.tabela} WHERE id = ?`, alvo.id);
    antes = linha ? liberavel.liberado(lerDados(linha.dados)) : null;
  }

  const json = res.json.bind(res);
  res.json = (corpo) => {
    res.locals.corpo = corpo;
    return json(corpo);
  };

  const terminar = res.end.bind(res);
  let avisado = false;
  res.end = (...args) => {
    if (avisado || res.statusCode >= 400) return terminar(...args);
    avisado = true;
    const corpo = res.locals.corpo;
    const evento = {
      tabela: alvo.tabela,
      id: alvo.id ?? corpo?.id ?? null,
      acao,
      origem: req.get('x-origem') ?? null,
    };
    // Mapa: mudou só o leve (pinos, tokens…), sem imagem nem névoa — a tela não precisa baixar tudo
    // (ligar/desligar a névoa também troca a imagem dos jogadores: a rota marca res.locals.mapaPesado)
    if (alvo.tabela === 'mapas' && acao === 'mudou' && !res.locals.mapaPesado && !('imagem' in (req.body ?? {})) && !('nevoa' in (req.body ?? {}))) {
      evento.leve = true;
    }
    if (liberavel && corpo?.dados !== undefined && acao !== 'apagou') {
      const agora = liberavel.liberado(typeof corpo.dados === 'string' ? lerDados(corpo.dados) : corpo.dados);
      if (agora && antes !== true) {
        evento.liberou = { tipo: liberavel.tipo, nome: corpo.titulo ?? corpo.nome ?? '' };
      }
    }
    publicar(req.campanhaId, evento).finally(() => terminar(...args));
    return res;
  };
  next();
}

/* ---------- Token para o site ouvir o canal ---------- */
export const rotasTempoReal = Router({ caseSensitive: true });

/*
 * Onde o mestre está no mapa: ao trocar de mapa ou entrar/sair de um cômodo, a tela dos jogadores
 * vai junto. Fica salvo na campanha, para quem abrir os Mapas depois cair no mesmo lugar.
 * "como" é a animação: { tipo: 'entrar' } ou { tipo: 'sair', foco: pontos do cômodo }.
 */
rotasTempoReal.get('/campanhas/:campanhaId/foco-mapa', async (req, res) => {
  const c = await db.get('SELECT foco_mapa FROM campanhas WHERE id = ?', req.campanhaId);
  res.json({ mapaId: c?.foco_mapa ?? null });
});

rotasTempoReal.put('/campanhas/:campanhaId/foco-mapa', async (req, res) => {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre conduz o mapa' });
  const mapaId = Number(req.body?.mapaId) || null;
  await db.run('UPDATE campanhas SET foco_mapa = ? WHERE id = ?', mapaId, req.campanhaId);
  const como = req.body?.como ?? null;
  await publicar(req.campanhaId, { tabela: 'foco-mapa', id: mapaId, acao: 'foco', como, origem: req.get('x-origem') ?? null });
  res.status(204).end();
});

/*
 * Som para todos: o mestre aperta "Tocar para todos" num arquivo de áudio e toca na tela de cada um
 * (mesmo um arquivo ainda não liberado: o jogador ouve, mas não recebe o título). O aviso vai sem
 * o som; cada tela busca em GET /som, que só entrega o que está tocando agora.
 */
rotasTempoReal.put('/campanhas/:campanhaId/som', async (req, res) => {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre toca para todos' });
  const arquivoId = Number(req.body?.arquivoId) || null;
  if (arquivoId) {
    const arquivo = await db.get('SELECT dados FROM arquivos WHERE id = ? AND campanha_id = ?', arquivoId, req.campanhaId);
    if (!arquivo || lerDados(arquivo.dados).tipo !== 'audio') return res.status(400).json({ erro: 'Escolha um arquivo de áudio' });
  }
  await db.run('UPDATE campanhas SET som_tocando = ?, som_loop = ? WHERE id = ?', arquivoId, arquivoId && req.body?.loop ? 1 : 0, req.campanhaId);
  await publicar(req.campanhaId, { tabela: 'som', id: arquivoId, acao: arquivoId ? 'tocar' : 'parar', origem: req.get('x-origem') ?? null });
  res.status(204).end();
});

rotasTempoReal.get('/campanhas/:campanhaId/som', async (req, res) => {
  const c = await db.get('SELECT som_tocando, som_loop FROM campanhas WHERE id = ?', req.campanhaId);
  const arquivo = c?.som_tocando && await db.get('SELECT id, titulo, dados, conteudo FROM arquivos WHERE id = ? AND campanha_id = ?', c.som_tocando, req.campanhaId);
  if (!arquivo) return res.json({ arquivoId: null });
  const d = lerDados(arquivo.dados);
  const vePeloNome = req.papel === 'mestre' || (d.liberado && !(d.senha && !d.destrancado));
  res.json({ arquivoId: arquivo.id, titulo: vePeloNome ? arquivo.titulo : '', conteudo: arquivo.conteudo, loop: Boolean(c.som_loop) });
});

/*
 * Imagem para todos: o mestre amplia a foto de uma ficha e aperta "Mostrar para todos"; ela abre em
 * tela cheia em cada tela da campanha até o mestre fechar. O aviso vai sem a imagem; cada tela busca
 * em GET /vitrine, que entrega só o nome e o link da foto (mesmo de uma ficha que o jogador não vê).
 */
rotasTempoReal.put('/campanhas/:campanhaId/vitrine', async (req, res) => {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre mostra para todos' });
  const fichaId = Number(req.body?.fichaId) || null;
  // ...ou a imagem de um pino do mapa: { mapaId, pinoId }
  const mapaId = Number(req.body?.mapaId) || null;
  const pinoId = typeof req.body?.pinoId === 'string' && /^\w{1,40}$/.test(req.body.pinoId) ? req.body.pinoId : null;
  if (fichaId) {
    const ficha = await db.get("SELECT id FROM fichas WHERE id = ? AND campanha_id = ? AND imagem <> ''", fichaId, req.campanhaId);
    if (!ficha) return res.status(400).json({ erro: 'Essa ficha não tem foto' });
  }
  if (!fichaId && mapaId && pinoId) {
    const pino = await db.get(
      "SELECT p.pino_id FROM pino_imagens p JOIN mapas m ON m.id = p.mapa_id WHERE p.mapa_id = ? AND p.pino_id = ? AND m.campanha_id = ? AND p.imagem <> ''",
      mapaId, pinoId, req.campanhaId,
    );
    if (!pino) return res.status(400).json({ erro: 'Esse pino não tem imagem' });
  }
  const vitrinePino = !fichaId && mapaId && pinoId ? `${mapaId}:${pinoId}` : null;
  await db.run('UPDATE campanhas SET vitrine_ficha = ?, vitrine_pino = ? WHERE id = ?', fichaId, vitrinePino, req.campanhaId);
  const abre = Boolean(fichaId || vitrinePino);
  await publicar(req.campanhaId, { tabela: 'vitrine', id: fichaId, acao: abre ? 'mostrar' : 'fechar', origem: req.get('x-origem') ?? null });
  res.status(204).end();
});

rotasTempoReal.get('/campanhas/:campanhaId/vitrine', async (req, res) => {
  const c = await db.get('SELECT vitrine_ficha, vitrine_pino FROM campanhas WHERE id = ?', req.campanhaId);
  if (!c?.vitrine_ficha && c?.vitrine_pino) {
    const [mapaId, pinoId] = c.vitrine_pino.split(':');
    const linha = await db.get(
      "SELECT p.versao, m.dados FROM pino_imagens p JOIN mapas m ON m.id = p.mapa_id WHERE p.mapa_id = ? AND p.pino_id = ? AND m.campanha_id = ? AND p.imagem <> ''",
      Number(mapaId), pinoId, req.campanhaId,
    );
    if (!linha) return res.json({ fichaId: null });
    const nome = (lerDados(linha.dados).pinos ?? []).find((p) => p.id === pinoId)?.nome ?? '';
    const imagem = `/api/pinos/${mapaId}/${pinoId}?v=${linha.versao}&a=${assinaturaDoPino(Number(mapaId), pinoId, linha.versao)}`;
    return res.json({ fichaId: null, pino: true, nome, imagem });
  }
  const ficha = c?.vitrine_ficha && await db.get(
    "SELECT id, nome, imagem_versao FROM fichas WHERE id = ? AND campanha_id = ? AND imagem <> ''",
    c.vitrine_ficha, req.campanhaId,
  );
  if (!ficha) return res.json({ fichaId: null });
  const imagem = `/api/fotos/${ficha.id}?v=${ficha.imagem_versao}&a=${assinaturaDaFoto(ficha.id, ficha.imagem_versao)}`;
  res.json({ fichaId: ficha.id, nome: ficha.nome, imagem });
});

/*
 * Caneta nos mapas: o mestre risca e o traço aparece na tela de todos que estão no mesmo mapa.
 * Não fica salvo (some sozinho depois de uns segundos): o servidor só repassa o traço pelo Ably.
 * acao: 'traco' (o traço inteiro até agora; "fim" quando a caneta sobe) | 'apagar' (alvo) | 'limpar'.
 */
const MAX_PONTOS = 1500;
const COR = /^#[0-9a-f]{6}$/i;
rotasTempoReal.put('/campanhas/:campanhaId/rabisco', async (req, res) => {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre desenha no mapa' });
  const { mapaId, acao, traco, alvo } = req.body ?? {};
  const evento = { tabela: 'rabisco', id: Number(mapaId) || null, acao, origem: req.get('x-origem') ?? null };
  if (!evento.id) return res.status(400).json({ erro: 'Qual mapa?' });

  if (acao === 'traco') {
    const pontos = Array.isArray(traco?.pontos) ? traco.pontos : [];
    const valido = typeof traco?.id === 'string' && traco.id.length <= 40 && COR.test(traco.cor ?? '')
      && Number.isFinite(traco.esp) && pontos.length > 0 && pontos.length <= MAX_PONTOS
      && pontos.every((p) => Array.isArray(p) && p.length === 3 && p.every(Number.isFinite));
    if (!valido) return res.status(400).json({ erro: 'Traço inválido' });
    evento.traco = { id: traco.id, cor: traco.cor, esp: traco.esp, pontos, fim: Boolean(traco.fim) };
  } else if (acao === 'apagar') {
    if (typeof alvo !== 'string' || alvo.length > 40) return res.status(400).json({ erro: 'Qual traço?' });
    evento.alvo = alvo;
  } else if (acao !== 'limpar') {
    return res.status(400).json({ erro: 'Ação desconhecida' });
  }
  await publicar(req.campanhaId, evento);
  res.status(204).end();
});

/*
 * Mapa ao vivo (nada fica salvo; só repassa pelo Ably para as outras telas):
 * - tipo 'arrasto': um token sendo arrastado (fichaId, x, y em frações). O mestre arrasta qualquer
 *   um; o jogador só o do próprio agente, se o mestre liberou o mapa (dados.jogadoresMovem).
 * - tipo 'camera': a vista do mestre (cx, cy = centro em frações; zoom = relativo ao mapa inteiro),
 *   para a tela dos jogadores acompanhar quando o mestre ligou isso no mapa.
 */
const fracao = (v) => Number.isFinite(Number(v)) ? Math.min(1, Math.max(0, Number(v))) : null;
rotasTempoReal.put('/campanhas/:campanhaId/mapa-ao-vivo', async (req, res) => {
  const { mapaId, tipo } = req.body ?? {};
  const mapa = await db.get('SELECT id, dados FROM mapas WHERE id = ? AND campanha_id = ?', Number(mapaId), req.campanhaId);
  if (!mapa) return res.status(404).json({ erro: 'Mapa não encontrado' });
  const evento = { tabela: 'mapa-ao-vivo', id: mapa.id, tipo, origem: req.get('x-origem') ?? null };

  if (tipo === 'camera') {
    if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre conduz a câmera' });
    const zoom = Number(req.body.zoom);
    evento.cx = fracao(req.body.cx);
    evento.cy = fracao(req.body.cy);
    evento.zoom = Number.isFinite(zoom) ? Math.min(20, Math.max(0.1, zoom)) : 1;
    if (evento.cx == null || evento.cy == null) return res.status(400).json({ erro: 'Posição inválida' });
  } else if (tipo === 'arrasto') {
    const fichaId = Number(req.body.fichaId);
    if (req.papel !== 'mestre') {
      const dados = lerDados(mapa.dados);
      if (dados.oculto || !dados.jogadoresMovem) return res.status(403).json({ erro: 'O mestre não liberou mover neste mapa' });
      const ficha = await db.get('SELECT dono_id FROM fichas WHERE id = ? AND campanha_id = ?', fichaId, req.campanhaId);
      if (!ficha || ficha.dono_id !== req.usuario.id) return res.status(403).json({ erro: 'Só dá para mover o seu agente' });
    }
    evento.fichaId = fichaId;
    evento.x = fracao(req.body.x);
    evento.y = fracao(req.body.y);
    if (evento.x == null || evento.y == null) return res.status(400).json({ erro: 'Posição inválida' });
  } else {
    return res.status(400).json({ erro: 'Tipo desconhecido' });
  }
  await publicar(req.campanhaId, evento);
  res.status(204).end();
});

rotasTempoReal.get('/campanhas/:campanhaId/tempo-real', async (req, res) => {
  if (!chave()) return res.json({ ligado: false });
  try {
    // Token de 1 hora, com o id da conta (o Ably exige), que só ouve o canal desta campanha
    const token = await ably().auth.requestToken({
      clientId: String(req.usuario.id),
      capability: { [nomeDoCanal(req.campanhaId)]: ['subscribe'] },
      ttl: 60 * 60 * 1000,
    });
    res.json({ ligado: true, canal: nomeDoCanal(req.campanhaId), token });
  } catch (erro) {
    console.warn('Ably: não foi possível criar o token', erro.message);
    res.status(502).json({ erro: 'Não foi possível ligar o tempo real' });
  }
});
