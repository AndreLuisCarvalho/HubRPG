import { Router } from 'express';
import { db } from '../db.js';
import {
  CAMPOS_DA_CONTA, ehDoGoogle, hashDaSenha, novaSessao, paraOSite, problemaNaSenha, senhaConfere,
} from '../auth.js';

/*
 * Minha conta (a própria conta logada): apelido, foto, senha e preferências.
 * - Apelido / foto: escolhidos pela pessoa, o login do Google não passa mais por cima. Vazio volta
 *   para o do Google (contas do Google).
 * - Senha: quem já tem confirma a atual; conta do Google sem senha pode criar uma (aí entra também
 *   com e-mail e senha).
 * - Preferências: um objeto { chave: valor } que o site lê e grava (visão, seções recolhidas…),
 *   para valer em qualquer aparelho.
 */
const router = Router({ caseSensitive: true });
const FOTO_MAXIMA = 200_000;     // caracteres do data URL (o site manda reduzida, ~20 KB)
const PREFERENCIAS_MAXIMO = 20_000;

const minhaConta = async (id) => paraOSite(await db.get(`SELECT ${CAMPOS_DA_CONTA} FROM usuarios WHERE id = ?`, id));
const lerJson = (t) => {
  try { const v = JSON.parse(t || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};

router.put('/conta/perfil', async (req, res) => {
  const conta = await db.get('SELECT google_sub, google_nome, google_foto, teste FROM usuarios WHERE id = ?', req.usuario.id);
  const doGoogle = !conta.teste && ehDoGoogle(conta.google_sub);
  const { nome, foto } = req.body ?? {};

  if (nome !== undefined) {
    const n = String(nome).trim().slice(0, 40);
    if (n) {
      await db.run('UPDATE usuarios SET nome = ?, nome_proprio = 1 WHERE id = ?', n, req.usuario.id);
    } else if (doGoogle) {
      await db.run('UPDATE usuarios SET nome = google_nome, nome_proprio = 0 WHERE id = ?', req.usuario.id);
    } else {
      return res.status(400).json({ erro: 'Digite um nome' });
    }
  }

  if (foto !== undefined) {
    const f = String(foto);
    if (f) {
      if (!/^data:image\/(png|jpe?g|webp);/i.test(f)) return res.status(400).json({ erro: 'Envie uma imagem (PNG, JPG ou WEBP)' });
      if (f.length > FOTO_MAXIMA) return res.status(400).json({ erro: 'Foto grande demais' });
      await db.run('UPDATE usuarios SET foto = ?, foto_propria = 1 WHERE id = ?', f, req.usuario.id);
    } else {
      // Sem foto própria: a do Google (ou nenhuma, nas contas de e-mail)
      await db.run("UPDATE usuarios SET foto = COALESCE(google_foto, ''), foto_propria = 0 WHERE id = ?", req.usuario.id);
    }
  }

  // Sem isto a tela esqueceria que esta sessão é por código
  const { porCodigo } = req.usuario;
  res.json({ usuario: { ...await minhaConta(req.usuario.id), ...(porCodigo !== undefined && { porCodigo }) } });
});

router.put('/conta/senha', async (req, res) => {
  const { atual, nova } = req.body ?? {};
  const conta = await db.get('SELECT senha, teste, google_sub FROM usuarios WHERE id = ?', req.usuario.id);
  // Quem entrou com código não cria nem troca senha (seria um acesso que não vence)
  if (req.usuario.porCodigo !== undefined || String(conta.google_sub).startsWith('codigo:')) {
    return res.status(400).json({ erro: 'Entrando com código não dá para mexer na senha' });
  }
  if (conta.teste) return res.status(400).json({ erro: 'Conta de teste não tem senha' });
  if (conta.senha && !senhaConfere(atual, conta.senha)) return res.status(400).json({ erro: 'A senha atual está errada' });
  const problema = problemaNaSenha(nova);
  if (problema) return res.status(400).json({ erro: problema });
  await db.run('UPDATE usuarios SET senha = ? WHERE id = ?', hashDaSenha(nova), req.usuario.id);
  // Senha nova derruba os outros aparelhos (e quem tiver um token roubado); esta aba recebe um token novo
  res.set('X-Token-Novo', await novaSessao(req.usuario.id));
  res.json({ usuario: await minhaConta(req.usuario.id) });
});

// Sair de todos os aparelhos: os tokens antigos deixam de valer; esta aba continua, com um token novo
router.post('/conta/sair-de-todos', async (req, res) => {
  res.set('X-Token-Novo', await novaSessao(req.usuario.id, req.usuario.porCodigo ?? null));
  res.status(204).end();
});

// Mescla as mudanças ({ chave: valor }; null apaga a chave)
router.put('/conta/preferencias', async (req, res) => {
  const mudancas = req.body?.mudancas;
  if (!mudancas || typeof mudancas !== 'object' || Array.isArray(mudancas)) return res.status(400).json({ erro: 'Envie as mudanças' });
  const atual = lerJson((await db.get('SELECT preferencias FROM usuarios WHERE id = ?', req.usuario.id))?.preferencias);
  for (const [chave, valor] of Object.entries(mudancas)) {
    if (chave.length > 80) continue;
    if (valor === null) delete atual[chave];
    else atual[chave] = valor;
  }
  const texto = JSON.stringify(atual);
  if (texto.length > PREFERENCIAS_MAXIMO) return res.status(400).json({ erro: 'Preferências demais' });
  await db.run('UPDATE usuarios SET preferencias = ? WHERE id = ?', texto, req.usuario.id);
  res.status(204).end();
});

export default router;
