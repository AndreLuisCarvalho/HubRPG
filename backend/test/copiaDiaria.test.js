// Cópia diária do banco (scripts/copiaDiaria.js): consistente, uma por dia, guarda só as últimas
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readdirSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { createClient } from '@libsql/client';
import { copiarParaPasta } from '../scripts/copiaDiaria.js';
import { lerAoVivo } from '../scripts/atualizar.js';

describe('copiaDiaria', () => {
  it('copia o banco com os dados e apaga as cópias mais antigas', async () => {
    const base = mkdtempSync(path.join(os.tmpdir(), 'hubrpg-copia-'));
    const arquivo = path.join(base, 'origem.sqlite');
    const origem = createClient({ url: pathToFileURL(arquivo).href });
    await origem.execute('CREATE TABLE t (id INTEGER PRIMARY KEY, nome TEXT)');
    await origem.execute("INSERT INTO t (nome) VALUES ('um'), ('dois')");
    origem.close();

    const pasta = path.join(base, 'copias');
    for (const dia of ['2026-01-01', '2026-01-02', '2026-01-03']) {
      await copiarParaPasta({ url: pathToFileURL(arquivo).href, pasta, guardar: 2, hoje: new Date(`${dia}T12:00:00Z`) });
    }
    assert.deepEqual(readdirSync(pasta).sort(), ['hubrpg-2026-01-02.sqlite', 'hubrpg-2026-01-03.sqlite']);

    const copia = createClient({ url: pathToFileURL(path.join(pasta, 'hubrpg-2026-01-03.sqlite')).href });
    const { rows } = await copia.execute('SELECT COUNT(*) AS n FROM t');
    assert.equal(Number(rows[0][0]), 2);
    copia.close();
    // No Windows o SQLite pode manter o arquivo preso por instantes; a pasta é temporária, então tanto faz
    try { rmSync(base, { recursive: true, force: true }); } catch { /* ignora */ }
  });
});

describe('atualizar', () => {
  it('lê AO_VIVO da saída do servidor', () => {
    assert.equal(lerAoVivo('aviso\nAO_VIVO=3\n'), 3);
    assert.equal(lerAoVivo('AO_VIVO=0'), 0);
    assert.equal(lerAoVivo('erro qualquer'), null);
  });
});
