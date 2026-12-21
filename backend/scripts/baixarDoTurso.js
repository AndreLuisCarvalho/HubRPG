// Copia o banco inteiro do Turso para um arquivo SQLite (o banco do servidor em São Paulo).
//
// Roda NA máquina do Fly, porque o disco /data só existe lá:
//   fly ssh console -C "node scripts/baixarDoTurso.js"
// com as variáveis TURSO_ORIGEM_URL e TURSO_ORIGEM_TOKEN (o banco de onde copiar).
//
// O arquivo vai para /data/hubrpg.sqlite.novo e só entra no lugar quando o servidor reinicia
// (entrada.sh). O banco que o servidor está usando agora não é mexido. O Turso só é lido.
import { createClient } from '@libsql/client';
import { rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const aspas = (nome) => `"${nome.replaceAll('"', '""')}"`;
const PAGINA = 200;

/**
 * Copia tabelas, índices, gatilhos e todas as linhas de `origem` para um arquivo novo.
 * Devolve { tabela: linhas } e falha se alguma contagem não bater.
 */
export async function copiarBanco({ origemUrl, origemToken, arquivoDestino }) {
  const origem = createClient({ url: origemUrl, authToken: origemToken });
  for (const sufixo of ['', '-wal', '-shm', '-journal']) rmSync(arquivoDestino + sufixo, { force: true });
  const destino = createClient({ url: `file:${arquivoDestino}` });

  try {
    await destino.execute('PRAGMA foreign_keys = OFF');
    const objetos = (await origem.execute(
      `SELECT type, name, sql FROM sqlite_master
       WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' AND name NOT LIKE 'libsql\\_%' ESCAPE '\\'`,
    )).rows.map((l) => ({ tipo: l.type, nome: l.name, sql: l.sql }));

    // Tabelas primeiro; índices, gatilhos e visões depois dos dados (mais rápido e sem disparar gatilhos)
    const tabelas = objetos.filter((o) => o.tipo === 'table');
    for (const t of tabelas) await destino.execute(t.sql);

    const contagens = {};
    for (const { nome } of tabelas) {
      let copiadas = 0;
      for (;;) {
        const { rows, columns } = await origem.execute({
          sql: `SELECT * FROM ${aspas(nome)} ORDER BY rowid LIMIT ? OFFSET ?`,
          args: [PAGINA, copiadas],
        }).catch(() => origem.execute({ sql: `SELECT * FROM ${aspas(nome)} LIMIT ? OFFSET ?`, args: [PAGINA, copiadas] }));
        if (!rows.length) break;
        const insere = `INSERT INTO ${aspas(nome)} (${columns.map(aspas).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`;
        await destino.batch(rows.map((linha) => ({ sql: insere, args: columns.map((_, i) => linha[i]) })), 'write');
        copiadas += rows.length;
      }
      contagens[nome] = copiadas;
    }

    // Os contadores dos ids (AUTOINCREMENT) seguem de onde pararam, mesmo se as últimas linhas foram apagadas
    const sequencias = await origem.execute('SELECT name, seq FROM sqlite_sequence').catch(() => ({ rows: [] }));
    for (const s of sequencias.rows) {
      const atual = await destino.execute({ sql: 'UPDATE sqlite_sequence SET seq = ? WHERE name = ?', args: [s.seq, s.name] });
      if (!atual.rowsAffected) await destino.execute({ sql: 'INSERT INTO sqlite_sequence (name, seq) VALUES (?, ?)', args: [s.name, s.seq] });
    }

    for (const o of objetos.filter((x) => x.tipo !== 'table')) await destino.execute(o.sql);

    // Conferência: o que está no destino precisa ser igual ao que foi lido
    for (const [nome, esperado] of Object.entries(contagens)) {
      const { rows } = await destino.execute(`SELECT COUNT(*) AS n FROM ${aspas(nome)}`);
      if (Number(rows[0].n) !== esperado) throw new Error(`Tabela ${nome}: copiei ${esperado} linhas, mas há ${rows[0].n} no destino`);
    }
    await destino.execute('PRAGMA wal_checkpoint(TRUNCATE)').catch(() => {});
    return contagens;
  } finally {
    origem.close();
    destino.close();
  }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { TURSO_ORIGEM_URL, TURSO_ORIGEM_TOKEN } = process.env;
  const arquivo = process.argv[2] ?? '/data/hubrpg.sqlite.novo';
  if (!TURSO_ORIGEM_URL) {
    console.error('Falta TURSO_ORIGEM_URL (e TURSO_ORIGEM_TOKEN): o banco do Turso de onde copiar.');
    process.exit(1);
  }
  const contagens = await copiarBanco({ origemUrl: TURSO_ORIGEM_URL, origemToken: TURSO_ORIGEM_TOKEN, arquivoDestino: arquivo });
  for (const [nome, n] of Object.entries(contagens)) console.log(`${nome}: ${n}`);
  console.log(`Pronto: ${arquivo}. Reinicie o servidor para ele entrar no lugar do banco atual.`);
}
