// Descrição curta de cada pessoa da mesa: cada um escreve só a sua
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let dono;
let ana;
let estranho;
let camp;

before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
  ana = await t.conta('ana');
  estranho = await t.conta('estranho');
  camp = (await t.api('POST', '/campanhas', dono.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, ana.id);
});
after(() => t.fechar());

describe('perfil da mesa', () => {
  it('cada um grava só a própria descrição, limitada a 200 letras', async () => {
    const r = await t.api('PUT', `/campanhas/${camp}/membros/eu`, ana.token, { descricao: `  Gosto de ${'x'.repeat(300)}` });
    assert.equal(r.status, 200);
    assert.equal(r.corpo.descricao.length, 200);
    await t.api('PUT', `/campanhas/${camp}/membros/eu`, dono.token, { descricao: 'Mestre da mesa' });
    const lista = (await t.api('GET', `/campanhas/${camp}/membros`, ana.token)).corpo;
    assert.equal(lista.find((m) => m.id === dono.id).descricao, 'Mestre da mesa');
    assert.equal(lista.find((m) => m.id === ana.id).descricao.length, 200);
  });

  it('quem não é da campanha não grava nem lê', async () => {
    assert.equal((await t.api('PUT', `/campanhas/${camp}/membros/eu`, estranho.token, { descricao: 'oi' })).status, 403);
    assert.equal((await t.api('GET', `/campanhas/${camp}/membros`, estranho.token)).status, 403);
  });
});
