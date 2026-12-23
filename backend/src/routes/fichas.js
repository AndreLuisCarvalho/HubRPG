import { Router } from 'express';
import { ehImagemSegura } from '../imagens.js';
import { db } from '../db.js';
import { ehMestre, fichaBasica, fichaDaLuta, fichasEmCombate, dadosDeCombateDoJogador } from '../permissoes.js';
import { sincronizarKit } from './dadosDaConta.js';
import { versaoDaImagem } from '../db.js';
import { assinaturaDaFoto } from '../auth.js';
import { publicar } from '../tempoReal.js';

const router = Router({ caseSensitive: true });
const TIPOS = ['jogador', 'npc', 'monstro'];

/*
 * Fichas. dono_id = a conta do jogador que usa o agente (o mestre liga; o jogador que cria o
 * próprio agente já vira o dono).
 * O jogador vê: o próprio agente inteiro, os agentes dos outros só no básico (nome, foto, resumo)
 * e, só na arena, os números da luta de quem está num combate em andamento. Edita só o próprio agente
 * (e, na luta, só os recursos de quem está no combate). Cria um agente só.
 * Entrega: o mestre cria o agente (sem dono) e convida um jogador da campanha que ainda não tem agente;
 * o convite fica em dados.convite = { para: usuarioId, nome } e só o servidor mexe nele. O jogador aceita
 * (a ficha passa a ser dele, de vez) ou recusa.
 */

/*
 * A foto NÃO vem dentro da ficha: no lugar dela vai o link (/api/fotos/…, com a versão), que o
 * celular baixa uma vez e guarda em cache. Antes, cada aviso do combate trazia a lista inteira com
 * todas as fotos (~25 KB cada), e isso era ~85% do que trafegava numa sessão.
 */
const COLUNAS = `id, campanha_id, tipo, nome, dados, dono_id, criado_em, atualizado_em, imagem_versao,
  CASE WHEN imagem IS NULL OR imagem = '' THEN 0 ELSE 1 END AS tem_imagem`;

export const linkDaFoto = (id, versao) => (versao ? `/api/fotos/${id}?v=${versao}&a=${assinaturaDaFoto(id, versao)}` : '');

// O banco guarda "dados" como texto JSON; a API entrega como objeto (e a foto como link)
function formatar(ficha) {
  if (!ficha) return ficha;
  const { tem_imagem: temImagem, imagem_versao: versao, ...resto } = ficha;
  return { ...resto, imagem: temImagem ? linkDaFoto(ficha.id, versao) : '', dados: JSON.parse(ficha.dados || '{}') };
}

const buscarFicha = async (id) => formatar(await db.get(`SELECT ${COLUNAS} FROM fichas WHERE id = ?`, Number(id)));

/*
 * A foto que veio no pedido (criar / editar):
 *  - data URL → foto nova;   '' → sem foto;
 *  - um link de foto nosso (o site devolve o que recebeu, ou copia a ficha) → a foto daquela ficha;
 *  - outra coisa → não mexe.
 * Devolve { imagem, versao } ou null (não mexe).
 */
async function fotoDoPedido(imagem) {
  if (imagem === undefined || imagem === null) return null;
  const texto = String(imagem);
  if (texto === '') return { imagem: '', versao: null };
  if (ehImagemSegura(texto)) return { imagem: texto, versao: versaoDaImagem(texto) };
  const m = texto.match(/\/api\/fotos\/(\d+)\?v=(\w+)&a=([\w-]+)/);
  if (m && assinaturaDaFoto(m[1], m[2]) === m[3]) {
    const origem = await db.get('SELECT imagem, imagem_versao FROM fichas WHERE id = ?', Number(m[1]));
    if (origem) return { imagem: origem.imagem ?? '', versao: origem.imagem_versao };
  }
  return null;
}

/**
 * O que esta conta pode ver da ficha: 'tudo', 'basico' ou null (nada).
 * O jogador vê inteiro só o próprio agente. Os agentes dos outros: só o básico (um vislumbre).
 * A exceção é a arena (?combate=1): quem está num combate em andamento vem com os números da luta,
 * que as regras do combate precisam (PV, defesa…). Fora da arena, nem as ameaças da luta aparecem.
 */
function acesso(req, ficha, emCombate, naArena = false) {
  if (ehMestre(req) || ficha.dono_id === req.usuario.id) return 'tudo';
  if (naArena && emCombate.has(ficha.id)) return 'luta';
  if (ficha.tipo === 'jogador') return 'basico';
  return null;
}

// Listar fichas da campanha (opcional: ?tipo=npc)
router.get('/campanhas/:campanhaId/fichas', async (req, res) => {
  const campanhaId = req.campanhaId;
  const { tipo } = req.query;
  if (tipo && !TIPOS.includes(tipo)) {
    return res.status(400).json({ erro: `Tipo inválido. Use: ${TIPOS.join(', ')}` });
  }

  const fichas = (tipo
    ? await db.all(`SELECT ${COLUNAS} FROM fichas WHERE campanha_id = ? AND tipo = ? ORDER BY nome`, campanhaId, tipo)
    : await db.all(`SELECT ${COLUNAS} FROM fichas WHERE campanha_id = ? ORDER BY tipo, nome`, campanhaId)
  ).map(formatar);

  if (ehMestre(req)) return res.json(fichas);
  const naArena = req.query.combate === '1';
  const emCombate = naArena ? await fichasEmCombate(campanhaId) : new Set();
  res.json(fichas.flatMap((f) => {
    const a = acesso(req, f, emCombate, naArena);
    if (a === 'tudo') return [f];
    if (a === 'luta') return [fichaDaLuta(f)];
    if (a === 'basico') return [fichaBasica(f)];
    return [];
  }));
});

// Buscar uma ficha. ?combate=1: como a arena vê (a de quem está na luta vem com os números dela),
// para a arena recarregar só a ficha que mudou em vez da lista inteira
router.get('/fichas/:id', async (req, res) => {
  const ficha = await buscarFicha(req.params.id);
  if (!ficha) return res.status(404).json({ erro: 'Ficha não encontrada' });
  const naArena = req.query.combate === '1';
  const emCombate = naArena && !ehMestre(req) ? await fichasEmCombate(ficha.campanha_id) : new Set();
  const a = acesso(req, ficha, emCombate, naArena);
  if (!a) return res.status(403).json({ erro: 'Você não pode ver esta ficha' });
  if (a === 'luta') return res.json(fichaDaLuta(ficha));
  res.json(a === 'tudo' ? ficha : fichaBasica(ficha));
});

// Criar ficha (o jogador: só o próprio agente, um por campanha)
router.post('/campanhas/:campanhaId/fichas', async (req, res) => {
  const campanhaId = req.campanhaId;
  const { nome, tipo = 'jogador', imagem = '', dados = {} } = req.body ?? {};
  if (!nome) return res.status(400).json({ erro: 'O nome é obrigatório' });
  if (!TIPOS.includes(tipo)) return res.status(400).json({ erro: `Tipo inválido. Use: ${TIPOS.join(', ')}` });

  let donoId = null;
  if (ehMestre(req)) {
    donoId = req.body?.dono_id ?? null;
  } else {
    if (tipo !== 'jogador') return res.status(403).json({ erro: 'O jogador só cria o próprio agente' });
    const ja = await db.get("SELECT id FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id = ?", campanhaId, req.usuario.id);
    if (ja) return res.status(403).json({ erro: 'Você já tem um agente nesta campanha' });
    donoId = req.usuario.id;
  }

  const { convite: _convite, ...dadosSemConvite } = dados ?? {};
  const foto = (await fotoDoPedido(imagem)) ?? { imagem: '', versao: null };
  const resultado = await db.run(
    'INSERT INTO fichas (campanha_id, tipo, nome, imagem, imagem_versao, dados, dono_id) VALUES (?, ?, ?, ?, ?, ?, ?)',
    campanhaId, tipo, nome, foto.imagem, foto.versao, JSON.stringify(dadosSemConvite), donoId,
  );

  // O agente já nasce com o kit de dados da conta do dono
  if (tipo === 'jogador' && donoId) await sincronizarKit(Number(donoId));
  res.status(201).json(await buscarFicha(resultado.lastInsertRowid));
});

// Editar ficha: "dados" é mesclado, então dá para mandar só o que mudou
// (ex.: { "dados": { "atuais": { "pv": 12, "pe": 9, "san": 20 } } })
router.put('/fichas/:id', async (req, res) => {
  const atual = await buscarFicha(req.params.id);
  if (!atual) return res.status(404).json({ erro: 'Ficha não encontrada' });

  let corpo = req.body ?? {};
  if (!ehMestre(req)) {
    const proprio = atual.dono_id === req.usuario.id;
    // Ficha de outro na luta: só os valores atuais, com limites (permissoes.js)
    const daLuta = !proprio && (await fichasEmCombate(atual.campanha_id)).has(atual.id) ? dadosDeCombateDoJogador(corpo, atual) : null;
    if (!proprio && !daLuta) return res.status(403).json({ erro: 'Você só pode editar o seu agente' });
    if (daLuta) corpo = { dados: daLuta };
    // O jogador não troca o tipo nem o dono
    const { tipo: _tipo, dono_id: _dono, ...resto } = corpo;
    corpo = resto;
  }

  // O kit de dados de um agente com dono vem da conta dele (Dados): ninguém troca pela ficha
  if (atual.dono_id && corpo.dados?.dado !== undefined) {
    const { dado: _dado, ...semDado } = corpo.dados;
    corpo = { ...corpo, dados: semDado };
  }
  if (corpo.dados?.convite !== undefined) {
    const { convite: _convite, ...semConvite } = corpo.dados;
    corpo = { ...corpo, dados: semConvite };
  }
  if (corpo.nome !== undefined) {
    const nome = typeof corpo.nome === 'string' ? corpo.nome.trim().slice(0, 80) : '';
    if (!nome) return res.status(400).json({ erro: 'O nome não pode ficar vazio' });
    corpo = { ...corpo, nome };
  }
  const { imagem: imagemPedida, ...semImagem } = corpo;
  const ficha = {
    ...atual,
    ...semImagem,
    dados: { ...atual.dados, ...(corpo.dados ?? {}) },
  };
  if (!TIPOS.includes(ficha.tipo)) return res.status(400).json({ erro: `Tipo inválido. Use: ${TIPOS.join(', ')}` });

  await db.run(
    `UPDATE fichas
     SET tipo = ?, nome = ?, dados = ?, dono_id = ?, atualizado_em = CURRENT_TIMESTAMP
     WHERE id = ?`,
    ficha.tipo, ficha.nome, JSON.stringify(ficha.dados), ficha.dono_id ?? null, atual.id,
  );
  // A foto só muda se veio uma nova (ou "sem foto"); o link que o site devolve não mexe nela
  const foto = await fotoDoPedido(imagemPedida);
  if (foto) await db.run('UPDATE fichas SET imagem = ?, imagem_versao = ? WHERE id = ?', foto.imagem, foto.versao, atual.id);
  // Ganhou dono (ou virou agente): passa a usar o kit da conta dele
  if (ficha.dono_id && ficha.tipo === 'jogador' && (ficha.dono_id !== atual.dono_id || atual.tipo !== 'jogador')) {
    await sincronizarKit(Number(ficha.dono_id));
  }

  // Quem não é o mestre nem o dono (mexeu na luta) recebe só os números da luta, como na arena
  const salva = await buscarFicha(atual.id);
  res.json(ehMestre(req) || atual.dono_id === req.usuario.id ? salva : fichaDaLuta(salva));
});

/* ---------- Entregar o agente a um jogador (convite) ---------- */
const avisarFicha = (ficha) => publicar(ficha.campanha_id, { tabela: 'fichas', id: ficha.id, acao: 'mudou', origem: null });
const gravarDados = (id, dados) => db.run('UPDATE fichas SET dados = ?, atualizado_em = CURRENT_TIMESTAMP WHERE id = ?', JSON.stringify(dados), id);
const temAgente = (campanhaId, usuarioId) =>
  db.get("SELECT id FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id = ?", campanhaId, usuarioId);

// O mestre convida um jogador para ficar com este agente
router.post('/fichas/:id/convite', async (req, res) => {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre entrega agentes' });
  const ficha = await buscarFicha(req.params.id);
  if (!ficha) return res.status(404).json({ erro: 'Ficha não encontrada' });
  if (ficha.tipo !== 'jogador') return res.status(400).json({ erro: 'Só agentes podem ser entregues a um jogador' });
  if (ficha.dono_id) return res.status(409).json({ erro: 'Este agente já é de um jogador' });
  const usuarioId = Number(req.body?.usuarioId);
  const membro = await db.get(
    "SELECT u.id, u.nome FROM membros m JOIN usuarios u ON u.id = m.usuario_id WHERE m.campanha_id = ? AND m.usuario_id = ? AND m.papel = 'jogador'",
    ficha.campanha_id, usuarioId,
  );
  if (!membro) return res.status(400).json({ erro: 'Esse jogador não está na campanha' });
  if (await temAgente(ficha.campanha_id, membro.id)) return res.status(409).json({ erro: `${membro.nome} já tem um agente nesta campanha` });
  const dados = { ...ficha.dados, convite: { para: membro.id, nome: membro.nome } };
  await gravarDados(ficha.id, dados);
  await avisarFicha(ficha);
  res.json(await buscarFicha(ficha.id));
});

// O mestre desiste do convite
router.delete('/fichas/:id/convite', async (req, res) => {
  if (!ehMestre(req)) return res.status(403).json({ erro: 'Só o mestre cancela o convite' });
  const ficha = await buscarFicha(req.params.id);
  if (!ficha) return res.status(404).json({ erro: 'Ficha não encontrada' });
  const { convite: _convite, ...dados } = ficha.dados;
  await gravarDados(ficha.id, dados);
  await avisarFicha(ficha);
  res.json(await buscarFicha(ficha.id));
});

// Convites que esperam esta conta nesta campanha (só o que ela precisa para decidir)
router.get('/campanhas/:campanhaId/convites-ficha', async (req, res) => {
  const linhas = await db.all(
    `SELECT ${COLUNAS} FROM fichas WHERE campanha_id = ? AND tipo = 'jogador' AND dono_id IS NULL`, req.campanhaId,
  );
  res.json(linhas.map(formatar)
    .filter((f) => f.dados.convite?.para === req.usuario.id)
    .map((f) => ({ id: f.id, nome: f.nome, imagem: f.imagem, classe: f.dados.classe ?? '' })));
});

// O jogador aceita: o agente passa a ser dele, de vez
router.post('/fichas/:id/convite/aceitar', async (req, res) => {
  const ficha = await buscarFicha(req.params.id);
  if (!ficha || ficha.dados.convite?.para !== req.usuario.id || ficha.dono_id) {
    return res.status(404).json({ erro: 'Esse convite não existe mais' });
  }
  if (await temAgente(ficha.campanha_id, req.usuario.id)) return res.status(409).json({ erro: 'Você já tem um agente nesta campanha' });
  const { convite: _convite, ...dados } = ficha.dados;
  await gravarDados(ficha.id, dados);
  await db.run('UPDATE fichas SET dono_id = ? WHERE id = ?', req.usuario.id, ficha.id);
  await sincronizarKit(req.usuario.id);
  await avisarFicha(ficha);
  res.json(await buscarFicha(ficha.id));
});

// O jogador recusa: o agente continua com o mestre
router.post('/fichas/:id/convite/recusar', async (req, res) => {
  const ficha = await buscarFicha(req.params.id);
  if (!ficha || ficha.dados.convite?.para !== req.usuario.id || ficha.dono_id) {
    return res.status(404).json({ erro: 'Esse convite não existe mais' });
  }
  const { convite: _convite, ...dados } = ficha.dados;
  await gravarDados(ficha.id, dados);
  await avisarFicha(ficha);
  res.status(204).end();
});

// Excluir ficha: o mestre, qualquer uma; o jogador, só o próprio agente
router.delete('/fichas/:id', async (req, res) => {
  const id = Number(req.params.id);
  // No meio da luta o jogador não apaga: o combate ainda conta com a ficha
  if (!ehMestre(req) && (await fichasEmCombate(req.campanhaId)).has(id)) {
    return res.status(409).json({ erro: 'Seu agente está em um combate. Apague depois que ele terminar.' });
  }
  const resultado = ehMestre(req)
    ? await db.run('DELETE FROM fichas WHERE id = ?', id)
    : await db.run("DELETE FROM fichas WHERE id = ? AND tipo = 'jogador' AND dono_id = ?", id, req.usuario.id);
  if (resultado.changes === 0) {
    return ehMestre(req)
      ? res.status(404).json({ erro: 'Ficha não encontrada' })
      : res.status(403).json({ erro: 'Você só pode apagar o seu próprio agente' });
  }
  // O que era só dela vai junto
  await db.run('DELETE FROM parentes WHERE ficha_id = ?', id);
  await db.run('DELETE FROM imagens_dado WHERE ficha_id = ?', id);
  res.status(204).end();
});

export default router;
