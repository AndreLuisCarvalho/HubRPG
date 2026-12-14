import { Router } from 'express';
import { db, ESQUEMA } from '../db.js';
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
 */
const router = Router({ caseSensitive: true });
router.use('/contas/backup', exigirDono, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

const TABELAS = ['usuarios', 'campanhas', ...TABELAS_DA_CAMPANHA, 'imagens_dado', 'fundos_combate'];
// Fora do backup: o hash da senha (não vai para o Drive) e a cópia com névoa (o site gera de novo)
const FORA = { usuarios: ['senha'], mapas: ['imagem_jogadores'] };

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

export default router;
