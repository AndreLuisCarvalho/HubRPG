import { Router } from 'express';
import { db } from '../db.js';
import { ehMestre } from '../permissoes.js';

/*
 * Roteiro da campanha (o quadro geral que o mestre monta: premissa, verdade oculta, ameaça, relógio
 * do vilão, facções, arco das missões e desfechos). Um por campanha, em "dados" (JSON). Só o mestre.
 */
const router = Router({ caseSensitive: true });

router.get('/campanhas/:id/roteiro', async (req, res) => {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre vê o roteiro' });
  const linha = await db.get('SELECT dados FROM roteiros_campanha WHERE campanha_id = ?', Number(req.params.id));
  let dados = {};
  try { dados = JSON.parse(linha?.dados || '{}'); } catch { dados = {}; }
  res.json({ dados });
});

router.put('/campanhas/:id/roteiro', async (req, res) => {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre mexe no roteiro' });
  const dados = req.body?.dados;
  if (!dados || typeof dados !== 'object') return res.status(400).json({ erro: 'Envie os dados do roteiro' });
  await db.run(
    `INSERT INTO roteiros_campanha (campanha_id, dados) VALUES (?, ?)
     ON CONFLICT(campanha_id) DO UPDATE SET dados = excluded.dados`,
    Number(req.params.id), JSON.stringify(dados),
  );
  res.status(204).end();
});

/*
 * Quadro de investigação (todos da campanha): só as pistas que o mestre marcou como encontradas no
 * modo mesa, com o texto e a cena onde foram achadas — nada de perícia, DT, revelação ou notas.
 * [{ missaoId, nome, pistas: [{ id, texto, cena }] }], só as missões com alguma pista encontrada.
 */
router.get('/campanhas/:id/investigacao', async (req, res) => {
  const linhas = await db.all('SELECT id, nome, dados FROM missoes WHERE campanha_id = ? ORDER BY id', Number(req.params.id));
  const quadro = linhas.flatMap((m) => {
    let d = {};
    try { d = JSON.parse(m.dados || '{}'); } catch { d = {}; }
    const encontradas = new Set(d.mesa?.encontradas ?? []);
    const cenas = Object.fromEntries((d.cenas ?? []).map((c) => [c.id, c.nome]));
    const pistas = (d.pistas ?? [])
      .filter((p) => encontradas.has(p.id) && String(p.texto ?? '').trim())
      .map((p) => ({ id: p.id, texto: p.texto, cena: cenas[p.cenaId] || '' }));
    return pistas.length ? [{ missaoId: m.id, nome: m.nome, pistas }] : [];
  });
  res.json(quadro);
});

/*
 * Notas do mural: cada um prende as suas. Nascem privadas ("Só eu": só o autor vê, nem o mestre) e o
 * autor escolhe mostrar para a equipe (todos veem, com o nome do agente). Só o autor muda a
 * visibilidade; apagam o autor e, nas da equipe, o mestre.
 * missaoId: uma das missões que já estão no mural, ou null ("Anotações do grupo").
 */
router.get('/campanhas/:id/pistas-do-grupo', async (req, res) => {
  const campanhaId = Number(req.params.id);
  const linhas = await db.all(
    `SELECT p.id, p.missao_id, p.usuario_id, p.texto, p.privada, p.criado_em, u.nome AS conta,
            (SELECT f.nome FROM fichas f WHERE f.campanha_id = p.campanha_id AND f.tipo = 'jogador' AND f.dono_id = p.usuario_id ORDER BY f.id LIMIT 1) AS agente,
            (SELECT m.papel FROM membros m WHERE m.campanha_id = p.campanha_id AND m.usuario_id = p.usuario_id) AS papel
     FROM pistas_do_grupo p LEFT JOIN usuarios u ON u.id = p.usuario_id
     WHERE p.campanha_id = ? AND (p.privada = 0 OR p.usuario_id = ?) ORDER BY p.id`,
    campanhaId, req.usuario.id,
  );
  res.json(linhas.map((l) => {
    const minha = l.usuario_id === req.usuario.id;
    return {
      id: l.id,
      missaoId: l.missao_id,
      texto: l.texto,
      criadoEm: l.criado_em,
      autor: l.papel === 'mestre' ? 'Mestre' : (l.agente || l.conta || 'Jogador'),
      doMestre: l.papel === 'mestre',
      privada: Boolean(l.privada),
      minha,
      podeApagar: minha || (ehMestre(req) && !l.privada),
    };
  }));
});

router.post('/campanhas/:id/pistas-do-grupo', async (req, res) => {
  const campanhaId = Number(req.params.id);
  const texto = String(req.body?.texto ?? '').trim().slice(0, 300);
  if (!texto) return res.status(400).json({ erro: 'Escreva a pista' });
  let missaoId = Number(req.body?.missaoId) || null;
  if (missaoId && !(await db.get('SELECT id FROM missoes WHERE id = ? AND campanha_id = ?', missaoId, campanhaId))) missaoId = null;
  // Sem dizer nada, nasce privada
  const privada = req.body?.privada === false ? 0 : 1;
  const r = await db.run(
    'INSERT INTO pistas_do_grupo (campanha_id, missao_id, usuario_id, texto, privada) VALUES (?, ?, ?, ?, ?)',
    campanhaId, missaoId, req.usuario.id, texto, privada,
  );
  // Nota feita clicando num ponto da lousa: já nasce ali
  const { x, y } = req.body ?? {};
  if (Number.isFinite(x) && Number.isFinite(y)) await mudarMural(campanhaId, (m) => { m.posicoes[`n${r.lastInsertRowid}`] = ponto(x, y); });
  res.status(201).json({ id: r.lastInsertRowid });
});

/*
 * Lousa: onde cada nota/pista está e os fios entre elas. Qualquer membro mexe (quadro colaborativo).
 * Chaves: "n12" (nota do grupo) e "p3" (pista do mestre). O que não tem posição, o cliente espalha sozinho.
 */
const CHAVE = /^[np][\w-]{1,40}$/;
const LIMITE_FIOS = 200;
const ponto = (x, y) => ({ x: Math.round(Math.min(Math.max(x, 0), 4000)), y: Math.round(Math.min(Math.max(y, 0), 4000)) });

async function lerMural(campanhaId) {
  const linha = await db.get('SELECT dados FROM mural_campanha WHERE campanha_id = ?', campanhaId);
  let m = {};
  try { m = JSON.parse(linha?.dados || '{}'); } catch { /* vazio */ }
  return { posicoes: m.posicoes ?? {}, fios: m.fios ?? [] };
}

async function mudarMural(campanhaId, mexer) {
  const m = await lerMural(campanhaId);
  mexer(m);
  await db.run(
    `INSERT INTO mural_campanha (campanha_id, dados) VALUES (?, ?)
     ON CONFLICT(campanha_id) DO UPDATE SET dados = excluded.dados`,
    campanhaId, JSON.stringify(m),
  );
  return m;
}

router.get('/campanhas/:id/pistas-do-grupo/mural', async (req, res) => {
  res.json(await lerMural(Number(req.params.id)));
});

router.put('/campanhas/:id/pistas-do-grupo/posicao', async (req, res) => {
  const { chave, x, y } = req.body ?? {};
  if (!CHAVE.test(String(chave)) || !Number.isFinite(x) || !Number.isFinite(y)) return res.status(400).json({ erro: 'Posição inválida' });
  await mudarMural(Number(req.params.id), (m) => { m.posicoes[chave] = ponto(x, y); });
  res.status(204).end();
});

router.post('/campanhas/:id/pistas-do-grupo/fios', async (req, res) => {
  const { de, para } = req.body ?? {};
  if (!CHAVE.test(String(de)) || !CHAVE.test(String(para)) || de === para) return res.status(400).json({ erro: 'Fio inválido' });
  let id = null;
  await mudarMural(Number(req.params.id), (m) => {
    const existe = m.fios.find((f) => (f.de === de && f.para === para) || (f.de === para && f.para === de));
    if (existe) { id = existe.id; return; }
    if (m.fios.length >= LIMITE_FIOS) return;
    id = Date.now().toString(36) + Math.random().toString(36).slice(2, 5);
    m.fios.push({ id, de, para });
  });
  if (!id) return res.status(400).json({ erro: 'Fios demais na lousa' });
  res.status(201).json({ id });
});

router.delete('/campanhas/:id/pistas-do-grupo/fios/:fioId', async (req, res) => {
  await mudarMural(Number(req.params.id), (m) => { m.fios = m.fios.filter((f) => f.id !== req.params.fioId); });
  res.status(204).end();
});

// Guardar só para mim / mostrar para a equipe (só o autor)
router.put('/campanhas/:id/pistas-do-grupo/:pistaId', async (req, res) => {
  const pista = await db.get('SELECT usuario_id FROM pistas_do_grupo WHERE id = ? AND campanha_id = ?', Number(req.params.pistaId), Number(req.params.id));
  if (!pista || pista.usuario_id !== req.usuario.id) return res.status(404).json({ erro: 'Nota não encontrada' });
  if (typeof req.body?.texto === 'string') {
    const texto = req.body.texto.trim().slice(0, 300);
    if (!texto) return res.status(400).json({ erro: 'Escreva a pista' });
    await db.run('UPDATE pistas_do_grupo SET texto = ? WHERE id = ?', texto, Number(req.params.pistaId));
  }
  if (typeof req.body?.privada === 'boolean') {
    await db.run('UPDATE pistas_do_grupo SET privada = ? WHERE id = ?', req.body.privada ? 1 : 0, Number(req.params.pistaId));
  }
  res.status(204).end();
});

router.delete('/campanhas/:id/pistas-do-grupo/:pistaId', async (req, res) => {
  const pista = await db.get('SELECT usuario_id, privada FROM pistas_do_grupo WHERE id = ? AND campanha_id = ?', Number(req.params.pistaId), Number(req.params.id));
  // A nota privada de outro não existe para quem pede (nem para o mestre)
  if (!pista || (pista.privada && pista.usuario_id !== req.usuario.id)) return res.status(404).json({ erro: 'Pista não encontrada' });
  if (!ehMestre(req) && pista.usuario_id !== req.usuario.id) return res.status(403).json({ erro: 'Só quem anotou (ou o mestre) apaga' });
  await db.run('DELETE FROM pistas_do_grupo WHERE id = ?', Number(req.params.pistaId));
  // Some da lousa junto com os fios que passavam por ela
  const chave = `n${Number(req.params.pistaId)}`;
  await mudarMural(Number(req.params.id), (m) => {
    delete m.posicoes[chave];
    m.fios = m.fios.filter((f) => f.de !== chave && f.para !== chave);
  });
  res.status(204).end();
});

export default router;
