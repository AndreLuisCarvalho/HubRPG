import { Router } from 'express';
import { db } from '../db.js';
import { ehMestre } from '../permissoes.js';
import { publicar } from '../tempoReal.js';

/*
 * Música ambiente (YouTube). O app não toca música por conta própria: guarda o que o mestre quer ouvir
 * e cada aparelho toca no seu próprio player do YouTube (sem conta, sem cadastro).
 *  - lista: as playlists/vídeos que o mestre guardou para a campanha (só ele vê)
 *  - atual: o que toca agora para todos { uri, estado: 'tocando' | 'pausado' | 'parado', versao, pulo }
 *    "uri" é "youtube:playlist:ID" ou "youtube:video:ID"; "versao" muda a cada nova música/estado;
 *    "pulo" é um contador de próxima/anterior ({ n, dir }).
 *    Para todos ouvirem no mesmo minuto: "posicao" (segundos) e "indice" (faixa da playlist) valem no instante
 *    "desde" (ms do servidor). Tocando, a posição de agora é posicao + (agora - desde). O aparelho do mestre
 *    informa posicao/indice ao pausar e de tempos em tempos ("marco", sem acordar ninguém).
 *    Presença: "visto" (ms) é a última vez que um aparelho com a aba na tela avisou que está aqui. Tocando sem
 *    ninguém na tela há AUSENCIA_MS, a música pausa para todos (no ponto em que estava quando o último saiu).
 *    Não há relógio no servidor: quem confere é o primeiro que perguntar (GET) ou o aparelho que ficou em segundo
 *    plano e avisa que passou o tempo (POST .../ausencia). Assim não custa nada enquanto ninguém usa.
 * Um por campanha, em "dados" (JSON). O aviso em tempo real é automático (tabela "musica").
 */
const router = Router({ caseSensitive: true });

const URI = /^youtube:(playlist|video):[A-Za-z0-9_-]{11,64}$/;
const ESTADOS = ['tocando', 'pausado', 'parado'];
const AUSENCIA_MS = 15 * 60 * 1000;   // sem ninguém na tela por tanto tempo, a música pausa
const PRESENCA_MIN_MS = 2 * 60 * 1000;   // aviso de presença mais novo que isso nem grava (poupa o banco)
const LIMITE_FITAS = 5;   // quem já tinha mais guardadas mantém, mas não cresce
const SERVIDORES = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com', 'music.youtube.com', 'youtu.be', 'www.youtube-nocookie.com']);

/** Aceita um link do YouTube (vídeo ou playlist) ou "youtube:playlist:ID" e devolve o "youtube:…" (ou null) */
export function uriDoYoutube(entrada) {
  const texto = String(entrada ?? '').trim();
  if (URI.test(texto)) return texto;
  let url;
  try { url = new URL(texto); } catch { return null; }
  if (url.protocol !== 'https:' || !SERVIDORES.has(url.hostname)) return null;
  const lista = url.searchParams.get('list');
  const video = url.hostname === 'youtu.be'
    ? url.pathname.slice(1).split('/')[0]
    : url.searchParams.get('v') ?? url.pathname.match(/^\/(?:embed|shorts|live)\/([^/]+)/)?.[1];
  // "Mix" do YouTube (list=RD…) toca como playlist (o player embutido carrega e passa as faixas); "UL…" não foi
  // testado, então vale só o vídeo dele
  // "RDMM" é o "Meu Mix" da conta de quem copiou o link: o player embutido não carrega. Usa o Mix do vídeo de
  // origem ("rv", de onde o Mix começou) ou, sem ele, o do próprio vídeo
  if (lista === 'RDMM') {
    const origem = [url.searchParams.get('rv'), video].find((v) => v && /^[A-Za-z0-9_-]{11}$/.test(v));
    if (origem) return `youtube:playlist:RD${origem}`;
  }
  const ehMixSemSuporte = lista && /^UL/.test(lista);
  if (lista && !ehMixSemSuporte && /^[A-Za-z0-9_-]{11,64}$/.test(lista)) return `youtube:playlist:${lista}`;
  if (video && /^[A-Za-z0-9_-]{11}$/.test(video)) return `youtube:video:${video}`;
  return null;
}

const VAZIO = { uri: null, estado: 'parado', versao: 0, pulo: { n: 0, dir: 'proxima' }, posicao: 0, indice: 0, desde: 0, visto: 0 };
const numero = (v, max) => (v !== null && v !== '' && Number.isFinite(Number(v)) ? Math.min(Math.max(Number(v), 0), max) : null);

async function gravar(campanhaId, dados) {
  await db.run(
    `INSERT INTO musica_campanha (campanha_id, dados) VALUES (?, ?)
     ON CONFLICT(campanha_id) DO UPDATE SET dados = excluded.dados`,
    campanhaId, JSON.stringify(dados),
  );
}

/** Tocando e sem ninguém na tela há AUSENCIA_MS? Pausa para todos no ponto em que estava quando o último saiu */
async function pausarSeAusente(campanhaId, dados, agora = Date.now()) {
  const a = dados.atual;
  const visto = a.visto || a.desde;
  if (!a.uri || a.estado !== 'tocando' || agora - visto < AUSENCIA_MS) return false;
  dados.atual = {
    ...a,
    estado: 'pausado',
    posicao: a.posicao + Math.max(0, visto - a.desde) / 1000,
    desde: agora,
    versao: (a.versao ?? 0) + 1,
  };
  await gravar(campanhaId, dados);
  publicar(campanhaId, { tabela: 'musica', id: null, acao: 'mudou', origem: null });
  return true;
}

async function ler(campanhaId) {
  const linha = await db.get('SELECT dados FROM musica_campanha WHERE campanha_id = ?', campanhaId);
  let d = {};
  try { d = JSON.parse(linha?.dados || '{}'); } catch { d = {}; }
  // O que foi guardado com o player antigo não toca mais: sai da lista e do "agora"
  const lista = (Array.isArray(d.lista) ? d.lista : []).filter((i) => URI.test(i?.uri));
  const atual = { ...VAZIO, ...(d.atual ?? {}) };
  if (atual.uri && !URI.test(atual.uri)) { atual.uri = null; atual.estado = 'parado'; }
  return { lista, atual };
}

router.get('/campanhas/:id/musica', async (req, res) => {
  const dados = await ler(Number(req.params.id));
  await pausarSeAusente(Number(req.params.id), dados);
  const { lista, atual } = dados;
  const corpo = ehMestre(req) ? { lista, atual } : { atual };
  res.json({ ...corpo, agora: Date.now() });
});

// Aparelho com a aba na tela avisando "estou aqui" (qualquer conta da campanha; só serve com música tocando)
router.post('/campanhas/:id/musica/presenca', async (req, res) => {
  const campanhaId = Number(req.params.id);
  const dados = await ler(campanhaId);
  const agora = Date.now();
  if (dados.atual.uri && dados.atual.estado === 'tocando' && agora - (dados.atual.visto || 0) >= PRESENCA_MIN_MS) {
    dados.atual.visto = agora;
    await gravar(campanhaId, dados);
  }
  res.json({ ok: true });
});

// Aparelho que ficou em segundo plano com a música tocando avisa que passou o tempo: confere e pausa se ninguém voltou
router.post('/campanhas/:id/musica/ausencia', async (req, res) => {
  const campanhaId = Number(req.params.id);
  const dados = await ler(campanhaId);
  res.json({ pausou: await pausarSeAusente(campanhaId, dados) });
});

router.put('/campanhas/:id/musica', async (req, res) => {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre controla a música' });
  const campanhaId = Number(req.params.id);
  const antes = await ler(campanhaId);
  const novo = { lista: antes.lista, atual: { ...antes.atual } };

  if (req.body?.lista !== undefined) {
    if (!Array.isArray(req.body.lista) || req.body.lista.length > 60) return res.status(400).json({ erro: 'Lista inválida' });
    if (req.body.lista.length > Math.max(LIMITE_FITAS, antes.lista.length)) return res.status(400).json({ erro: `No máximo ${LIMITE_FITAS} fitas. Tire uma para guardar outra` });
    const lista = [];
    for (const item of req.body.lista) {
      const bruto = item?.link ?? item?.uri;
      const uri = uriDoYoutube(bruto);
      if (!uri) return res.status(400).json({ erro: `Link do YouTube inválido: ${String(bruto ?? '').slice(0, 60)}` });
      lista.push({
        id: String(item.id ?? '').slice(0, 20) || Math.random().toString(36).slice(2, 10),
        nome: String(item.nome ?? '').trim().slice(0, 60) || 'Sem nome',
        uri,
      });
    }
    novo.lista = lista;
  }

  const a = req.body?.atual;
  if (a && typeof a === 'object') {
    const agora = Date.now();
    const ant = antes.atual;
    // "marco": só atualiza o minuto/faixa de quem está tocando, sem mudar nada para os outros
    if (a.marco && ant.estado !== 'tocando') return res.json({ ...novo, agora });
    let pos = ant.estado === 'tocando' ? ant.posicao + (agora - ant.desde) / 1000 : ant.posicao;
    let ind = ant.indice;
    if (a.uri !== undefined) {
      const uri = a.uri === null ? null : uriDoYoutube(a.uri);
      if (a.uri !== null && !uri) return res.status(400).json({ erro: 'Link do YouTube inválido' });
      if (uri !== ant.uri || ant.estado === 'parado') { pos = 0; ind = 0; }
      novo.atual.uri = uri;
      novo.atual.nome = uri ? String(a.nome ?? '').trim().slice(0, 60) : '';
    }
    if (a.estado !== undefined) {
      if (!ESTADOS.includes(a.estado)) return res.status(400).json({ erro: 'Estado inválido' });
      novo.atual.estado = a.estado;
      if (a.estado === 'parado') { pos = 0; ind = 0; }
    }
    if (a.pulo === 'proxima' || a.pulo === 'anterior') {
      novo.atual.pulo = { n: (ant.pulo?.n ?? 0) + 1, dir: a.pulo };
      pos = 0;
      ind = Math.max(0, ind + (a.pulo === 'proxima' ? 1 : -1));
    }
    // O aparelho do mestre sabe o minuto exato: ele manda a posição ao pausar e nos marcos
    const posInformada = numero(a.posicao, 86400);
    const indInformado = numero(a.indice, 5000);
    if (posInformada !== null) pos = posInformada;
    if (indInformado !== null) ind = Math.floor(indInformado);
    Object.assign(novo.atual, { posicao: pos, indice: ind, desde: agora });
    if (!a.marco) novo.atual.versao = (ant.versao ?? 0) + 1;
  }
  // O mestre mexeu na música agora: está aqui (o "marco" automático não conta, vem até de aba em segundo plano)
  if (!(a && typeof a === 'object' && a.marco)) novo.atual.visto = Date.now();

  // Tirou da prateleira a fita que estava tocando: o rádio para (não fica tocando uma fita que já não existe)
  const soLista = req.body?.lista !== undefined && !(a && typeof a === 'object');
  if (soLista && novo.atual.uri && !novo.lista.some((i) => i.uri === novo.atual.uri)) {
    Object.assign(novo.atual, { uri: null, nome: '', estado: 'parado', posicao: 0, indice: 0, desde: Date.now(), versao: (antes.atual.versao ?? 0) + 1 });
  }

  await gravar(campanhaId, novo);
  res.json({ ...novo, agora: Date.now() });
});

export default router;
