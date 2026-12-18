import { Router } from 'express';
import { db } from '../db.js';
import { exigirDono } from '../auth.js';
import { uriDoYoutube } from './musica.js';

/*
 * Música ambiente do site: uma "fita fixa" que toca desde a tela de escolher a campanha, escolhida pelo dono.
 * Fica na tabela "central" (chave "ambiente") como { uri, nome }. Cada aparelho toca no próprio player do YouTube
 * e quem quiser para a música só no seu aparelho; aqui só se guarda qual é a fita.
 */
const router = Router({ caseSensitive: true });

const CHAVE = 'ambiente';
const VAZIO = { uri: null, nome: '' };

async function ler() {
  const l = await db.get('SELECT valor FROM central WHERE chave = ?', CHAVE);
  if (!l) return VAZIO;
  try {
    const v = JSON.parse(l.valor);
    return typeof v.uri === 'string' ? { uri: v.uri, nome: String(v.nome ?? '') } : VAZIO;
  } catch { return VAZIO; }
}

// Qualquer conta logada vê qual é a fita
router.get('/ambiente', async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await ler());
});

// Só o dono troca (link vazio tira a fita)
router.put('/ambiente', exigirDono, async (req, res) => {
  const link = String(req.body?.link ?? '').trim();
  let novo = VAZIO;
  if (link) {
    const uri = uriDoYoutube(link);
    if (!uri) return res.status(400).json({ erro: 'Use um link de vídeo ou playlist do YouTube' });
    novo = { uri, nome: String(req.body?.nome ?? '').trim().slice(0, 60) || 'Música ambiente' };
  }
  await db.run(
    `INSERT INTO central (chave, valor) VALUES (?, ?)
     ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor`,
    CHAVE, JSON.stringify(novo),
  );
  res.json(novo);
});

export default router;
