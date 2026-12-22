import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('novidades: só as próximas sessões das campanhas da conta, sem anotações do mestre', async (t) => {
  const { api, conta, fechar } = await subirApi();
  t.after(fechar);
  const mestre = await conta('mestre');
  const fora = await conta('fora');
  const c = (await api('POST', '/campanhas', mestre.token, { nome: 'Mesa', sistema_id: 'ordem-paranormal' })).corpo;
  const marcar = (data) => api('POST', `/campanhas/${c.id}/sessoes`, mestre.token, { data, notas_mestre: 'segredo' });
  await marcar('2000-01-01');
  await marcar('');
  await marcar('2999-05-02T19:00');
  await marcar('2999-05-01');

  const { sessoes } = (await api('GET', '/novidades', mestre.token)).corpo;
  assert.deepEqual(sessoes.map((s) => s.data), ['2999-05-01', '2999-05-02T19:00']);
  assert.equal(sessoes[0].campanha, 'Mesa');
  assert.equal('notas_mestre' in sessoes[0], false);
  assert.deepEqual((await api('GET', '/novidades', fora.token)).corpo.sessoes, []);
  assert.equal((await api('GET', '/novidades')).status, 401);
});
