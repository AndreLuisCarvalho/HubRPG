// /api/saude: teste de saúde do servidor e chamada leve de "acordar" do site (sem login)
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
before(async () => { t = await subirApi(); });
after(() => t.fechar());

describe('/api/saude', () => {
  it('responde sem login e sem guardar em cache', async () => {
    const r = await fetch(`${t.url}/api/saude`);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true });
    assert.equal(r.headers.get('cache-control'), 'no-store');
  });
});
