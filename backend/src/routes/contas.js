import { Router } from 'express';
import { db } from '../db.js';
import { randomBytes, randomInt } from 'node:crypto';
import {
  chaveDoNome, CODIGO_ERROS_MAXIMO, contaDoCodigo, ehDoGoogle, ehDono, exigirDono, hashDaSenha, LIMITE, novaSessao,
  novoCodigo, validadeDoCodigo, vagasUsadas,
} from '../auth.js';
import { publicar } from '../tempoReal.js';
import { apagarCampanha, trocarCodigo } from './campanhas.js';
import { limparTentativas } from '../limite.js';

/*
 * Tela de Contas (só o dono do site): quem tem conta, em quais campanhas está, bloquear e
 * desbloquear (bloqueada não entra e libera a vaga) e tirar alguém de uma campanha.
 */
const router = Router({ caseSensitive: true });
router.use('/contas', exigirDono);

router.get('/contas', async (req, res) => {
  const contas = await db.all(`
    SELECT id, nome, email, foto, teste, bloqueado, aprovado, criado_em, ultimo_acesso, google_sub, pedido_senha,
      CASE WHEN senha <> '' THEN 1 ELSE 0 END AS tem_senha,
      CASE WHEN codigo_acesso <> '' THEN 1 ELSE 0 END AS tem_codigo, codigo_nome, codigo_vence, codigo_erros
    FROM usuarios
    ORDER BY teste, aprovado, pedido_senha IS NULL, bloqueado, nome
  `);
  const participacoes = await db.all(`
    SELECT m.usuario_id, m.papel, c.id, c.nome
    FROM membros m JOIN campanhas c ON c.id = m.campanha_id
    ORDER BY m.papel = 'jogador', c.nome
  `);
  res.json({
    limite: LIMITE,
    usadas: await vagasUsadas(),
    contas: contas.map(({ google_sub: sub, tem_senha: temSenha, tem_codigo: temCodigo, codigo_nome: nomeDoCodigo, codigo_vence: vence, codigo_erros: erros, ...u }) => ({
      ...u,
      codigo: temCodigo ? { nome: nomeDoCodigo, vence, travado: erros >= CODIGO_ERROS_MAXIMO } : null,
      dono: ehDono({ ...u, google_sub: sub }),
      // Como a conta entra: 'google', 'senha' (e-mail e senha) ou os dois
      entra: [!u.teste && ehDoGoogle(sub) && 'Google', temSenha && 'senha', temCodigo && 'código'].filter(Boolean).join(' e '),
      campanhas: participacoes
        .filter((p) => p.usuario_id === u.id)
        .map(({ id, nome, papel }) => ({ id, nome, papel })),
    })),
  });
});

async function buscarConta(req, res) {
  const conta = await db.get('SELECT id, nome, email, teste, bloqueado, google_sub FROM usuarios WHERE id = ?', Number(req.params.id));
  if (!conta) res.status(404).json({ erro: 'Conta não encontrada' });
  return conta;
}

// Bloquear: sai de todas as campanhas. Os agentes ficam com o mestre e continuam ligados à conta:
// desbloqueada, ela volta a vê-los quando entrar de novo na campanha
router.post('/contas/:id/bloquear', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  if (conta.id === req.usuario.id || ehDono(conta)) return res.status(400).json({ erro: 'Você não pode bloquear a própria conta' });
  const mestreDe = await db.all(`
    SELECT c.nome FROM membros m JOIN campanhas c ON c.id = m.campanha_id
    WHERE m.usuario_id = ? AND m.papel = 'mestre'
  `, conta.id);
  if (mestreDe.length) {
    return res.status(400).json({
      erro: `${conta.nome} é mestre de ${mestreDe.map((c) => c.nome).join(', ')}. Apague essas campanhas antes de bloquear.`,
    });
  }
  await db.lote([
    ['DELETE FROM membros WHERE usuario_id = ?', conta.id],
    ['UPDATE usuarios SET bloqueado = 1 WHERE id = ?', conta.id],
  ]);
  res.status(204).end();
});

// Aprovar uma conta nova: ela passa a poder entrar
router.post('/contas/:id/aprovar', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  await db.run('UPDATE usuarios SET aprovado = 1 WHERE id = ?', conta.id);
  res.status(204).end();
});

// Remover: apaga a conta, os agentes que eram dela e tudo que prendia a ela. Libera a vaga; se a pessoa
// voltar, é uma conta nova e espera aprovação. Quem é mestre de campanha não sai antes de apagá-las.
router.delete('/contas/:id', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  if (conta.id === req.usuario.id || ehDono(conta)) return res.status(400).json({ erro: 'Você não pode remover a própria conta' });
  const mestreDe = await db.all(`
    SELECT c.nome FROM membros m JOIN campanhas c ON c.id = m.campanha_id
    WHERE m.usuario_id = ? AND m.papel = 'mestre'
  `, conta.id);
  if (mestreDe.length) {
    return res.status(400).json({
      erro: `${conta.nome} é mestre de ${mestreDe.map((c) => c.nome).join(', ')}. Apague essas campanhas antes de remover.`,
    });
  }
  const donas = 'SELECT id FROM fichas WHERE dono_id = ?';
  await db.lote([
    [`DELETE FROM imagens_dado WHERE ficha_id IN (${donas}) OR usuario_id = ?`, conta.id, conta.id],
    [`DELETE FROM parentes WHERE ficha_id IN (${donas})`, conta.id],
    ['DELETE FROM fichas WHERE dono_id = ?', conta.id],
    ['DELETE FROM pistas_do_grupo WHERE usuario_id = ?', conta.id],
    ['DELETE FROM membros WHERE usuario_id = ?', conta.id],
    ['DELETE FROM usuarios WHERE id = ?', conta.id],
  ]);
  res.status(204).end();
});

router.post('/contas/:id/desbloquear', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  if (!conta.bloqueado) return res.status(204).end();
  if (!conta.teste && await vagasUsadas() >= LIMITE) {
    return res.status(400).json({ erro: `As ${LIMITE} vagas estão ocupadas. Bloqueie outra conta antes.` });
  }
  await db.run('UPDATE usuarios SET bloqueado = 0 WHERE id = ?', conta.id);
  res.status(204).end();
});

/*
 * Código de acesso (só o dono): para uma conta nova (POST /contas/codigo) ou para uma que já existe
 * (POST /contas/:id/codigo), sem perder nada. O código só aparece nesta resposta: no banco fica o hash.
 */
async function darCodigo(res, { id, nome }) {
  const n = String(nome ?? '').trim().replace(/\s+/g, ' ').slice(0, 40);
  if (chaveDoNome(n).length < 2) return res.status(400).json({ erro: 'Digite o nome que a pessoa vai usar para entrar' });
  const outro = await contaDoCodigo(n);
  if (outro && outro.id !== id) return res.status(409).json({ erro: `Já existe um código para o nome "${outro.codigo_nome}"` });
  if (!id) {
    if (await vagasUsadas() >= LIMITE) return res.status(400).json({ erro: `As ${LIMITE} vagas estão ocupadas. Remova uma conta antes.` });
    ({ lastInsertRowid: id } = await db.run(
      'INSERT INTO usuarios (google_sub, nome, nome_proprio, aprovado) VALUES (?, ?, 1, 1)', `codigo:${randomBytes(12).toString('hex')}`, n,
    ));
  }
  const codigo = novoCodigo();
  const vence = validadeDoCodigo();
  // Código novo: a série sobe e quem entrou com o anterior cai
  await db.run(
    'UPDATE usuarios SET aprovado = 1, codigo_acesso = ?, codigo_nome = ?, codigo_vence = ?, codigo_serie = codigo_serie + 1, codigo_erros = 0 WHERE id = ?',
    hashDaSenha(codigo), n, vence, id,
  );
  await limparTentativas(`codigo:${chaveDoNome(n)}`);
  res.status(201).json({ id, nome: n, codigo, vence });
}

router.post('/contas/codigo', (req, res) => darCodigo(res, { nome: req.body?.nome }));

router.post('/contas/:id/codigo', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  // 6 números não protegem a conta que manda no site
  if (conta.id === req.usuario.id || ehDono(conta)) return res.status(400).json({ erro: 'A conta do dono não usa código' });
  if (conta.teste) return res.status(400).json({ erro: 'Conta de teste não usa código' });
  const atual = await db.get('SELECT codigo_nome, bloqueado FROM usuarios WHERE id = ?', conta.id);
  if (atual.bloqueado) return res.status(400).json({ erro: 'Desbloqueie a conta antes de gerar o código' });
  // Código novo mantém o nome que a pessoa já usa para entrar, mesmo que ela troque o apelido
  await darCodigo(res, { id: conta.id, nome: req.body?.nome || atual.codigo_nome || conta.nome });
});

// Mais 30 dias no mesmo código (também destrava)
router.post('/contas/:id/codigo/renovar', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  const { codigo_nome: nome, codigo_acesso: hash } = await db.get('SELECT codigo_nome, codigo_acesso FROM usuarios WHERE id = ?', conta.id);
  if (!hash) return res.status(400).json({ erro: 'Esta conta não tem código' });
  const vence = validadeDoCodigo();
  await db.run('UPDATE usuarios SET codigo_vence = ?, codigo_erros = 0 WHERE id = ?', vence, conta.id);
  await limparTentativas(`codigo:${chaveDoNome(nome)}`);
  res.json({ vence });
});

router.delete('/contas/:id/codigo', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  await db.run(
    "UPDATE usuarios SET codigo_acesso = '', codigo_nome = '', codigo_vence = 0, codigo_erros = 0, codigo_serie = codigo_serie + 1 WHERE id = ?",
    conta.id,
  );
  res.status(204).end();
});

/*
 * Senha esquecida (não há envio de e-mail): o dono gera uma senha provisória e passa para a pessoa,
 * que troca em Minha conta. Só para contas que entram com e-mail e senha.
 */
router.post('/contas/:id/senha', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  const comSenha = await db.get("SELECT 1 AS sim FROM usuarios WHERE id = ? AND senha <> ''", conta.id);
  if (conta.teste || !comSenha) return res.status(400).json({ erro: 'Esta conta não entra com senha' });
  // Sem letras que se confundem (0/O, 1/l/I)
  const letras = 'abcdefghjkmnpqrstuvwxyz23456789';
  const provisoria = Array.from({ length: 10 }, () => letras[randomInt(letras.length)]).join('');
  // A senha nova atende o pedido (se havia)
  await db.run('UPDATE usuarios SET senha = ?, pedido_senha = NULL WHERE id = ?', hashDaSenha(provisoria), conta.id);
  // Senha redefinida derruba quem já estava logado nessa conta (se for a própria, esta aba continua)
  const token = await novaSessao(conta.id);
  if (conta.id === req.usuario.id) res.set('X-Token-Novo', token);
  // Quem errou demais já pode entrar com a senha provisória
  await limparTentativas(`login:${String(conta.email).toLowerCase()}`);
  res.json({ senha: provisoria });
});

/*
 * Todas as campanhas do site (o dono vê e pode excluir qualquer uma, mesmo sem participar):
 * nome, sistema, quem é o mestre e quantos jogadores.
 */
router.get('/contas/campanhas', async (req, res) => {
  res.json(await db.all(`
    SELECT c.id, c.nome, c.sistema, c.status, c.cor,
      (SELECT u.nome FROM membros m JOIN usuarios u ON u.id = m.usuario_id
        WHERE m.campanha_id = c.id AND m.papel = 'mestre' LIMIT 1) AS mestre,
      (SELECT COUNT(*) FROM membros m WHERE m.campanha_id = c.id AND m.papel = 'jogador') AS jogadores,
      (SELECT COUNT(*) FROM fichas f WHERE f.campanha_id = c.id AND f.tipo = 'jogador') AS agentes,
      (SELECT COUNT(*) FROM fichas f WHERE f.campanha_id = c.id AND f.tipo = 'npc') AS npcs,
      (SELECT COUNT(*) FROM fichas f WHERE f.campanha_id = c.id AND f.tipo = 'monstro') AS monstros
    FROM campanhas c
    ORDER BY c.nome
  `));
});

// Excluir qualquer campanha (quem estiver nela volta para o menu pelo tempo real)
router.delete('/contas/campanhas/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!(await db.get('SELECT id FROM campanhas WHERE id = ?', id))) return res.status(404).json({ erro: 'Campanha não encontrada' });
  await apagarCampanha(id);
  await publicar(id, { tabela: 'campanhas', id, acao: 'apagou', origem: req.get('x-origem') ?? null });
  res.status(204).end();
});

// Tirar de uma campanha (só jogador; o agente fica na campanha, com o mestre)
router.delete('/contas/:id/campanhas/:campanhaId', async (req, res) => {
  const conta = await buscarConta(req, res);
  if (!conta) return;
  const campanhaId = Number(req.params.campanhaId);
  const membro = await db.get('SELECT papel FROM membros WHERE campanha_id = ? AND usuario_id = ?', campanhaId, conta.id);
  if (!membro) return res.status(404).json({ erro: 'Não participa desta campanha' });
  if (membro.papel === 'mestre') return res.status(400).json({ erro: 'O mestre não sai da própria campanha' });
  await db.run('DELETE FROM membros WHERE campanha_id = ? AND usuario_id = ?', campanhaId, conta.id);
  await trocarCodigo(campanhaId);
  res.status(204).end();
});

export default router;
