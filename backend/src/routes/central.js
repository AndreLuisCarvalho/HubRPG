import { createHash } from 'node:crypto';
import { Router } from 'express';
import { db } from '../db.js';
import { CODIGO_ERROS_MAXIMO, exigirDono } from '../auth.js';

/*
 * Central do dono do site: o que merece atenção num lugar só.
 * - Erros do site: o navegador avisa (POST /erros) quando uma parte quebrou. Erros iguais viram uma
 *   linha só, com contador; marcar como resolvido some da lista e volta sozinho se acontecer de novo.
 * - Backup: o navegador do dono avisa quando um backup no Drive termina; passou de DIAS_BACKUP, alerta.
 * - Segurança: pedidos de senha esperando, contas bloqueadas, logins travados por senha ou código errado.
 * - Armazenamento: o tamanho do banco (aviso a partir de LIMITE_BANCO_MB, padrão 400).
 */
const router = Router({ caseSensitive: true });

export const DIAS_BACKUP = 7;
const MAX_GRUPOS = 300;   // acima disso, erros novos são ignorados (não enche o banco)
const corta = (v, n) => String(v ?? '').slice(0, n);

// Tira o que identifica gente ou campanha: números, códigos longos e e-mails viram marcadores
const limpar = (texto) => String(texto ?? '')
  .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '<e-mail>')
  .replace(/\b[0-9a-f]{16,}\b/gi, '<codigo>')
  .replace(/\b\d{3,}\b/g, '<n>');

// O endereço da campanha é um segredo: a página vai sem ele
const paginaSemCodigo = (p) => corta(String(p ?? '').split('?')[0].replace(/^\/campanha\/[^/]+/, '/campanha/<codigo>'), 120);

// Qualquer conta logada avisa de um erro (o site manda poucos por visita)
router.post('/erros', async (req, res) => {
  const mensagem = corta(limpar(req.body?.mensagem), 300);
  if (!mensagem) return res.status(400).json({ erro: 'Sem mensagem' });
  const pilha = corta(limpar(req.body?.pilha), 2000);
  const pagina = paginaSemCodigo(req.body?.pagina);
  const navegador = corta(req.body?.navegador, 160);
  const linhas = pilha.split('\n').slice(0, 3).join('\n');
  const assinatura = createHash('sha1').update(`${mensagem}\n${linhas}`).digest('hex').slice(0, 20);

  const existente = await db.get('SELECT id, ultima_conta, contas FROM erros_site WHERE assinatura = ?', assinatura);
  if (existente) {
    const nova = existente.ultima_conta !== req.usuario.id;
    await db.run(`UPDATE erros_site SET vezes = vezes + 1, ultimo_em = CURRENT_TIMESTAMP, resolvido = 0,
      ultima_conta = ?, contas = contas + ?, pagina = ?, navegador = ? WHERE id = ?`,
    req.usuario.id, nova ? 1 : 0, pagina, navegador, existente.id);
  } else {
    const { n } = await db.get('SELECT COUNT(*) AS n FROM erros_site');
    if (n >= MAX_GRUPOS) return res.json({ ok: true });
    await db.run('INSERT INTO erros_site (assinatura, mensagem, pilha, pagina, navegador, ultima_conta) VALUES (?, ?, ?, ?, ?, ?)',
      assinatura, mensagem, pilha, pagina, navegador, req.usuario.id);
  }
  res.json({ ok: true });
});

router.use('/contas/central', exigirDono, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

async function backupEm() {
  const l = await db.get("SELECT valor FROM central WHERE chave = 'backup_em'");
  return l?.valor || null;
}
const diasDesde = (iso) => (iso ? Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000) : null);

async function resumo() {
  const { n: erros } = await db.get('SELECT COUNT(*) AS n FROM erros_site WHERE resolvido = 0');
  const { n: pedidos } = await db.get('SELECT COUNT(*) AS n FROM usuarios WHERE pedido_senha IS NOT NULL');
  const { n: pendentes } = await db.get('SELECT COUNT(*) AS n FROM usuarios WHERE aprovado = 0');
  // Código travado por muitos erros: só o dono libera (renovando)
  const { n: codigosTravados } = await db.get(
    "SELECT COUNT(*) AS n FROM usuarios WHERE codigo_acesso <> '' AND codigo_erros >= ?", CODIGO_ERROS_MAXIMO,
  );
  const em = await backupEm();
  const dias = diasDesde(em);
  return {
    erros,
    pedidos,
    pendentes,
    codigosTravados,
    backup: { em, dias, atrasado: dias === null || dias >= DIAS_BACKUP },
  };
}

// Leve: o aviso ao abrir o site
router.get('/contas/central/resumo', async (req, res) => {
  const r = await resumo();
  res.json({ ...r, total: r.erros + r.pedidos + r.pendentes + r.codigosTravados + (r.backup.atrasado ? 1 : 0) });
});

async function tamanhoDoBanco() {
  const tabelas = (await db.all("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'")).map((t) => t.name);
  const lista = [];
  for (const nome of tabelas) {
    const colunas = (await db.all(`PRAGMA table_info("${nome}")`)).map((c) => c.name);
    if (!colunas.length) continue;
    const soma = colunas.map((c) => `COALESCE(LENGTH("${c}"), 0)`).join(' + ');
    const { linhas, bytes } = await db.get(`SELECT COUNT(*) AS linhas, COALESCE(SUM(${soma}), 0) AS bytes FROM "${nome}"`);
    lista.push({ nome, linhas, bytes });
  }
  lista.sort((a, b) => b.bytes - a.bytes);
  return { total: lista.reduce((s, t) => s + t.bytes, 0), maiores: lista.slice(0, 5) };
}

router.get('/contas/central', async (req, res) => {
  const base = await resumo();
  const erros = await db.all(`SELECT id, mensagem, pilha, pagina, navegador, vezes, contas, resolvido, primeiro_em, ultimo_em
    FROM erros_site WHERE resolvido = 0 ORDER BY ultimo_em DESC LIMIT 100`);
  const { n: resolvidos } = await db.get('SELECT COUNT(*) AS n FROM erros_site WHERE resolvido = 1');
  const { n: bloqueadas } = await db.get('SELECT COUNT(*) AS n FROM usuarios WHERE bloqueado = 1');
  const { n: travados } = await db.get('SELECT COUNT(*) AS n FROM tentativas WHERE ate > ? AND erros > 5', Date.now());
  const banco = await tamanhoDoBanco();
  const limiteMb = Number(process.env.LIMITE_BANCO_MB) || 400;
  res.json({
    ...base,
    errosLista: erros,
    resolvidos,
    seguranca: { pedidos: base.pedidos, pendentes: base.pendentes, bloqueadas, travados, codigosTravados: base.codigosTravados, semDono: !process.env.DONO_EMAIL?.trim() },
    armazenamento: { ...banco, limiteMb, alerta: banco.total / 1_048_576 >= limiteMb * 0.8 },
    diasBackup: DIAS_BACKUP,
  });
});

router.post('/contas/central/erros/:id/resolver', async (req, res) => {
  await db.run('UPDATE erros_site SET resolvido = 1 WHERE id = ?', Number(req.params.id));
  res.json({ ok: true });
});
router.post('/contas/central/erros/resolver-todos', async (req, res) => {
  await db.run('UPDATE erros_site SET resolvido = 1 WHERE resolvido = 0');
  res.json({ ok: true });
});

// O navegador do dono avisa que o backup no Drive terminou
router.post('/contas/central/backup-feito', async (req, res) => {
  await db.run("INSERT INTO central (chave, valor) VALUES ('backup_em', ?) ON CONFLICT(chave) DO UPDATE SET valor = excluded.valor", new Date().toISOString());
  res.json({ ok: true });
});

export default router;
