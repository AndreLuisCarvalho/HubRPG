// Música ambiente do site: todo mundo vê, só o dono troca
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let dono;
let outra;
before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
  outra = await t.conta('outra');
});
after(() => t.fechar());

describe('música ambiente', () => {
  it('começa sem fita e qualquer conta vê', async () => {
    const r = await t.api('GET', '/ambiente', outra.token);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.uri, null);
  });

  it('só o dono troca, e o link tem que ser do YouTube', async () => {
    const link = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
    assert.equal((await t.api('PUT', '/ambiente', outra.token, { link })).status, 403);
    assert.equal((await t.api('PUT', '/ambiente', dono.token, { link: 'https://exemplo.test/x' })).status, 400);

    const ok = await t.api('PUT', '/ambiente', dono.token, { link, nome: 'Taverna' });
    assert.equal(ok.status, 200);
    const visto = (await t.api('GET', '/ambiente', outra.token)).corpo;
    assert.equal(visto.uri, 'youtube:video:dQw4w9WgXcQ');
    assert.equal(visto.nome, 'Taverna');

    await t.api('PUT', '/ambiente', dono.token, { link: '' });
    assert.equal((await t.api('GET', '/ambiente', outra.token)).corpo.uri, null);
  });
});
