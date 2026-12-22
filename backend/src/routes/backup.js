import { Router } from 'express';
import { codigoLivre, db, ESQUEMA, gerarEndereco } from '../db.js';
import { exigirDono } from '../auth.js';
import { TABELAS_DA_CAMPANHA } from './campanhas.js';

/*
 * Backup (só o dono do site). Quem monta o arquivo é o navegador, que pega o banco em pedaços
 * (a Vercel não passa de 4,5 MB por resposta) e envia direto para o Google Drive do dono.
 * - /indice: as tabelas, as colunas e o tamanho aproximado;
 * - /:tabela?depois=<rowid>: uma página de linhas; valor grande (imagem, PDF) vem só em
 *   _grandes { coluna: tamanho }, para ser buscado à parte;
 * - /:tabela/:rowid/:coluna?inicio=<n>: um pedaço desse valor.
 * Nomes de tabela e coluna do SQL saem só da lista abaixo e do próprio banco, nunca do pedido.
 *
 * Restaurar (POST /restaurar/…) só cria e completa uma campanha NOVA; nada do que existe é apagado.
 */
const router = Router({ caseSensitive: true });
router.use('/contas/backup', exigirDono, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const TABELAS = ['usuarios', 'campanhas', ...TABELAS_DA_CAMPANHA, 'imagens_dado', 'fundos_combate', 'meus_personagens'];
// Fora do backup: o hash da senha (não vai para o Drive) e a cópia com névoa (o site gera de novo)
const FORA = { usuarios: ['senha', 'codigo_acesso'], mapas: ['imagem_jogadores'] };

export const GRANDE = 100_000;      // caracteres: acima disso o valor vem à parte
export const PEDACO = 1_000_000;    // caracteres por pedaço
const PAGINA = 1_500_000;           // caracteres por página de linhas

const colunasDe = async (tabela) => (await db.all(`PRAGMA table_info(${tabela})`))
  .map((c) => c.name)
  .filter((c) => !FORA[tabela]?.includes(c));

router.get('/contas/backup/indice', async (req, res) => {
  const tabelas = [];
  let tamanho = 0;
  for (const nome of TABELAS) {
    const colunas = await colunasDe(nome);
    const soma = colunas.map((c) => `COALESCE(LENGTH("${c}"), 0)`).join(' + ');
    const { linhas, total } = await db.get(`SELECT COUNT(*) AS linhas, COALESCE(SUM(${soma}), 0) AS total FROM ${nome}`);
    tabelas.push({ nome, colunas, linhas });
    tamanho += total;
  }
  res.json({ formato: 1, esquema: ESQUEMA, pedaco: PEDACO, tamanho, tabelas });
});

router.get('/contas/backup/:tabela', async (req, res) => {
  const tabela = TABELAS.find((t) => t === req.params.tabela);
  if (!tabela) return res.status(404).json({ erro: 'Tabela não encontrada' });
  const colunas = await colunasDe(tabela);
  const campos = colunas.map((c, i) => (
    `CASE WHEN LENGTH("${c}") > ${GRANDE} THEN NULL ELSE "${c}" END AS "${c}", `
    + `CASE WHEN LENGTH("${c}") > ${GRANDE} THEN LENGTH("${c}") END AS _g${i}`
  )).join(', ');
  const lidas = await db.all(
    `SELECT rowid AS _rowid, ${campos} FROM ${tabela} WHERE rowid > ? ORDER BY rowid LIMIT 100`,
    Number(req.query.depois) || 0,
  );

  const linhas = [];
  let tamanho = 0;
  for (const lida of lidas) {
    const linha = { _rowid: lida._rowid };
    const grandes = {};
    colunas.forEach((c, i) => {
      linha[c] = lida[c];
      if (lida[`_g${i}`]) grandes[c] = lida[`_g${i}`];
    });
    if (Object.keys(grandes).length) linha._grandes = grandes;
    tamanho += JSON.stringify(linha).length;
    if (linhas.length && tamanho > PAGINA) break;
    linhas.push(linha);
  }
  // fim: a página acabou porque não há mais linhas (e não por tamanho)
  res.json({ linhas, fim: lidas.length < 100 && linhas.length === lidas.length });
});

router.get('/contas/backup/:tabela/:rowid/:coluna', async (req, res) => {
  const tabela = TABELAS.find((t) => t === req.params.tabela);
  const coluna = tabela && (await colunasDe(tabela)).find((c) => c === req.params.coluna);
  if (!coluna) return res.status(404).json({ erro: 'Não encontrado' });
  const inicio = Math.max(0, Number(req.query.inicio) || 0);
  const linha = await db.get(
    `SELECT substr("${coluna}", ?, ${PEDACO}) AS pedaco FROM ${tabela} WHERE rowid = ?`, inicio + 1, Number(req.params.rowid),
  );
  res.json({ pedaco: linha?.pedaco ?? '' });
});

/* ---------- Restaurar ---------- */

// De que campanha é cada linha (as que não têm campanha_id vêm pela ficha ou pelo combate)
const DONO_DA_LINHA = {
  campanhas: 'id = ?',
  imagens_dado: 'ficha_id IN (SELECT id FROM fichas WHERE campanha_id = ?)',
  fundos_combate: 'combate_id IN (SELECT id FROM combates WHERE campanha_id = ?)',
};
const donoDa = (tabela) => DONO_DA_LINHA[tabela] ?? 'campanha_id = ?';
const FIXAS = ['id', 'campanha_id', 'codigo', 'endereco'];

// Só campanhas criadas por uma restauração nesta função podem ser completadas
const restaurada = (id) => db.get("SELECT id FROM campanhas WHERE id = ? AND nome LIKE '% (restaurada)'", Number(id));

async function inserir(tabela, valores) {
  const colunas = (await db.all(`PRAGMA table_info(${tabela})`)).map((c) => c.name).filter((c) => valores[c] !== undefined);
  const verbo = tabela === 'membros' ? 'INSERT OR IGNORE' : 'INSERT';
  const r = await db.run(
    `${verbo} INTO ${tabela} (${colunas.map((c) => `"${c}"`).join(', ')}) VALUES (${colunas.map(() => '?').join(', ')})`,
    ...colunas.map((c) => valores[c]),
  );
  return r.lastInsertRowid;
}

router.post('/contas/backup/restaurar/contas', async (req, res) => {
  const ids = {};
  for (const sub of Array.isArray(req.body?.subs) ? req.body.subs : []) {
    const conta = await db.get('SELECT id FROM usuarios WHERE google_sub = ?', String(sub));
    if (conta) ids[sub] = conta.id;
  }
  res.json({ ids });
});

router.post('/contas/backup/restaurar/campanha', async (req, res) => {
  const { id: _id, codigo: _codigo, endereco: _endereco, ...valores } = req.body?.valores ?? {};
  if (!String(valores.nome ?? '').endsWith(' (restaurada)')) return res.status(400).json({ erro: 'Nome inválido' });
  const id = await inserir('campanhas', { ...valores, codigo: await codigoLivre() });
  await db.run('UPDATE campanhas SET endereco = ? WHERE id = ?', gerarEndereco(id, valores.nome), id);
  res.status(201).json({ id });
});

router.post('/contas/backup/restaurar/:campanha/:tabela', async (req, res) => {
  const tabela = TABELAS.find((t) => t === req.params.tabela && !['usuarios', 'campanhas', 'meus_personagens'].includes(t));
  const campanha = await restaurada(req.params.campanha);
  if (!tabela || !campanha) return res.status(404).json({ erro: 'Não encontrado' });
  const { id: _id, ...valores } = req.body?.valores ?? {};
  if (!DONO_DA_LINHA[tabela]) valores.campanha_id = campanha.id;
  else {
    const [coluna, de] = tabela === 'imagens_dado' ? ['ficha_id', 'fichas'] : ['combate_id', 'combates'];
    const pai = await db.get(`SELECT id FROM ${de} WHERE id = ? AND campanha_id = ?`, Number(valores[coluna]), campanha.id);
    if (!pai) return res.status(400).json({ erro: 'Linha sem dono nesta campanha' });
  }
  res.status(201).json({ id: await inserir(tabela, valores) });
});

router.post('/contas/backup/restaurar/:campanha/:tabela/:rowid', async (req, res) => {
  const tabela = TABELAS.find((t) => t === req.params.tabela && !['usuarios', 'meus_personagens'].includes(t));
  const campanha = await restaurada(req.params.campanha);
  const coluna = tabela && (await colunasDe(tabela)).find((c) => c === req.body?.coluna && !FIXAS.includes(c));
  if (!campanha || !coluna) return res.status(404).json({ erro: 'Não encontrado' });
  const valor = req.body.valor ?? null;
  // A cópia com névoa dos jogadores é refeita pelo site quando a imagem muda
  const r = await db.run(
    `UPDATE ${tabela} SET "${coluna}" = ${req.body.anexar ? `"${coluna}" || ?` : '?'} WHERE rowid = ? AND ${donoDa(tabela)}`,
    valor, Number(req.params.rowid), campanha.id,
  );
  if (!r.changes) return res.status(404).json({ erro: 'Não encontrado' });
  res.json({ ok: true });
});

export default router;
