import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('avisos: o mestre escreve, só a mesa lê, por 30 dias', async (t) => {
  const { api, conta, db, fechar } = await subirApi();
  t.after(fechar);
  const mestre = await conta('mestre');
  const jogador = await conta('jogador');
  const fora = await conta('fora');
  const c = (await api('POST', '/campanhas', mestre.token, { nome: 'Mesa', sistema_id: 'ordem-paranormal' })).corpo;
  await api('POST', '/campanhas/entrar', jogador.token, { codigo: c.codigo });
  const avisar = (quem, texto) => api('POST', `/campanhas/${c.id}/avisos`, quem.token, { texto });
  const vistos = async (quem) => (await api('GET', '/novidades', quem.token)).corpo.avisos.map((a) => a.texto);

  assert.equal((await avisar(mestre, '   ')).status, 400);
  assert.equal((await avisar(mestre, 'x'.repeat(301))).status, 400);
  assert.equal((await avisar(jogador, 'não posso')).status, 403);
  const primeiro = (await avisar(mestre, '  Começa às 20h  ')).corpo;
  await avisar(mestre, 'Tragam dados');

  assert.deepEqual(await vistos(jogador), ['Tragam dados', 'Começa às 20h']);
  assert.deepEqual(await vistos(fora), []);
  assert.equal((await api('PUT', `/avisos/${primeiro.id}`, mestre.token, { texto: ' ' })).status, 400);
  assert.equal((await api('DELETE', `/avisos/${primeiro.id}`, jogador.token)).status, 403);
  assert.equal((await api('DELETE', `/avisos/${primeiro.id}`, mestre.token)).status, 204);

  await db.run("UPDATE avisos SET criado_em = datetime('now', '-31 days')");
  assert.deepEqual(await vistos(jogador), []);

  await api('DELETE', `/campanhas/${c.id}`, mestre.token);
  assert.equal((await db.get('SELECT COUNT(*) AS n FROM avisos')).n, 0);
});
