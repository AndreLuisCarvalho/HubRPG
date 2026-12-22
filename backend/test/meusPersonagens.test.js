import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('meus personagens: até 3 por conta, só o dono mexe e a ficha é mesclada', async (t) => {
  const { api, conta, fechar } = await subirApi();
  t.after(fechar);
  const ana = await conta('ana');
  const bia = await conta('bia');

  const criado = await api('POST', '/meus-personagens', ana.token, { nome: ' Lia ', dados: { nex: 5, classe: 'combatente' } });
  assert.equal(criado.status, 201);
  assert.equal(criado.corpo.nome, 'Lia');
  const { id } = criado.corpo;

  const mudado = await api('PUT', `/meus-personagens/${id}`, ana.token, { dados: { nex: 10 } });
  assert.deepEqual(mudado.corpo.dados, { nex: 10, classe: 'combatente' });

  for (const [metodo, corpo] of [['GET'], ['PUT', { nome: 'x' }], ['DELETE']]) {
    assert.equal((await api(metodo, `/meus-personagens/${id}`, bia.token, corpo)).status, 404);
  }
  assert.deepEqual((await api('GET', '/meus-personagens', bia.token)).corpo, []);
  assert.equal((await api('GET', '/meus-personagens')).status, 401);

  assert.equal((await api('POST', '/meus-personagens', ana.token, {})).status, 400);
  assert.equal((await api('POST', '/meus-personagens', ana.token, { nome: 'a', imagem: 'data:image/svg+xml;base64,AA' })).status, 400);

  const tres = await Promise.all(['b', 'c', 'd'].map((nome) => api('POST', '/meus-personagens', ana.token, { nome })));
  assert.deepEqual(tres.map((r) => r.status).sort(), [201, 201, 409]);

  assert.equal((await api('DELETE', `/meus-personagens/${id}`, ana.token)).status, 204);
  assert.equal((await api('POST', '/meus-personagens', ana.token, { nome: 'e' })).status, 201);
});
