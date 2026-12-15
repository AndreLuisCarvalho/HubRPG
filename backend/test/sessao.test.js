// Sessão ao vivo: o mestre inicia e encerra; os jogadores só veem
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let mestre;
let jogador;
let estranho;
let camp;

before(async () => {
  t = await subirApi();
  mestre = await t.conta('mestre');
  jogador = await t.conta('jogador');
  estranho = await t.conta('estranho');
  camp = (await t.api('POST', '/campanhas', mestre.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
});
after(() => t.fechar());

describe('sessão ao vivo', () => {
  it('só o mestre inicia e encerra, e só uma fica ao vivo', async () => {
    const a = (await t.api('POST', `/campanhas/${camp}/sessoes`, mestre.token, { titulo: 'A' })).corpo.id;
    const b = (await t.api('POST', `/campanhas/${camp}/sessoes`, mestre.token, { titulo: 'B' })).corpo.id;
    const url = (s) => `/campanhas/${camp}/sessoes/${s}/ao-vivo`;
    assert.equal((await t.api('POST', url(a), jogador.token, {})).status, 403);
    assert.equal((await t.api('POST', url(a), estranho.token, {})).status, 403);
    assert.equal((await t.api('POST', url(a), mestre.token, {})).status, 200);
    await t.api('POST', url(b), mestre.token, {});
    const vivas = (await t.api('GET', `/campanhas/${camp}/sessoes`, jogador.token)).corpo.filter((s) => s.ao_vivo);
    assert.deepEqual(vivas.map((s) => s.id), [b]);
    await t.api('POST', url(b), mestre.token, { ligar: false });
    assert.equal((await t.api('GET', `/campanhas/${camp}/sessoes`, jogador.token)).corpo.filter((s) => s.ao_vivo).length, 0);
  });
});
