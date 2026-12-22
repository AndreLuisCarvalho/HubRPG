import { Router } from 'express';
import { db } from '../db.js';
import { exigirDono } from '../auth.js';

/* Atualizações do site: textos curtos que só o dono publica. Todas as contas leem pelo painel
   Novidades (GET /novidades), por 30 dias. */
const LIMITE = 300;
const router = Router({ caseSensitive: true });

router.get('/atualizacoes', exigirDono, async (req, res) => {
  res.json(await db.all('SELECT id, texto, criado_em FROM atualizacoes ORDER BY id DESC'));
});

router.post('/atualizacoes', exigirDono, async (req, res) => {
  const texto = typeof req.body?.texto === 'string' ? req.body.texto.trim() : '';
  if (!texto) return res.status(400).json({ erro: 'Escreva a atualização' });
  if (texto.length > LIMITE) return res.status(400).json({ erro: `A atualização vai até ${LIMITE} letras` });
  const { lastInsertRowid } = await db.run('INSERT INTO atualizacoes (texto) VALUES (?)', texto);
  res.status(201).json(await db.get('SELECT id, texto, criado_em FROM atualizacoes WHERE id = ?', lastInsertRowid));
});

router.delete('/atualizacoes/:id', exigirDono, async (req, res) => {
  const { changes } = await db.run('DELETE FROM atualizacoes WHERE id = ?', Number(req.params.id));
  if (!changes) return res.status(404).json({ erro: 'Não encontrado' });
  res.status(204).end();
});

export default router;
