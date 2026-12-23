import test from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

test('personagem em campanha: uma por vez, fora do limite, e livre de novo quando o agente some', async (t) => {
  const { api, conta, db, fechar } = await subirApi();
  t.after(fechar);
  const mestre = await conta('mestre');
  const ana = await conta('ana');
  const mesa = async (nome) => {
    const c = (await api('POST', '/campanhas', mestre.token, { nome, sistema_id: 'ordem-paranormal' })).corpo;
    await db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", c.id, ana.id);
    return c;
  };
  const criar = (nome) => api('POST', '/meus-personagens', ana.token, { nome, dados: {} });
  const lista = async () => (await api('GET', '/meus-personagens', ana.token)).corpo;
  const enviar = (c, p) => api('POST', `/campanhas/${c.id}/envios`, ana.token, { personagemId: p.id });
  const aceitar = async (c) => {
    const [pedido] = (await api('GET', `/campanhas/${c.id}/envios`, mestre.token)).corpo;
    return api('POST', `/campanhas/${c.id}/envios/${pedido.id}/aceitar`, mestre.token);
  };

  const um = await mesa('Um');
  const dois = await mesa('Dois');
  const lia = (await criar('Lia')).corpo;

  // Esperando nas duas: quem aceita primeiro leva, e o outro pedido some
  await enviar(um, lia);
  await enviar(dois, lia);
  assert.equal((await aceitar(um)).status, 204);
  assert.deepEqual((await api('GET', `/campanhas/${dois.id}/envios`, mestre.token)).corpo, []);
  assert.equal((await enviar(dois, lia)).status, 409);
  assert.equal((await api('DELETE', `/meus-personagens/${lia.id}`, ana.token)).status, 409);
  assert.equal((await api('PUT', `/meus-personagens/${lia.id}`, ana.token, { nome: 'Outra' })).status, 409);

  // Não conta no limite: ainda cabem três livres
  for (const nome of ['A', 'B', 'C']) assert.equal((await criar(nome)).status, 201);
  assert.equal((await criar('D')).status, 409);

  // Agente apagado: volta livre, mesmo passando de três
  const naCampanha = async () => (await lista()).find((p) => p.id === lia.id).campanha;
  assert.equal((await api('DELETE', `/fichas/${(await naCampanha()).fichaId}`, mestre.token)).status, 204);
  assert.equal(await naCampanha(), null);
  assert.equal((await lista()).length, 4);
  assert.equal((await criar('D')).status, 409);

  // Sair da campanha
  await enviar(um, lia);
  assert.equal((await aceitar(um)).status, 204);
  assert.equal((await naCampanha()).nome, 'Um');
  await api('DELETE', `/campanhas/${um.id}/membros/${ana.id}`, mestre.token);
  assert.equal(await naCampanha(), null);

  // Campanha apagada
  await enviar(dois, lia);
  assert.equal((await aceitar(dois)).status, 204);
  assert.equal((await naCampanha()).nome, 'Dois');
  assert.equal((await api('DELETE', `/campanhas/${dois.id}`, mestre.token)).status, 204);
  assert.equal(await naCampanha(), null);
});
