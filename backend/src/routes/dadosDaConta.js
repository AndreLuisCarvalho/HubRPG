import { Router } from 'express';
import { db } from '../db.js';

/*
 * Kits de dados da CONTA: os 3 kits (cor, skin ou imagem própria por peça) são do e-mail, valem em
 * todas as campanhas e só a própria conta mexe (o mestre não). Cada agente da conta (ficha de jogador
 * com dono_id) leva uma cópia do kit em uso em ficha.dados.dado.kit: é o que a mesa, o combate e a
 * ficha leem, e assim os outros continuam vendo a skin quando a conta rola.
 * Imagens próprias da conta: até 3, em imagens_dado com usuario_id (ficha_id = 0). A peça guarda
 * { imagem: id, ficha: 'conta' }; quem joga junto (divide uma campanha com a conta) pode ver a imagem.
 */
const router = Router({ caseSensitive: true });
const LIMITE_IMAGENS = 3;
const TAMANHO_IMAGEM = 700_000;   // caracteres do data URL (o site já manda reduzida, ~50 KB)
const PECAS = ['d4', 'd6', 'd8', 'd10', 'd12', 'd20', 'd100'];

const lerJson = (t) => {
  try { const v = JSON.parse(t || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};

// Uma peça do kit: { cor } | { skin } | { imagem, ficha: 'conta', cor? } (só imagens desta conta)
function limparPeca(p, minhas) {
  if (!p || typeof p !== 'object') return undefined;
  const cor = typeof p.cor === 'string' && /^#[0-9a-f]{3,8}$/i.test(p.cor) ? p.cor : undefined;
  if (p.imagem && minhas.has(Number(p.imagem))) return { imagem: Number(p.imagem), ficha: 'conta', ...(cor && { cor }) };
  if (typeof p.skin === 'string' && p.skin.length <= 40) return { skin: p.skin };
  return cor ? { cor } : {};
}

function limparKit(kit, minhas) {
  const limpo = {};
  for (const peca of PECAS) {
    const p = limparPeca(kit?.[peca], minhas);
    if (p) limpo[peca] = p;
  }
  return limpo;
}

/** { kits: [{ nome, kit }, ×3], ativo, kit } só com o que é válido */
function limparDado(dado, minhas) {
  const ativo = [0, 1, 2].includes(dado?.ativo) ? dado.ativo : 0;
  const kits = [0, 1, 2].map((i) => {
    const k = dado?.kits?.[i];
    return { nome: String(k?.nome ?? `Kit ${i + 1}`).slice(0, 20), kit: limparKit(k?.kit, minhas) };
  });
  return { kits, ativo, kit: kits[ativo].kit };
}

const idsDasMinhas = async (usuarioId) => new Set(
  (await db.all('SELECT id FROM imagens_dado WHERE usuario_id = ? ORDER BY id', usuarioId)).map((l) => l.id),
);

/** Copia o kit em uso da conta para todos os agentes dela (o que as outras telas leem) */
export async function sincronizarKit(usuarioId) {
  if (!usuarioId) return;
  const conta = await db.get('SELECT dado FROM usuarios WHERE id = ?', usuarioId);
  if (!conta?.dado) return;   // conta que nunca abriu os Dados: os agentes ficam como estão
  const { kit } = lerJson(conta.dado);
  const fichas = await db.all("SELECT id, dados FROM fichas WHERE dono_id = ? AND tipo = 'jogador'", usuarioId);
  if (!fichas.length) return;
  await db.lote(fichas.map((f) => [
    'UPDATE fichas SET dados = ? WHERE id = ?',
    JSON.stringify({ ...lerJson(f.dados), dado: { kit: kit ?? {} } }), f.id,
  ]));
}

/*
 * Primeira vez: a conta herda os kits do primeiro agente dela que já tinha kits (com as imagens
 * próprias, que passam a ser da conta). Sem agente com kit, começa vazia.
 */
async function primeiraVez(usuarioId) {
  const fichas = await db.all("SELECT id, dados FROM fichas WHERE dono_id = ? AND tipo = 'jogador' ORDER BY id", usuarioId);
  const origem = fichas.find((f) => lerJson(f.dados).dado);
  let dado = {};
  if (origem) {
    dado = lerJson(origem.dados).dado;
    const imagens = await db.all('SELECT id, imagem FROM imagens_dado WHERE ficha_id = ? ORDER BY id LIMIT ?', origem.id, LIMITE_IMAGENS);
    const novoId = {};
    for (const img of imagens) {
      const r = await db.run('INSERT INTO imagens_dado (ficha_id, usuario_id, imagem) VALUES (0, ?, ?)', usuarioId, img.imagem);
      novoId[img.id] = Number(r.lastInsertRowid);
    }
    // As peças apontam para as cópias da conta
    const trocar = (kit) => Object.fromEntries(Object.entries(kit ?? {}).map(([peca, p]) => (
      [peca, p?.imagem && novoId[p.imagem] ? { ...p, imagem: novoId[p.imagem], ficha: 'conta' } : p]
    )));
    dado = {
      ...dado,
      kit: trocar(dado.kit),
      ...(Array.isArray(dado.kits) && { kits: dado.kits.map((k) => ({ ...k, kit: trocar(k?.kit) })) }),
    };
    // Formato antigo (um kit só): vira o Kit 1
    if (!Array.isArray(dado.kits)) dado = { kits: [{ nome: 'Kit 1', kit: dado.kit ?? {} }], ativo: 0, kit: dado.kit ?? {} };
  }
  const limpo = limparDado(dado, await idsDasMinhas(usuarioId));
  await db.run('UPDATE usuarios SET dado = ? WHERE id = ?', JSON.stringify(limpo), usuarioId);
  await sincronizarKit(usuarioId);
  return limpo;
}

router.get('/conta/dado', async (req, res) => {
  const conta = await db.get('SELECT dado FROM usuarios WHERE id = ?', req.usuario.id);
  const dado = conta?.dado ? lerJson(conta.dado) : await primeiraVez(req.usuario.id);
  res.json({ dado, imagens: [...await idsDasMinhas(req.usuario.id)] });
});

router.put('/conta/dado', async (req, res) => {
  const dado = limparDado(req.body?.dado, await idsDasMinhas(req.usuario.id));
  await db.run('UPDATE usuarios SET dado = ? WHERE id = ?', JSON.stringify(dado), req.usuario.id);
  await sincronizarKit(req.usuario.id);
  res.json({ dado });
});

router.post('/conta/imagens-dado', async (req, res) => {
  const imagem = String(req.body?.imagem ?? '');
  if (!/^data:image\/(png|jpe?g|webp|gif);/i.test(imagem)) return res.status(400).json({ erro: 'Envie uma imagem' });
  if (imagem.length > TAMANHO_IMAGEM) return res.status(400).json({ erro: 'Imagem grande demais' });
  if ((await idsDasMinhas(req.usuario.id)).size >= LIMITE_IMAGENS) {
    return res.status(400).json({ erro: `Cada conta guarda até ${LIMITE_IMAGENS} imagens (uma por kit). Apague uma antes.` });
  }
  const r = await db.run('INSERT INTO imagens_dado (ficha_id, usuario_id, imagem) VALUES (0, ?, ?)', req.usuario.id, imagem);
  res.status(201).json({ id: Number(r.lastInsertRowid) });
});

// Apagar a imagem: as peças que usavam ela voltam para a cor
router.delete('/conta/imagens-dado/:imagem', async (req, res) => {
  const id = Number(req.params.imagem);
  await db.run('DELETE FROM imagens_dado WHERE id = ? AND usuario_id = ?', id, req.usuario.id);
  const conta = await db.get('SELECT dado FROM usuarios WHERE id = ?', req.usuario.id);
  if (conta?.dado) {
    const dado = limparDado(lerJson(conta.dado), await idsDasMinhas(req.usuario.id));
    await db.run('UPDATE usuarios SET dado = ? WHERE id = ?', JSON.stringify(dado), req.usuario.id);
    await sincronizarKit(req.usuario.id);
  }
  res.status(204).end();
});

// A imagem de uma conta: a própria conta e quem divide alguma campanha com ela
router.get('/imagens-dado/:imagem', async (req, res) => {
  const linha = await db.get(
    `SELECT i.imagem FROM imagens_dado i
     WHERE i.id = ? AND i.usuario_id IS NOT NULL AND (
       i.usuario_id = ? OR EXISTS (
         SELECT 1 FROM membros a JOIN membros b ON b.campanha_id = a.campanha_id
         WHERE a.usuario_id = i.usuario_id AND b.usuario_id = ?
       )
     )`,
    Number(req.params.imagem), req.usuario.id, req.usuario.id,
  );
  if (!linha) return res.status(404).json({ erro: 'Imagem não encontrada' });
  res.set('Cache-Control', 'private, max-age=86400');   // nunca muda (uma imagem nova ganha outro id)
  res.json({ imagem: linha.imagem });
});

export default router;
