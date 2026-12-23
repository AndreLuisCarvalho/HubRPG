import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('o jogador apaga o próprio agente, e só ele', async (t) => {
  const { api, conta, db, fechar } = await subirApi();
  t.after(fechar);
  const mestre = await conta('mestre');
  const ana = await conta('ana');
  const bia = await conta('bia');
  const c = (await api('POST', '/campanhas', mestre.token, { nome: 'Mesa', sistema_id: 'ordem-paranormal' })).corpo;
  for (const u of [ana, bia]) await db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", c.id, u.id);
  const criar = async (quem, nome, tipo = 'jogador') =>
    (await api('POST', `/campanhas/${c.id}/fichas`, quem.token, { nome, tipo, dados: {} })).corpo;

  const daAna = await criar(ana, 'Lia');
  const npc = await criar(mestre, 'Zelador', 'npc');
  await db.run('INSERT INTO imagens_dado (ficha_id, imagem) VALUES (?, ?)', daAna.id, 'x');

  assert.equal((await api('DELETE', `/fichas/${daAna.id}`, bia.token)).status, 403);
  assert.equal((await api('DELETE', `/fichas/${npc.id}`, ana.token)).status, 403);
  // Recusado, nada se perde
  assert.equal((await db.all('SELECT id FROM imagens_dado WHERE ficha_id = ?', daAna.id)).length, 1);

  // No meio de um combate, não
  await db.run('INSERT INTO combates (campanha_id, nome, dados) VALUES (?, ?, ?)',
    c.id, 'Luta',JSON.stringify({ estado: 'andamento', participantes: [{ fichaId: daAna.id }] }));
  assert.equal((await api('DELETE', `/fichas/${daAna.id}`, ana.token)).status, 409);
  await db.run('DELETE FROM combates WHERE campanha_id = ?', c.id);

  assert.equal((await api('DELETE', `/fichas/${daAna.id}`, ana.token)).status, 204);
  assert.equal((await db.all('SELECT id FROM imagens_dado WHERE ficha_id = ?', daAna.id)).length, 0);
  assert.equal((await api('DELETE', `/fichas/${npc.id}`, mestre.token)).status, 204);
  // Pode criar outro depois
  assert.ok((await criar(ana, 'Nova')).id);
});
