import { Router } from 'express';
import { ehImagemSegura, ERRO_IMAGEM } from '../imagens.js';
import { db } from '../db.js';
import { ehMestre, soMestre } from '../permissoes.js';
import { publicar } from '../tempoReal.js';
import { larguraDaImagem, precisaQueimar, queimarNevoa, revelarComLuzes } from '../nevoaQueimada.js';

/*
 * Mapas da campanha (aba Mapas). "dados" é o JSON leve (pinos, tokens, rotas, opções); "imagem" é a
 * imagem do mapa e "nevoa" a máscara da névoa, ambas em data URL. A lista não traz as duas:
 * elas só vêm ao abrir o mapa.
 * Jogador: só os mapas revelados, sem pinos, cômodos e post-its ocultos; não edita nada. Com névoa,
 * recebe a imagem com o coberto já escurecido (imagem_jogadores, nevoaQueimada.js).
 */
const router = Router({ caseSensitive: true });

// Sem a POV: ela vem só pela rota própria (as duas imagens juntas passariam do limite de uma resposta)
const buscar = (id) => db.get('SELECT id, campanha_id, nome, dados, imagem, nevoa, ordem, criado_em FROM mapas WHERE id = ?', Number(id));
const campanhaExiste = (id) => db.get('SELECT id FROM campanhas WHERE id = ?', Number(id));

// Como o jogador vê o mapa (null = oculto): tira de cada lista (pinos, regiões, notas…) o que é oculto
function paraJogador(mapa) {
  let d;
  try {
    d = JSON.parse(mapa.dados || '{}');
  } catch {
    return null;
  }
  if (d.oculto) return null;
  delete d.descricao;   // a descrição do mapa é só do mestre (aparece no Roteiro)
  const limpo = Object.fromEntries(Object.entries(d).map(([chave, valor]) => [
    chave,
    Array.isArray(valor) ? valor.filter((v) => !(v && typeof v === 'object' && (v.oculto || v.oculta))) : valor,
  ]));
  return { ...mapa, dados: JSON.stringify(limpo) };
}

router.get('/campanhas/:campanhaId/mapas', async (req, res) => {
  const campanhaId = Number(req.params.campanhaId);
  if (!(await campanhaExiste(campanhaId))) return res.status(404).json({ erro: 'Campanha não encontrada' });
  const lista = await db.all('SELECT id, campanha_id, nome, dados, ordem, criado_em FROM mapas WHERE campanha_id = ? ORDER BY ordem, id', campanhaId);
  res.json(ehMestre(req) ? lista : lista.map(paraJogador).filter(Boolean));
});

router.post('/campanhas/:campanhaId/mapas', soMestre, async (req, res) => {
  const campanhaId = Number(req.params.campanhaId);
  if (!(await campanhaExiste(campanhaId))) return res.status(404).json({ erro: 'Campanha não encontrada' });
  const { nome, dados = '{}', imagem = '' } = req.body ?? {};
  if (!nome) return res.status(400).json({ erro: 'O campo "nome" é obrigatório' });
  if (imagem && !ehImagemSegura(imagem)) return res.status(400).json({ erro: ERRO_IMAGEM });

  // Mapa novo vai para o fim da lista
  const { ultima } = await db.get('SELECT COALESCE(MAX(ordem), 0) AS ultima FROM mapas WHERE campanha_id = ?', campanhaId);
  const { lastInsertRowid } = await db.run(
    'INSERT INTO mapas (campanha_id, nome, dados, imagem, ordem) VALUES (?, ?, ?, ?, ?)',
    campanhaId, nome, dados, imagem, Number(ultima) + 1,
  );
  res.status(201).json(await buscar(lastInsertRowid));
});

/*
 * Ordem dos mapas (o mestre arrasta na lista): ids na ordem nova. Vale para a campanha toda;
 * mapas que não vierem na lista (cômodos) ficam com a ordem que tinham.
 */
router.put('/campanhas/:campanhaId/mapas-ordem', soMestre, async (req, res) => {
  const campanhaId = Number(req.params.campanhaId);
  const ids = req.body?.ids;
  if (!Array.isArray(ids) || !ids.length || ids.some((id) => !Number.isInteger(Number(id)))) {
    return res.status(400).json({ erro: 'Mande "ids": a lista de mapas na ordem nova' });
  }
  const daCampanha = new Set((await db.all('SELECT id FROM mapas WHERE campanha_id = ?', campanhaId)).map((m) => m.id));
  if (ids.some((id) => !daCampanha.has(Number(id)))) return res.status(400).json({ erro: 'Há mapa que não é desta campanha' });
  // Todas as posições num pedido só (uma ida ao banco, e não uma por mapa)
  await db.lote(ids.map((id, i) => ['UPDATE mapas SET ordem = ? WHERE id = ?', i + 1, Number(id)]));
  await publicar(campanhaId, { tabela: 'mapas', id: null, acao: 'mudou', leve: true, origem: req.get('x-origem') ?? null });
  res.json({ ids: ids.map(Number) });
});

/*
 * A imagem que os jogadores recebem: com névoa, a cópia com o coberto escurecido (gerada ao salvar,
 * ou aqui na primeira vez, para mapas de antes); sem névoa ou tudo revelado, o mapa como é.
 */
async function imagemDosJogadores(mapa) {
  let d;
  try { d = JSON.parse(mapa.dados || '{}'); } catch { d = {}; }
  if (!precisaQueimar(d, mapa.imagem, mapa.nevoa)) return mapa.imagem;
  const { imagem_jogadores: pronta } = await db.get('SELECT imagem_jogadores FROM mapas WHERE id = ?', mapa.id);
  if (pronta) return pronta;
  const nova = await queimarNevoa(mapa.imagem, mapa.nevoa);
  await db.run('UPDATE mapas SET imagem_jogadores = ? WHERE id = ?', nova, mapa.id);
  return nova;
}

/*
 * Luz dos agentes limpa a névoa (opção do mapa: dados.luzLimpaNevoa). Cada agente com a luz ligada
 * abre um círculo do tamanho do alcance dela onde está; o que foi aberto fica aberto, para todos.
 * fichaIds: só esses agentes (o que acabou de andar); sem lista, todos os que têm luz.
 */
async function luzLimpaNevoa(req, mapaId, fichaIds = null) {
  const mapa = await buscar(mapaId);
  if (!mapa?.imagem || mapa.nevoa === 'limpa') return;
  let dados;
  try { dados = JSON.parse(mapa.dados || '{}'); } catch { return; }
  if (!dados.usarNevoa || !dados.luzLimpaNevoa) return;

  const largura = await larguraDaImagem(mapa.imagem);
  if (!largura) return;
  const { escala } = dados;
  const luzes = (dados.tokens ?? [])
    .filter((t) => t.luz?.ligada && (!fichaIds || fichaIds.includes(t.fichaId)))
    .map((t) => ({
      x: t.x,
      y: t.y,
      // Alcance em unidades do mapa → fração da largura (sem escala, o alcance é % da largura)
      r: escala?.px && escala.valor ? ((t.luz.raio * escala.px) / escala.valor) / largura : t.luz.raio / 100,
    }));

  const nova = await revelarComLuzes(mapa.imagem, mapa.nevoa, luzes);
  if (!nova) return;
  await db.run('UPDATE mapas SET nevoa = ?, imagem_jogadores = ? WHERE id = ?', nova, await queimarNevoa(mapa.imagem, nova), mapa.id);
  // A imagem e a névoa mudaram: o aviso não é "leve" (as telas baixam de novo)
  await publicar(mapa.campanha_id, { tabela: 'mapas', id: mapa.id, acao: 'mudou' });
}

router.get('/mapas/:id', async (req, res) => {
  const encontrado = await buscar(req.params.id);
  const mapa = encontrado && (ehMestre(req) ? encontrado : paraJogador(encontrado));
  if (!mapa) return res.status(404).json({ erro: 'Mapa não encontrado' });
  if (ehMestre(req)) return res.json(mapa);
  res.json({ ...mapa, imagem: await imagemDosJogadores(encontrado) });
});

// Só o que vier no corpo muda: mexer num pino manda só "dados", sem reenviar a imagem
router.put('/mapas/:id', soMestre, async (req, res) => {
  const atual = await buscar(req.params.id);
  if (!atual) return res.status(404).json({ erro: 'Mapa não encontrado' });
  const {
    nome = atual.nome, imagem = atual.imagem, nevoa = atual.nevoa,
  } = req.body ?? {};
  if ('imagem' in (req.body ?? {}) && imagem && !ehImagemSegura(imagem)) return res.status(400).json({ erro: ERRO_IMAGEM });
  let { dados = atual.dados } = req.body ?? {};
  // temPov é do servidor (muda só pela rota da POV): uma tela com a lista antiga não apaga o aviso
  try {
    const novos = JSON.parse(dados || '{}');
    const temPov = Boolean(JSON.parse(atual.dados || '{}').temPov);
    if (Boolean(novos.temPov) !== temPov) dados = JSON.stringify({ ...novos, temPov });
  } catch { /* dados inválidos: grava como veio, como antes */ }

  await db.run('UPDATE mapas SET nome = ?, dados = ?, imagem = ?, nevoa = ? WHERE id = ?', nome, dados, imagem, nevoa, atual.id);

  // Mudou a imagem, a névoa ou ligou/desligou a névoa: refaz já a cópia dos jogadores
  let novos = {};
  try { novos = JSON.parse(dados || '{}'); } catch { /* */ }
  let antes = {};
  try { antes = JSON.parse(atual.dados || '{}'); } catch { /* */ }
  const nevoaLigada = Boolean(novos.usarNevoa) !== Boolean(antes.usarNevoa);
  if (imagem !== atual.imagem || nevoa !== atual.nevoa || nevoaLigada) {
    const copia = precisaQueimar(novos, imagem, nevoa) ? await queimarNevoa(imagem, nevoa) : '';
    await db.run('UPDATE mapas SET imagem_jogadores = ? WHERE id = ?', copia, atual.id);
    // A tela dos jogadores precisa baixar a imagem de novo (o aviso deixa de ser "leve")
    if (nevoaLigada) res.locals.mapaPesado = true;
  }
  // Ligou a opção ou mexeu na luz/posição dos agentes: a luz abre a névoa onde estão
  const luzDosAgentes = (d) => JSON.stringify((d.tokens ?? []).map((t) => [t.fichaId, t.x, t.y, t.luz?.ligada, t.luz?.raio]));
  if (novos.luzLimpaNevoa && (!antes.luzLimpaNevoa || luzDosAgentes(novos) !== luzDosAgentes(antes))) {
    await luzLimpaNevoa(req, atual.id);
  }
  // Devolve sem imagem e névoa (quem mandou já tem; evita trafegar MBs a cada pino)
  const { imagem: _imagem, nevoa: _nevoa, ...resto } = await buscar(atual.id);
  res.json(resto);
});

/*
 * Imagem em primeira pessoa (POV) do local: uma por mapa ou planta de cômodo. Fica fora do resto
 * (cada imagem tem até ~3,5 MB). dados.temPov avisa a lista que o mapa tem uma.
 * O jogador só vê a de um mapa revelado.
 */
router.get('/mapas/:id/pov', async (req, res) => {
  const mapa = await db.get('SELECT id, dados, pov FROM mapas WHERE id = ?', Number(req.params.id));
  if (!mapa || (!ehMestre(req) && !paraJogador(mapa))) return res.status(404).json({ erro: 'Mapa não encontrado' });
  res.json({ id: mapa.id, pov: mapa.pov ?? '' });
});

router.put('/mapas/:id/pov', soMestre, async (req, res) => {
  const mapa = await buscar(req.params.id);
  if (!mapa) return res.status(404).json({ erro: 'Mapa não encontrado' });
  const pov = req.body?.pov;
  if (typeof pov !== 'string' || (pov && !ehImagemSegura(pov))) return res.status(400).json({ erro: `${ERRO_IMAGEM} (ou "" para tirar a POV)` });
  let dados;
  try { dados = JSON.parse(mapa.dados || '{}'); } catch { dados = {}; }
  dados.temPov = Boolean(pov);
  if (!pov && dados.vista === 'pov') dados.vista = 'planta';
  await db.run('UPDATE mapas SET pov = ?, dados = ? WHERE id = ?', pov, JSON.stringify(dados), mapa.id);
  await publicar(mapa.campanha_id, { tabela: 'mapas', id: mapa.id, acao: 'mudou', leve: true, pov: true, origem: req.get('x-origem') ?? null });
  res.json({ id: mapa.id, dados: JSON.stringify(dados) });
});

/*
 * Imagem de um pino (a vista do lugar, em primeira pessoa): uma por pino, só o mestre vê e troca.
 * Os jogadores a recebem só quando o mestre a mostra para todos (PUT /campanhas/:id/vitrine).
 * dados.pinos[].temImagem avisa a tela do mestre que o pino tem uma.
 */
const ID_PINO = /^\w{1,40}$/;

router.get('/mapas/:id/pinos/:pinoId/imagem', soMestre, async (req, res) => {
  if (!ID_PINO.test(req.params.pinoId)) return res.status(404).json({ erro: 'Pino não encontrado' });
  const linha = await db.get('SELECT imagem FROM pino_imagens WHERE mapa_id = ? AND pino_id = ?', Number(req.params.id), req.params.pinoId);
  res.json({ imagem: linha?.imagem ?? '' });
});

router.put('/mapas/:id/pinos/:pinoId/imagem', soMestre, async (req, res) => {
  const mapa = await buscar(req.params.id);
  if (!mapa || !ID_PINO.test(req.params.pinoId)) return res.status(404).json({ erro: 'Mapa não encontrado' });
  const { imagem } = req.body ?? {};
  if (typeof imagem !== 'string' || (imagem && !ehImagemSegura(imagem))) return res.status(400).json({ erro: `${ERRO_IMAGEM} (ou "" para tirar)` });
  if (!imagem) {
    await db.run('DELETE FROM pino_imagens WHERE mapa_id = ? AND pino_id = ?', mapa.id, req.params.pinoId);
    // Se era a imagem que estava na tela de todos, fecha
    const fechou = await db.run('UPDATE campanhas SET vitrine_pino = NULL WHERE id = ? AND vitrine_pino = ?', mapa.campanha_id, `${mapa.id}:${req.params.pinoId}`);
    if (fechou.changes) await publicar(mapa.campanha_id, { tabela: 'vitrine', id: null, acao: 'fechar', origem: req.get('x-origem') ?? null });
    return res.json({ imagem: '' });
  }
  const versao = Date.now().toString(36);
  await db.run(
    `INSERT INTO pino_imagens (mapa_id, pino_id, imagem, versao) VALUES (?, ?, ?, ?)
     ON CONFLICT (mapa_id, pino_id) DO UPDATE SET imagem = excluded.imagem, versao = excluded.versao`,
    mapa.id, req.params.pinoId, imagem, versao,
  );
  res.json({ imagem: 'ok' });
});

/*
 * Mover um token (agente) no mapa. O mestre move qualquer um; o jogador só o do PRÓPRIO agente,
 * e só se o mestre liberou neste mapa (dados.jogadoresMovem). Só o x/y do token muda.
 */
router.put('/mapas/:id/token/:fichaId', async (req, res) => {
  const mapa = await buscar(req.params.id);
  if (!mapa) return res.status(404).json({ erro: 'Mapa não encontrado' });
  let dados;
  try { dados = JSON.parse(mapa.dados || '{}'); } catch { dados = {}; }
  const fichaId = Number(req.params.fichaId);
  const tokens = Array.isArray(dados.tokens) ? dados.tokens : [];
  if (!tokens.some((t) => t.fichaId === fichaId)) return res.status(404).json({ erro: 'Esse agente não está no mapa' });

  if (!ehMestre(req)) {
    if (dados.oculto || !dados.jogadoresMovem) return res.status(403).json({ erro: 'O mestre não liberou mover neste mapa' });
    const ficha = await db.get('SELECT dono_id FROM fichas WHERE id = ? AND campanha_id = ?', fichaId, mapa.campanha_id);
    if (!ficha || ficha.dono_id !== req.usuario.id) return res.status(403).json({ erro: 'Só dá para mover o seu agente' });
  }

  const limitar = (v) => Math.min(1, Math.max(0, Number(v)));
  const x = limitar(req.body?.x);
  const y = limitar(req.body?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return res.status(400).json({ erro: 'Posição inválida' });

  // Relê na hora de gravar (o mestre pode ter mexido no mapa nesse meio-tempo)
  const agora = await buscar(mapa.id);
  let atuais;
  try { atuais = JSON.parse(agora.dados || '{}'); } catch { atuais = {}; }
  atuais.tokens = (atuais.tokens ?? []).map((t) => (t.fichaId === fichaId ? { ...t, x, y } : t));
  await db.run('UPDATE mapas SET dados = ? WHERE id = ?', JSON.stringify(atuais), mapa.id);
  await publicar(mapa.campanha_id, { tabela: 'mapas', id: mapa.id, acao: 'mudou', leve: true, origem: req.get('x-origem') ?? null });
  await luzLimpaNevoa(req, mapa.id, [fichaId]);
  res.json({ fichaId, x, y });
});

/*
 * Movimento por pedido (dados.porPedido): o jogador pede para o SEU agente ir a um ponto; o mestre
 * permite (o token vai até lá, deslizando na tela) ou nega. dados.pedidos: [{ fichaId, x, y, de, em }],
 * um por agente. Com a vez controlada (dados.turnos.ativo), só o agente da vez pode pedir.
 */
async function lerMapa(req, res) {
  const mapa = await buscar(req.params.id);
  if (!mapa) { res.status(404).json({ erro: 'Mapa não encontrado' }); return null; }
  let dados;
  try { dados = JSON.parse(mapa.dados || '{}'); } catch { dados = {}; }
  return { mapa, dados };
}

async function gravarDados(req, mapa, mudar) {
  // Relê na hora de gravar (o mestre pode ter mexido no mapa nesse meio-tempo)
  const agora = await buscar(mapa.id);
  let dados;
  try { dados = JSON.parse(agora.dados || '{}'); } catch { dados = {}; }
  mudar(dados);
  await db.run('UPDATE mapas SET dados = ? WHERE id = ?', JSON.stringify(dados), mapa.id);
  await publicar(mapa.campanha_id, { tabela: 'mapas', id: mapa.id, acao: 'mudou', leve: true, origem: req.get('x-origem') ?? null });
}

const doDono = async (req, mapa, fichaId) => {
  const ficha = await db.get('SELECT dono_id FROM fichas WHERE id = ? AND campanha_id = ?', fichaId, mapa.campanha_id);
  return Boolean(ficha && ficha.dono_id === req.usuario.id);
};

router.post('/mapas/:id/pedidos', async (req, res) => {
  const lido = await lerMapa(req, res);
  if (!lido) return;
  const { mapa, dados } = lido;
  const fichaId = Number(req.body?.fichaId);
  const token = (dados.tokens ?? []).find((t) => t.fichaId === fichaId);
  if (!token) return res.status(404).json({ erro: 'Esse agente não está no mapa' });
  if (!ehMestre(req)) {
    if (dados.oculto || !dados.porPedido) return res.status(403).json({ erro: 'O mestre não liberou pedidos neste mapa' });
    if (!(await doDono(req, mapa, fichaId))) return res.status(403).json({ erro: 'Só dá para mover o seu agente' });
  }
  if (dados.turnos?.ativo && dados.turnos.vez !== fichaId) return res.status(403).json({ erro: 'Ainda não é a vez deste agente' });
  const limitar = (v) => Math.min(1, Math.max(0, Number(v)));
  const x = limitar(req.body?.x);
  const y = limitar(req.body?.y);
  if (!Number.isFinite(x) || !Number.isFinite(y)) return res.status(400).json({ erro: 'Posição inválida' });
  await gravarDados(req, mapa, (d) => {
    const resto = (d.pedidos ?? []).filter((p) => p.fichaId !== fichaId);
    const t = (d.tokens ?? []).find((k) => k.fichaId === fichaId) ?? token;
    d.pedidos = [...resto, { fichaId, x, y, de: { x: t.x, y: t.y }, em: Date.now() }];
  });
  res.status(201).json({ fichaId, x, y });
});

// Cancelar (o dono) ou negar (o mestre)
router.delete('/mapas/:id/pedidos/:fichaId', async (req, res) => {
  const lido = await lerMapa(req, res);
  if (!lido) return;
  const fichaId = Number(req.params.fichaId);
  if (!ehMestre(req) && !(await doDono(req, lido.mapa, fichaId))) return res.status(403).json({ erro: 'Só dá para cancelar o pedido do seu agente' });
  await gravarDados(req, lido.mapa, (d) => { d.pedidos = (d.pedidos ?? []).filter((p) => p.fichaId !== fichaId); });
  res.status(204).end();
});

router.post('/mapas/:id/pedidos/:fichaId/permitir', soMestre, async (req, res) => {
  const lido = await lerMapa(req, res);
  if (!lido) return;
  const fichaId = Number(req.params.fichaId);
  const pedido = (lido.dados.pedidos ?? []).find((p) => p.fichaId === fichaId);
  if (!pedido) return res.status(404).json({ erro: 'Esse pedido não existe mais' });
  await gravarDados(req, lido.mapa, (d) => {
    d.tokens = (d.tokens ?? []).map((t) => (t.fichaId === fichaId ? { ...t, x: pedido.x, y: pedido.y } : t));
    d.pedidos = (d.pedidos ?? []).filter((p) => p.fichaId !== fichaId);
  });
  await luzLimpaNevoa(req, lido.mapa.id, [fichaId]);
  res.json({ fichaId, x: pedido.x, y: pedido.y });
});

router.delete('/mapas/:id', soMestre, async (req, res) => {
  const { changes } = await db.run('DELETE FROM mapas WHERE id = ?', Number(req.params.id));
  if (changes === 0) return res.status(404).json({ erro: 'Mapa não encontrado' });
  res.status(204).end();
});

export default router;
