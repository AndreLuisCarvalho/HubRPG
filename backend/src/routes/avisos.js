import { Router } from 'express';
import { criarRotasDeItens } from './itensDaCampanha.js';

/* Avisos do mestre: recados curtos para a mesa. O mestre escreve na Visão geral; todos da campanha
   leem pelo painel Novidades (GET /novidades), por 30 dias. */
const LIMITE = 300;
const router = Router({ caseSensitive: true });

function limparTexto(req, res, next) {
  if (req.method === 'PUT' && req.body?.texto === undefined) return next();
  const texto = typeof req.body?.texto === 'string' ? req.body.texto.trim() : '';
  if (!texto) return res.status(400).json({ erro: 'Escreva o aviso' });
  if (texto.length > LIMITE) return res.status(400).json({ erro: `O aviso vai até ${LIMITE} letras` });
  req.body.texto = texto;
  next();
}
router.post('/campanhas/:campanhaId/avisos', limparTexto);
router.put('/avisos/:id', limparTexto);
router.use(criarRotasDeItens({ tabela: 'avisos', campos: { texto: '' }, obrigatorio: 'texto', ordem: 'id DESC' }));

export default router;
