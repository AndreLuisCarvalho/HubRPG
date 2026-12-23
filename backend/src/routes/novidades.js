import { Router } from 'express';
import { db } from '../db.js';

/* O painel "Novidades" da página das campanhas: só o que é das campanhas da própria conta. */
const router = Router({ caseSensitive: true });

// O que o jogador pode ser avisado: cada tipo, a coluna do nome e se ele ainda vê (a regra é a das telas)
const TIPOS = {
  // Planta dentro de um mapa ainda oculto continua segredo, mesmo que o cômodo dela esteja visível
  mapas: { tipo: 'mapa', nome: 'nome', ve: (d, { mapas }) => aVista(d, mapas) },
  itens: { tipo: 'item', nome: 'nome', ve: (d) => d.liberado },
  puzzles: { tipo: 'puzzle', nome: 'nome', ve: (d) => d.liberado },
  // Arquivo pode ser só para alguns agentes (d.para; vazio = todos)
  arquivos: {
    tipo: 'arquivo',
    nome: 'titulo',
    ve: (d, { meus }) => d.liberado && (!d.para?.length || d.para.some((id) => meus.has(Number(id)))),
  },
};
const MAXIMO = 20;

const lerDados = (texto) => {
  try { return JSON.parse(texto || '{}'); } catch { return {}; }
};

// O mapa e todos os que o contêm (paiId) estão visíveis? O limite evita laço
function aVista(dados, mapas) {
  for (let d = dados, i = 0; d && i < 20; d = mapas.get(Number(d.paiId)), i += 1) {
    if (d.oculto) return false;
  }
  return true;
}

/** As liberações dos últimos 30 dias, só das campanhas em que a conta é jogadora (o mestre é quem libera) */
async function liberadasPara(usuarioId) {
  const meus = new Set((await db.all("SELECT id FROM fichas WHERE tipo = 'jogador' AND dono_id = ?", usuarioId)).map((f) => f.id));
  const mapas = new Map((await db.all(
    'SELECT x.id, x.dados FROM mapas x JOIN membros m ON m.campanha_id = x.campanha_id AND m.usuario_id = ?',
    usuarioId,
  )).map((x) => [x.id, lerDados(x.dados)]));
  const listas = await Promise.all(Object.entries(TIPOS).map(async ([tabela, t]) => (await db.all(
    `SELECT x.${t.nome} AS nome, x.dados, l.quando, c.id AS campanha_id, c.nome AS campanha, c.cor
     FROM liberacoes l
     JOIN ${tabela} x ON x.id = l.item_id
     JOIN membros m ON m.campanha_id = l.campanha_id AND m.usuario_id = ? AND m.papel = 'jogador'
     JOIN campanhas c ON c.id = l.campanha_id
     WHERE l.tabela = '${tabela}' AND l.quando >= datetime('now', '-30 days')`,
    usuarioId,
  )).filter((l) => t.ve(lerDados(l.dados), { meus, mapas }))
    .map(({ dados: _d, ...l }) => ({ tipo: t.tipo, ...l }))));
  return listas.flat().sort((a, b) => b.quando.localeCompare(a.quando)).slice(0, MAXIMO);
}

router.get('/novidades', async (req, res) => {
  // Desde ontem no relógio do servidor (UTC): quem decide o que é "hoje" é o aparelho
  const sessoes = await db.all(
    `SELECT s.id, s.numero, s.titulo, s.data, c.id AS campanha_id, c.nome AS campanha, c.cor
     FROM sessoes s
     JOIN membros m ON m.campanha_id = s.campanha_id AND m.usuario_id = ?
     JOIN campanhas c ON c.id = s.campanha_id
     WHERE s.data >= date('now', '-1 day')
     ORDER BY s.data, s.id`,
    req.usuario.id,
  );
  const avisos = await db.all(
    `SELECT a.id, a.texto, a.criado_em, c.id AS campanha_id, c.nome AS campanha, c.cor
     FROM avisos a
     JOIN membros m ON m.campanha_id = a.campanha_id AND m.usuario_id = ?
     JOIN campanhas c ON c.id = a.campanha_id
     WHERE a.criado_em >= datetime('now', '-30 days')
     ORDER BY a.criado_em DESC, a.id DESC`,
    req.usuario.id,
  );
  const atualizacoes = await db.all(
    "SELECT id, texto, criado_em FROM atualizacoes WHERE criado_em >= datetime('now', '-30 days') ORDER BY id DESC",
  );
  res.json({ sessoes, avisos, atualizacoes, liberadas: await liberadasPara(req.usuario.id) });
});

export default router;
