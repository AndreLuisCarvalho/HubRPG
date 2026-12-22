import { Router } from 'express';
import { ehImagemSegura } from '../imagens.js';
import { codigoLivre, db, gerarEndereco, versaoDaImagem } from '../db.js';
import { publicar } from '../tempoReal.js';
import { assinaturaDaCapa, exigirMestre, normalizarCodigo, papelNa } from '../auth.js';

const router = Router({ caseSensitive: true });

/*
 * Campanhas da conta logada. O acesso a /campanhas/:id/… já passou pelo exigirCampanha (server.js):
 * aqui req.papel é 'mestre' ou 'jogador'. O código de entrada só vai para o mestre.
 */
// Enquadramento: no banco em texto (JSON); na API como objeto { banner?: { x, y, z }, fundo?: { x, y, z } }
function lerEnquadre(texto) {
  try {
    const e = JSON.parse(texto || '{}');
    return e && typeof e === 'object' ? e : {};
  } catch {
    return {};
  }
}

// Só guarda x, y (0–100, em %) e z (zoom, 1–4) do banner e do fundo
function limparEnquadre(e) {
  const limitar = (v, min, max, padrao) => (Number.isFinite(Number(v)) ? Math.min(max, Math.max(min, Number(v))) : padrao);
  const um = (q) => q && typeof q === 'object' && {
    x: limitar(q.x, 0, 100, 50), y: limitar(q.y, 0, 100, 50), z: limitar(q.z, 1, 4, 1),
  };
  const limpo = {};
  for (const chave of ['banner', 'fundo']) if (um(e?.[chave])) limpo[chave] = um(e[chave]);
  return JSON.stringify(limpo);
}

/*
 * Banner (imagem) e fundo do menu (mapa) NÃO vêm dentro da campanha: vem o link de cada um
 * (/api/capas/:id/banner|fundo?v=…&a=…), que o celular baixa uma vez e guarda em cache. Antes, a
 * lista do menu trazia o fundo (até ~4 MB num GIF) de TODAS as campanhas a cada vez que se abria.
 */
const COLUNAS = `c.id, c.nome, c.sistema, c.sistema_id, c.descricao, c.cor, c.status, c.tema, c.enquadre, c.codigo, c.endereco,
  c.criado_em, c.foco_mapa, c.imagem_versao, c.mapa_versao, c.regras_medo,
  CASE WHEN c.imagem IS NULL OR c.imagem = '' THEN 0 ELSE 1 END AS tem_banner,
  CASE WHEN c.mapa IS NULL OR c.mapa = '' THEN 0 ELSE 1 END AS tem_mapa`;

const linkDaCapa = (id, qual, versao) => (versao ? `/api/capas/${id}/${qual}?v=${versao}&a=${assinaturaDaCapa(id, qual, versao)}` : '');

function paraOSite({ codigo, tem_banner: temBanner, tem_mapa: temMapa, imagem_versao: vBanner, mapa_versao: vMapa, ...c }) {
  return {
    ...c,
    imagem: temBanner ? linkDaCapa(c.id, 'banner', vBanner) : '',
    mapa: temMapa ? linkDaCapa(c.id, 'fundo', vMapa) : '',
    tem_fundo: Boolean(temMapa),
    enquadre: lerEnquadre(c.enquadre),
    // Sobrevivendo ao Horror: com SAN 0, efeitos de medo no lugar do "enlouquecendo"
    regras_medo: Boolean(c.regras_medo),
    ...(c.papel === 'mestre' && { codigo }),
  };
}

async function buscarCampanha(id, papel) {
  const campanha = await db.get(`SELECT ${COLUNAS} FROM campanhas c WHERE c.id = ?`, Number(id));
  return campanha ? paraOSite({ ...campanha, papel }) : null;
}

/** Banner ou fundo que veio no pedido: data URL → novo; '' → tirar; o link que o site devolve → não mexe */
function imagemDoPedido(valor) {
  if (valor === undefined || valor === null) return null;
  const texto = String(valor);
  if (texto === '') return { imagem: '', versao: null };
  if (ehImagemSegura(texto)) return { imagem: texto, versao: versaoDaImagem(texto) };
  return null;
}

// Listar as campanhas em que a conta participa, com o papel e um resumo
router.get('/', async (req, res) => {
  const campanhas = await db.all(`
    SELECT ${COLUNAS}, m.papel,
      (SELECT MAX(numero) FROM sessoes WHERE campanha_id = c.id) AS ultima_sessao,
      (SELECT COUNT(*) FROM fichas WHERE campanha_id = c.id AND tipo = 'jogador') AS total_personagens
    FROM campanhas c
    JOIN membros m ON m.campanha_id = c.id AND m.usuario_id = ?
    ORDER BY c.id
  `, req.usuario.id);
  res.json(campanhas.map(paraOSite));
});

// Entrar numa campanha como jogador, pelo código
router.post('/entrar', async (req, res) => {
  const codigo = normalizarCodigo(req.body?.codigo);
  if (!codigo) return res.status(400).json({ erro: 'O código tem 6 letras/números, como K7Q-2MX' });
  const campanha = await db.get('SELECT id FROM campanhas WHERE codigo = ?', codigo);
  if (!campanha) return res.status(404).json({ erro: 'Nenhuma campanha com esse código' });
  await db.run(
    "INSERT OR IGNORE INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')",
    campanha.id, req.usuario.id,
  );
  const membro = await db.get('SELECT papel FROM membros WHERE campanha_id = ? AND usuario_id = ?', campanha.id, req.usuario.id);
  res.json(await buscarCampanha(campanha.id, membro.papel));
});

/*
 * A campanha pelo endereço da URL (/campanha/<md5>): só o endereço exato abre, e só para quem
 * participa. (O resto da API continua pelo id, que vem junto na resposta.)
 */
router.get('/endereco/:endereco', async (req, res) => {
  const endereco = String(req.params.endereco ?? '').toLowerCase();
  const linha = /^[0-9a-f]{32}$/.test(endereco) && await db.get('SELECT id FROM campanhas WHERE endereco = ?', endereco);
  const papel = linha && await papelNa(linha.id, req.usuario.id);
  if (!papel) return res.status(404).json({ erro: 'Campanha não encontrada' });
  res.json(await buscarCampanha(linha.id, papel));
});

router.get('/:id', async (req, res) => {
  const campanha = await buscarCampanha(req.params.id, req.papel);
  if (!campanha) return res.status(404).json({ erro: 'Campanha não encontrada' });
  res.json(campanha);
});

// Fundo da campanha no menu (imagem ou GIF em data URL; '' = sem fundo)
router.get('/:id/fundo', async (req, res) => {
  const linha = await db.get('SELECT mapa FROM campanhas WHERE id = ?', Number(req.params.id));
  if (!linha) return res.status(404).json({ erro: 'Campanha não encontrada' });
  res.json({ fundo: linha.mapa ?? '' });
});

// Criar: quem cria vira o mestre, e a campanha já nasce com o código
// sistema    = nome exibido na tela ("Ordem Paranormal")
// sistema_id = identificador usado pelo código ("ordem-paranormal")
router.post('/', async (req, res) => {
  const {
    nome, sistema = '', sistema_id = '', descricao = '', imagem = '', mapa = '',
    cor = '#8b5cf6', tema = 'padrao', enquadre = {},
  } = req.body ?? {};
  if (!nome?.trim()) return res.status(400).json({ erro: 'O nome é obrigatório' });

  const banner = imagemDoPedido(imagem) ?? { imagem: '', versao: null };
  const fundo = imagemDoPedido(mapa) ?? { imagem: '', versao: null };
  const resultado = await db.run(
    `INSERT INTO campanhas (nome, sistema, sistema_id, descricao, imagem, imagem_versao, mapa, mapa_versao, cor, tema, enquadre, codigo)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    nome.trim(), sistema, sistema_id, descricao, banner.imagem, banner.versao, fundo.imagem, fundo.versao,
    cor, tema, limparEnquadre(enquadre), await codigoLivre(),
  );
  const id = resultado.lastInsertRowid;
  await db.run('UPDATE campanhas SET endereco = ? WHERE id = ?', gerarEndereco(id, nome.trim()), id);
  await db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'mestre')", id, req.usuario.id);
  res.status(201).json(await buscarCampanha(id, 'mestre'));
});

router.put('/:id', exigirMestre, async (req, res) => {
  const atual = await db.get('SELECT * FROM campanhas WHERE id = ?', Number(req.params.id));
  if (!atual) return res.status(404).json({ erro: 'Campanha não encontrada' });

  const { imagem, mapa, ...resto } = req.body ?? {};
  const c = { ...atual, ...resto };
  const enquadre = req.body?.enquadre !== undefined ? limparEnquadre(req.body.enquadre) : atual.enquadre;
  // Banner e fundo só mudam se veio um novo (ou "tirar"); o link que o site devolve não mexe neles
  const banner = imagemDoPedido(imagem) ?? { imagem: atual.imagem, versao: atual.imagem_versao };
  const fundo = imagemDoPedido(mapa) ?? { imagem: atual.mapa, versao: atual.mapa_versao };
  await db.run(
    `UPDATE campanhas
     SET nome = ?, sistema = ?, sistema_id = ?, descricao = ?, imagem = ?, imagem_versao = ?, mapa = ?, mapa_versao = ?,
         cor = ?, status = ?, tema = ?, enquadre = ?, regras_medo = ?
     WHERE id = ?`,
    c.nome, c.sistema, c.sistema_id, c.descricao, banner.imagem, banner.versao, fundo.imagem, fundo.versao,
    c.cor, c.status, c.tema, enquadre, c.regras_medo ? 1 : 0, atual.id,
  );

  res.json(await buscarCampanha(atual.id, 'mestre'));
});


// Quem participa da campanha
router.get('/:id/membros', async (req, res) => {
  res.json(await db.all(`
    SELECT u.id, u.nome, u.foto, m.papel, m.criado_em, m.descricao
    FROM membros m JOIN usuarios u ON u.id = m.usuario_id
    WHERE m.campanha_id = ?
    ORDER BY m.papel = 'jogador', u.nome
  `, Number(req.params.id)));
});

// Cada um escreve a própria descrição curta (o perfil da mesa); foto e nome vêm da conta
router.put('/:id/membros/eu', async (req, res) => {
  const descricao = String(req.body?.descricao ?? '').trim().slice(0, 200);
  await db.run('UPDATE membros SET descricao = ? WHERE campanha_id = ? AND usuario_id = ?', descricao, Number(req.params.id), req.usuario.id);
  res.json({ descricao });
});

// Tirar um jogador (o mestre tira qualquer jogador; o jogador pode sair sozinho)
router.delete('/:id/membros/:usuarioId', async (req, res) => {
  const usuarioId = Number(req.params.usuarioId);
  const proprio = usuarioId === req.usuario.id;
  if (!proprio && req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre pode tirar jogadores' });
  const alvo = await db.get('SELECT papel FROM membros WHERE campanha_id = ? AND usuario_id = ?', Number(req.params.id), usuarioId);
  if (!alvo) return res.status(404).json({ erro: 'Não participa da campanha' });
  if (alvo.papel === 'mestre') return res.status(400).json({ erro: 'O mestre não pode sair da própria campanha' });
  await db.run('DELETE FROM membros WHERE campanha_id = ? AND usuario_id = ?', Number(req.params.id), usuarioId);
  if (proprio) return res.status(204).end();
  // Removido pelo mestre: o código muda, para não voltar com o antigo
  res.json({ codigo: await trocarCodigo(Number(req.params.id)) });
});

export async function trocarCodigo(campanhaId) {
  const codigo = await codigoLivre();
  await db.run('UPDATE campanhas SET codigo = ? WHERE id = ?', codigo, campanhaId);
  return codigo;
}

// Sessão ao vivo: o mestre inicia (as outras param, só uma por vez) ou encerra. Os jogadores
// recebem o aviso pelo tempo real (a tabela 'sessoes' muda).
router.post('/:id/sessoes/:sid/ao-vivo', exigirMestre, async (req, res) => {
  const campanhaId = Number(req.params.id);
  const sessao = await db.get('SELECT id FROM sessoes WHERE id = ? AND campanha_id = ?', Number(req.params.sid), campanhaId);
  if (!sessao) return res.status(404).json({ erro: 'Sessão não encontrada' });
  const ligar = req.body?.ligar !== false;
  if (ligar) await db.run('UPDATE sessoes SET ao_vivo = 0 WHERE campanha_id = ? AND ao_vivo = 1', campanhaId);
  await db.run('UPDATE sessoes SET ao_vivo = ? WHERE id = ?', ligar ? 1 : 0, sessao.id);
  await publicar(campanhaId, { tabela: 'sessoes', id: sessao.id, acao: 'mudou', origem: req.get('x-origem') ?? null });
  res.json({ ok: true, aoVivo: ligar });
});

// Apaga a campanha e tudo dela (o mestre, aqui; o dono do site, na tela de Contas)
router.delete('/:id', exigirMestre, async (req, res) => {
  await apagarCampanha(Number(req.params.id));
  res.status(204).end();
});

// Tabelas com campanha_id: saem junto com a campanha e entram no backup (routes/backup.js)
export const TABELAS_DA_CAMPANHA = [
  'sessoes', 'personagens', 'notas', 'fichas', 'itens', 'arquivos', 'mapas', 'combates', 'parentes', 'membros',
  'missoes', 'roteiros_campanha', 'musica_campanha', 'pistas_do_grupo', 'mural_campanha', 'relatorios_mapa', 'puzzles', 'leques', 'avisos',
];

/**
 * Apaga a campanha e tudo dela numa transação.
 * (Não dá para confiar no "ON DELETE CASCADE": no Turso as chaves estrangeiras vêm desligadas)
 */
export async function apagarCampanha(id) {
  await db.lote([
    // Imagens dos dados das fichas e o fundo dos combates (guardados à parte), antes das fichas e combates
    ['DELETE FROM imagens_dado WHERE ficha_id IN (SELECT id FROM fichas WHERE campanha_id = ?)', id],
    ['DELETE FROM fundos_combate WHERE combate_id IN (SELECT id FROM combates WHERE campanha_id = ?)', id],
    ...TABELAS_DA_CAMPANHA.map((tabela) => [`DELETE FROM ${tabela} WHERE campanha_id = ?`, id]),
    ['DELETE FROM envios_personagem WHERE campanha_id = ?', id],
    ['DELETE FROM campanhas WHERE id = ?', id],
  ]);
}

export default router;
