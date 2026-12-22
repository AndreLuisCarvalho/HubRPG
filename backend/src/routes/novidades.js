import { Router } from 'express';
import { db } from '../db.js';

/* O painel "Novidades" da página das campanhas: só o que é das campanhas da própria conta. */
const router = Router({ caseSensitive: true });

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
  res.json({ sessoes, avisos });
});

export default router;
