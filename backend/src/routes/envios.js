import { Router } from 'express';
import { db, versaoDaImagem } from '../db.js';
import { publicar } from '../tempoReal.js';
import { emCampanha } from '../personagensEmCampanha.js';
import { sincronizarKit } from './dadosDaConta.js';

/*
 * Enviar um dos "Meus personagens" para uma campanha. O jogador (sem agente nela) envia uma cópia do
 * jeito que está; o mestre aceita (vira o agente dele) ou recusa. O original continua na conta.
 * Um pedido por jogador em cada campanha: enviar outro troca o anterior.
 */
const router = Router({ caseSensitive: true });

const avisar = (campanhaId) => publicar(campanhaId, { tabela: 'fichas', id: 0, acao: 'mudou', origem: null });
const temAgente = (campanhaId, usuarioId) =>
  db.get("SELECT id FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id = ?", campanhaId, usuarioId);
const buscar = (req) =>
  db.get('SELECT * FROM envios_personagem WHERE id = ? AND campanha_id = ?', Number(req.params.envioId), req.campanhaId);
const naoExiste = (res) => res.status(404).json({ erro: 'Esse pedido não existe mais' });

function formatar(e) {
  const dados = JSON.parse(e.dados || '{}');
  return {
    id: e.id,
    nome: e.nome,
    imagem: e.imagem,
    recusado: Boolean(e.recusado),
    jogador: e.jogador ?? '',
    classe: dados.classe ?? '',
    origem: dados.origem ?? '',
    nex: dados.nex ?? null,
    atributos: dados.atributos ?? null,
  };
}

// O mestre vê os pedidos que esperam resposta; o jogador, só o dele (mesmo recusado, para saber)
router.get('/campanhas/:campanhaId/envios', async (req, res) => {
  const base = `SELECT e.*, u.nome AS jogador FROM envios_personagem e
    JOIN membros m ON m.campanha_id = e.campanha_id AND m.usuario_id = e.usuario_id
    JOIN usuarios u ON u.id = e.usuario_id WHERE e.campanha_id = ?
    AND NOT EXISTS (SELECT 1 FROM fichas f WHERE f.campanha_id = e.campanha_id
      AND f.tipo = 'jogador' AND f.dono_id = e.usuario_id)`;
  const linhas = req.papel === 'mestre'
    ? await db.all(`${base} AND e.recusado = 0 ORDER BY e.id`, req.campanhaId)
    : await db.all(`${base} AND e.usuario_id = ?`, req.campanhaId, req.usuario.id);
  res.json(linhas.map(formatar));
});

router.post('/campanhas/:campanhaId/envios', async (req, res) => {
  if (req.papel !== 'jogador') return res.status(403).json({ erro: 'Só o jogador envia um personagem' });
  const campanha = await db.get('SELECT sistema_id FROM campanhas WHERE id = ?', req.campanhaId);
  if (campanha?.sistema_id !== 'ordem-paranormal') return res.status(400).json({ erro: 'Esta campanha usa outro sistema' });
  if (await temAgente(req.campanhaId, req.usuario.id)) return res.status(409).json({ erro: 'Você já tem um agente nesta campanha' });
  const p = await db.get(
    'SELECT * FROM meus_personagens WHERE id = ? AND usuario_id = ?', Number(req.body?.personagemId), req.usuario.id,
  );
  if (!p) return res.status(404).json({ erro: 'Personagem não encontrado' });
  if (await emCampanha(p.id)) return res.status(409).json({ erro: 'Esse personagem já está em uma campanha' });
  const { convite: _convite, dado: _dado, ...dados } = JSON.parse(p.dados || '{}');
  await db.run(
    `INSERT INTO envios_personagem (campanha_id, usuario_id, nome, imagem, dados, personagem_id) VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT (campanha_id, usuario_id) DO UPDATE SET nome = excluded.nome, imagem = excluded.imagem,
       dados = excluded.dados, personagem_id = excluded.personagem_id, recusado = 0`,
    req.campanhaId, req.usuario.id, p.nome, p.imagem, JSON.stringify(dados), p.id,
  );
  await avisar(req.campanhaId);
  res.status(201).json({ ok: true });
});

router.post('/campanhas/:campanhaId/envios/:envioId/aceitar', async (req, res) => {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre aceita personagens' });
  const envio = await buscar(req);
  if (!envio || envio.recusado) return naoExiste(res);
  const membro = await db.get(
    "SELECT 1 FROM membros WHERE campanha_id = ? AND usuario_id = ? AND papel = 'jogador'", req.campanhaId, envio.usuario_id,
  );
  if (!membro) return naoExiste(res);
  if (await temAgente(req.campanhaId, envio.usuario_id)) return res.status(409).json({ erro: 'Esse jogador já tem um agente nesta campanha' });
  if (await emCampanha(envio.personagem_id)) return res.status(409).json({ erro: 'Esse personagem já está em outra campanha' });
  // Uma campanha por vez: os outros pedidos do mesmo personagem saem junto
  const outras = await db.all(
    'SELECT campanha_id FROM envios_personagem WHERE personagem_id = ? AND id <> ?', envio.personagem_id, envio.id,
  );
  // Numa transação só, e a partir do pedido: dois toques em "Aceitar" não criam dois agentes
  await db.lote([
    [`INSERT INTO fichas (campanha_id, tipo, nome, imagem, imagem_versao, dados, dono_id, personagem_id)
      SELECT campanha_id, 'jogador', nome, imagem, ?, dados, usuario_id, personagem_id FROM envios_personagem WHERE id = ?`,
    versaoDaImagem(envio.imagem), envio.id],
    ['DELETE FROM envios_personagem WHERE personagem_id = (SELECT personagem_id FROM envios_personagem WHERE id = ?) AND id <> ?',
      envio.id, envio.id],
    ['DELETE FROM envios_personagem WHERE id = ?', envio.id],
  ]);
  await sincronizarKit(envio.usuario_id);
  for (const id of [req.campanhaId, ...outras.map((o) => o.campanha_id)]) await avisar(id);
  res.status(204).end();
});

router.post('/campanhas/:campanhaId/envios/:envioId/recusar', async (req, res) => {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre recusa personagens' });
  const r = await db.run(
    'UPDATE envios_personagem SET recusado = 1 WHERE id = ? AND campanha_id = ? AND recusado = 0',
    Number(req.params.envioId), req.campanhaId,
  );
  if (!r.changes) return naoExiste(res);
  await avisar(req.campanhaId);
  res.status(204).end();
});

// O jogador desiste, ou dispensa o aviso de recusa
router.delete('/campanhas/:campanhaId/envios/:envioId', async (req, res) => {
  const envio = await buscar(req);
  if (!envio || envio.usuario_id !== req.usuario.id) return naoExiste(res);
  await db.run('DELETE FROM envios_personagem WHERE id = ?', envio.id);
  await avisar(req.campanhaId);
  res.status(204).end();
});

export default router;
