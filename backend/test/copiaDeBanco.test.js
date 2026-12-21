// Copia do Turso para o arquivo do servidor em São Paulo (scripts/baixarDoTurso.js)
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createClient } from '@libsql/client';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { copiarBanco } from '../scripts/baixarDoTurso.js';

let pasta;
before(() => { pasta = mkdtempSync(path.join(os.tmpdir(), 'hubrpg-copia-')); });
after(() => { try { rmSync(pasta, { recursive: true, force: true }); } catch { /* fica na pasta temporária */ } });

describe('copiar o banco', () => {
  it('leva tabelas, linhas, índices e os contadores de id', async () => {
    const origemArquivo = path.join(pasta, 'origem.sqlite');
    const origem = createClient({ url: `file:${origemArquivo}` });
    await origem.executeMultiple(`
      CREATE TABLE campanhas (id INTEGER PRIMARY KEY AUTOINCREMENT, nome TEXT NOT NULL, imagem TEXT);
      CREATE TABLE fichas (id INTEGER PRIMARY KEY AUTOINCREMENT, campanha_id INTEGER REFERENCES campanhas(id), dados TEXT, foto BLOB);
      CREATE INDEX idx_fichas_campanha ON fichas (campanha_id);
    `);
    await origem.execute({ sql: 'INSERT INTO campanhas (nome, imagem) VALUES (?, ?)', args: ['Um Natal Muito Paranormal', `data:image/png;base64,${'A'.repeat(5000)}`] });
    for (let i = 0; i < 450; i++) {
      await origem.execute({ sql: 'INSERT INTO fichas (campanha_id, dados, foto) VALUES (1, ?, ?)', args: [JSON.stringify({ nome: `Agente ${i}`, acento: 'ação ✓' }), new Uint8Array([1, 2, i % 256])] });
    }
    // Apaga as últimas: o contador de ids precisa continuar de onde estava, não do maior id que sobrou
    await origem.execute('DELETE FROM fichas WHERE id > 440');
    origem.close();

    const destinoArquivo = path.join(pasta, 'destino.sqlite');
    const contagens = await copiarBanco({ origemUrl: `file:${origemArquivo}`, arquivoDestino: destinoArquivo });
    assert.deepEqual(contagens, { campanhas: 1, fichas: 440 });

    const destino = createClient({ url: `file:${destinoArquivo}` });
    const ficha = (await destino.execute('SELECT dados, foto FROM fichas WHERE id = 300')).rows[0];
    assert.equal(JSON.parse(ficha.dados).acento, 'ação ✓');
    assert.deepEqual([...new Uint8Array(ficha.foto)], [1, 2, 299 % 256]);
    const indices = (await destino.execute("SELECT name FROM sqlite_master WHERE type = 'index' AND name = 'idx_fichas_campanha'")).rows;
    assert.equal(indices.length, 1);
    const novo = await destino.execute("INSERT INTO fichas (campanha_id, dados) VALUES (1, '{}')");
    assert.equal(Number(novo.lastInsertRowid), 451, 'o próximo id segue o contador da origem');
    destino.close();
  });

  it('um arquivo antigo no destino é trocado, não somado', async () => {
    const origemArquivo = path.join(pasta, 'origem2.sqlite');
    const origem = createClient({ url: `file:${origemArquivo}` });
    await origem.execute('CREATE TABLE notas (id INTEGER PRIMARY KEY, texto TEXT)');
    await origem.execute("INSERT INTO notas (texto) VALUES ('a'), ('b')");
    origem.close();
    const destinoArquivo = path.join(pasta, 'destino2.sqlite');
    writeFileSync(destinoArquivo, 'lixo de uma cópia anterior');
    const contagens = await copiarBanco({ origemUrl: `file:${origemArquivo}`, arquivoDestino: destinoArquivo });
    assert.deepEqual(contagens, { notas: 2 });
  });
});
