import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('envio de personagem: o mestre aceita ou recusa e a campanha recebe uma cópia', async (t) => {
  const { api, conta, db, fechar } = await subirApi();
  t.after(fechar);
  const mestre = await conta('mestre');
  const ana = await conta('ana');
  const fora = await conta('fora');
  const c = (await api('POST', '/campanhas', mestre.token, { nome: 'Mesa', sistema_id: 'ordem-paranormal' })).corpo;
  await db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", c.id, ana.id);
  let p = (await api('POST', '/meus-personagens', ana.token, { nome: 'Lia', dados: { classe: 'ocultista', nex: 5 } })).corpo;
  const base = `/campanhas/${c.id}/envios`;

  assert.equal((await api('POST', base, fora.token, { personagemId: p.id })).status, 403);
  assert.equal((await api('POST', base, mestre.token, { personagemId: p.id })).status, 403);
  assert.equal((await api('POST', base, ana.token, { personagemId: 999 })).status, 404);

  assert.equal((await api('POST', base, ana.token, { personagemId: p.id })).status, 201);
  let [pedido] = (await api('GET', base, mestre.token)).corpo;
  assert.equal(pedido.classe, 'ocultista');
  assert.equal((await api('POST', `${base}/${pedido.id}/aceitar`, ana.token)).status, 403);

  assert.equal((await api('POST', `${base}/${pedido.id}/recusar`, mestre.token)).status, 204);
  assert.deepEqual((await api('GET', base, mestre.token)).corpo, []);
  assert.equal((await api('GET', base, ana.token)).corpo[0].recusado, true);

  // Enviar de novo troca o recusado; o que o mestre aceita vira o agente do jogador
  await api('POST', base, ana.token, { personagemId: p.id });
  [pedido] = (await api('GET', base, mestre.token)).corpo;
  const toques = await Promise.all([1, 2].map(() => api('POST', `${base}/${pedido.id}/aceitar`, mestre.token)));
  assert.ok(toques.some((r) => r.status === 204));
  const fichas = (await api('GET', `/campanhas/${c.id}/fichas?tipo=jogador`, ana.token)).corpo;
  assert.equal(fichas.length, 1);
  assert.equal(fichas[0].dono_id, ana.id);
  assert.equal(fichas[0].dados.nex, 5);
  assert.equal((await api('GET', '/meus-personagens', ana.token)).corpo.length, 1);
  assert.equal((await api('POST', base, ana.token, { personagemId: p.id })).status, 409);
  const [naMesa] = (await api('GET', '/meus-personagens', ana.token)).corpo;
  assert.equal(naMesa.campanha.nome, 'Mesa');
  assert.equal(naMesa.campanha.fichaId, fichas[0].id);

  // Desistir é só de quem enviou; e um agente criado por outro caminho esconde o pedido
  // (com outro personagem: o primeiro agora está na campanha)
  p = (await api('POST', '/meus-personagens', ana.token, { nome: 'Rui', dados: {} })).corpo;
  const c2 = (await api('POST', '/campanhas', mestre.token, { nome: 'Outra', sistema_id: 'ordem-paranormal' })).corpo;
  await db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", c2.id, ana.id);
  const base2 = `/campanhas/${c2.id}/envios`;
  await api('POST', base2, ana.token, { personagemId: p.id });
  [pedido] = (await api('GET', base2, ana.token)).corpo;
  assert.equal((await api('DELETE', `${base2}/${pedido.id}`, mestre.token)).status, 404);
  assert.equal((await api('DELETE', `${base2}/${pedido.id}`, ana.token)).status, 204);
  assert.deepEqual((await api('GET', base2, mestre.token)).corpo, []);

  await api('POST', base2, ana.token, { personagemId: p.id });
  await api('POST', `/campanhas/${c2.id}/fichas`, ana.token, { nome: 'Feito na mesa', tipo: 'jogador', dados: {} });
  assert.deepEqual((await api('GET', base2, mestre.token)).corpo, []);
  assert.deepEqual((await api('GET', base2, ana.token)).corpo, []);
});
