import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('atualizações do site: só o dono publica, todas as contas leem por 30 dias', async (t) => {
  const { api, conta, db, fechar } = await subirApi();
  t.after(fechar);
  const dono = await conta('dono');   // e-mail dono@exemplo.test = DONO_EMAIL
  const outra = await conta('outra');
  const vistas = async () => (await api('GET', '/novidades', outra.token)).corpo.atualizacoes.map((a) => a.texto);

  assert.equal((await api('POST', '/atualizacoes', outra.token, { texto: 'não' })).status, 403);
  assert.equal((await api('GET', '/atualizacoes', outra.token)).status, 403);
  assert.equal((await api('POST', '/atualizacoes', dono.token, { texto: '  ' })).status, 400);
  assert.equal((await api('POST', '/atualizacoes', dono.token, { texto: 'x'.repeat(301) })).status, 400);
  const nova = (await api('POST', '/atualizacoes', dono.token, { texto: ' Agora tem música ' })).corpo;
  assert.equal(nova.texto, 'Agora tem música');
  assert.deepEqual(await vistas(), ['Agora tem música']);

  await db.run("UPDATE atualizacoes SET criado_em = datetime('now', '-31 days')");
  assert.deepEqual(await vistas(), []);
  assert.equal((await api('GET', '/atualizacoes', dono.token)).corpo.length, 1);
  assert.equal((await api('DELETE', `/atualizacoes/${nova.id}`, outra.token)).status, 403);
  assert.equal((await api('DELETE', `/atualizacoes/${nova.id}`, dono.token)).status, 204);
});
