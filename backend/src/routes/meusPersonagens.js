import { Router } from 'express';
import { db } from '../db.js';
import { ehImagemSegura, ERRO_IMAGEM } from '../imagens.js';
import { AGENTE_DO_PERSONAGEM, campanhasDosPersonagens, emCampanha } from '../personagensEmCampanha.js';

/*
 * Meus personagens: os agentes que a conta guarda fora de campanha (até LIMITE). Cada um é só de
 * quem criou: ninguém mais lê nem muda. A foto vem dentro (são poucos e pequenos).
 */
const router = Router({ caseSensitive: true });
export const LIMITE_PERSONAGENS = 3;
const FOTO_MAXIMA = 600_000;    // caracteres (o site manda um recorte pequeno)
const DADOS_MAXIMO = 300_000;

const formatar = (p) => ({ id: p.id, nome: p.nome, imagem: p.imagem ?? '', dados: JSON.parse(p.dados || '{}') });
const meu = (req) => db.get('SELECT * FROM meus_personagens WHERE id = ? AND usuario_id = ?', Number(req.params.id), req.usuario.id);
const naoAchei = (res) => res.status(404).json({ erro: 'Personagem não encontrado' });

/** O que veio no pedido, conferido: devolve { erro } ou só os campos que vieram */
function conferir({ nome, imagem, dados } = {}) {
  const campos = {};
  if (nome !== undefined) {
    campos.nome = typeof nome === 'string' ? nome.trim().slice(0, 80) : '';
    if (!campos.nome) return { erro: 'O nome não pode ficar vazio' };
  }
  if (imagem !== undefined) {
    if (imagem !== '' && !ehImagemSegura(imagem)) return { erro: ERRO_IMAGEM };
    if (imagem.length > FOTO_MAXIMA) return { erro: 'A foto é grande demais' };
    campos.imagem = imagem;
  }
  if (dados !== undefined) {
    if (!dados || typeof dados !== 'object' || Array.isArray(dados)) return { erro: 'Ficha inválida' };
    campos.dados = dados;
  }
  return campos;
}

const emUso = (res) => res.status(409).json({ erro: 'Esse personagem está em uma campanha: mexa na ficha de lá' });

router.get('/meus-personagens', async (req, res) => {
  const linhas = await db.all('SELECT * FROM meus_personagens WHERE usuario_id = ? ORDER BY id', req.usuario.id);
  const campanhas = await campanhasDosPersonagens(req.usuario.id);
  res.json(linhas.map((p) => ({ ...formatar(p), campanha: campanhas.get(p.id) ?? null })));
});

router.get('/meus-personagens/:id', async (req, res) => {
  const p = await meu(req);
  return p ? res.json(formatar(p)) : naoAchei(res);
});

router.post('/meus-personagens', async (req, res) => {
  const campos = conferir({ imagem: '', dados: {}, ...req.body, nome: req.body?.nome ?? '' });
  if (campos.erro) return res.status(400).json({ erro: campos.erro });
  const dados = JSON.stringify(campos.dados);
  if (dados.length > DADOS_MAXIMO) return res.status(400).json({ erro: 'A ficha ficou grande demais' });
  // O limite vai dentro do próprio INSERT: dois pedidos ao mesmo tempo não passam de LIMITE
  const r = await db.run(
    `INSERT INTO meus_personagens (usuario_id, nome, imagem, dados)
     SELECT ?, ?, ?, ? WHERE (SELECT COUNT(*) FROM meus_personagens p WHERE p.usuario_id = ?
       AND NOT EXISTS (SELECT 1 ${AGENTE_DO_PERSONAGEM})) < ?`,
    req.usuario.id, campos.nome, campos.imagem, dados, req.usuario.id, LIMITE_PERSONAGENS,
  );
  if (!r.changes) return res.status(409).json({ erro: `Você já tem ${LIMITE_PERSONAGENS} personagens. Apague um para criar outro.` });
  res.status(201).json(formatar(await db.get('SELECT * FROM meus_personagens WHERE id = ?', Number(r.lastInsertRowid))));
});

// "dados" é mesclado: dá para mandar só o que mudou, como na ficha de campanha
router.put('/meus-personagens/:id', async (req, res) => {
  const atual = await meu(req);
  if (!atual) return naoAchei(res);
  if (await emCampanha(atual.id)) return emUso(res);
  const campos = conferir(req.body);
  if (campos.erro) return res.status(400).json({ erro: campos.erro });
  const dados = JSON.stringify({ ...JSON.parse(atual.dados || '{}'), ...campos.dados });
  if (dados.length > DADOS_MAXIMO) return res.status(400).json({ erro: 'A ficha ficou grande demais' });
  await db.run(
    'UPDATE meus_personagens SET nome = ?, imagem = ?, dados = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?',
    campos.nome ?? atual.nome, campos.imagem ?? atual.imagem, dados, atual.id,
  );
  res.json(formatar(await meu(req)));
});

router.delete('/meus-personagens/:id', async (req, res) => {
  const atual = await meu(req);
  if (!atual) return naoAchei(res);
  if (await emCampanha(atual.id)) return emUso(res);
  await db.run('DELETE FROM meus_personagens WHERE id = ?', atual.id);
  return res.status(204).end();
});

export default router;
