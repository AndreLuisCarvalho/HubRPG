import { Router } from 'express';
import { ehImagemSegura } from '../imagens.js';
import { db } from '../db.js';
import { ehMestre, soMestre } from '../permissoes.js';
import { publicar } from '../tempoReal.js';

/*
 * Relatórios de mapa: ao encerrar uma sessão, o mestre guarda como cada mapa terminou (e pode
 * arquivar ou excluir o mapa para não pesar). Ficam na Sessão.
 * - A lista vem sem as miniaturas (leve); cada miniatura vem à parte.
 * - Jogador: a miniatura dos jogadores (com a névoa, sem o oculto) e só o que não era oculto.
 */
const router = Router({ caseSensitive: true });

const lerJson = (t) => { try { return JSON.parse(t || '{}'); } catch { return {}; } };
const ehImagem = (v) => ehImagemSegura(v) && v.length < 2_000_000;

// O que o jogador vê do relatório: tira de cada lista o que estava oculto
function paraJogador(dados) {
  return Object.fromEntries(Object.entries(dados).map(([chave, valor]) => [
    chave,
    Array.isArray(valor) ? valor.filter((v) => !(v && typeof v === 'object' && (v.oculto || v.oculta))) : valor,
  ]));
}

router.get('/campanhas/:campanhaId/relatorios-mapa', async (req, res) => {
  const linhas = await db.all(
    'SELECT id, sessao_id, nome, dados, criado_em FROM relatorios_mapa WHERE campanha_id = ? ORDER BY id',
    req.campanhaId,
  );
  res.json(linhas.map((r) => {
    const dados = lerJson(r.dados);
    return { ...r, dados: ehMestre(req) ? dados : paraJogador(dados) };
  }));
});

router.get('/campanhas/:campanhaId/relatorios-mapa/:id/miniatura', async (req, res) => {
  const r = await db.get(
    'SELECT miniatura_mestre, miniatura_jogadores FROM relatorios_mapa WHERE id = ? AND campanha_id = ?',
    Number(req.params.id), req.campanhaId,
  );
  if (!r) return res.status(404).json({ erro: 'Relatório não encontrado' });
  res.json({ miniatura: ehMestre(req) ? r.miniatura_mestre : r.miniatura_jogadores });
});

router.post('/campanhas/:campanhaId/relatorios-mapa', soMestre, async (req, res) => {
  const { sessaoId, nome = '', miniaturaMestre = '', miniaturaJogadores = '', dados = {} } = req.body ?? {};
  const sessao = await db.get('SELECT id FROM sessoes WHERE id = ? AND campanha_id = ?', Number(sessaoId), req.campanhaId);
  if (!sessao) return res.status(400).json({ erro: 'Escolha a sessão do relatório' });
  if (!ehImagem(miniaturaMestre) || !ehImagem(miniaturaJogadores)) return res.status(400).json({ erro: 'Miniatura inválida' });
  const { lastInsertRowid } = await db.run(
    `INSERT INTO relatorios_mapa (campanha_id, sessao_id, nome, miniatura_mestre, miniatura_jogadores, dados)
     VALUES (?, ?, ?, ?, ?, ?)`,
    req.campanhaId, sessao.id, String(nome).slice(0, 120), miniaturaMestre, miniaturaJogadores, JSON.stringify(dados ?? {}),
  );
  await publicar(req.campanhaId, { tabela: 'sessoes', id: sessao.id, acao: 'mudou', origem: req.get('x-origem') ?? null });
  res.status(201).json({ id: Number(lastInsertRowid) });
});

router.delete('/campanhas/:campanhaId/relatorios-mapa/:id', soMestre, async (req, res) => {
  const { changes } = await db.run('DELETE FROM relatorios_mapa WHERE id = ? AND campanha_id = ?', Number(req.params.id), req.campanhaId);
  if (!changes) return res.status(404).json({ erro: 'Relatório não encontrado' });
  await publicar(req.campanhaId, { tabela: 'sessoes', id: null, acao: 'mudou', origem: req.get('x-origem') ?? null });
  res.status(204).end();
});

export default router;
