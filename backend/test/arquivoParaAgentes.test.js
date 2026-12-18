// Arquivo liberado só para alguns agentes: os outros jogadores nem sabem que ele existe
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let dono;
let ana;
let bruno;
let camp;

before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
  ana = await t.conta('ana');
  bruno = await t.conta('bruno');
  camp = (await t.api('POST', '/campanhas', dono.token, { nome: 'Teste' })).corpo.id;
  for (const j of [ana, bruno]) {
    await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, j.id);
  }
});
after(() => t.fechar());

describe('arquivo para agentes escolhidos', () => {
  it('só quem tem o agente marcado vê; sem marcados vale para todos', async () => {
    const agente = async (nome, conta) => (await t.api('POST', `/campanhas/${camp}/fichas`, dono.token, { nome, tipo: 'jogador', dono_id: conta.id, dados: {} })).corpo.id;
    const fAna = await agente('Ana', ana);
    await agente('Bruno', bruno);

    const criar = async (para) => (await t.api('POST', `/campanhas/${camp}/arquivos`, dono.token, {
      titulo: 'Mensagem', conteudo: 'oi', dados: JSON.stringify({ tipo: 'texto', liberado: true, para }),
    })).corpo.id;
    const soAna = await criar([fAna]);
    const todos = await criar([]);

    const ids = async (conta) => (await t.api('GET', `/campanhas/${camp}/arquivos`, conta.token)).corpo.map((a) => a.id);
    assert.deepEqual(await ids(ana), [soAna, todos]);
    assert.deepEqual(await ids(bruno), [todos]);
    assert.equal((await t.api('GET', `/arquivos/${soAna}`, bruno.token)).status, 404);
    assert.equal((await t.api('GET', `/arquivos/${soAna}`, ana.token)).status, 200);
    assert.equal((await t.api('GET', `/campanhas/${camp}/arquivos`, dono.token)).corpo.length, 2);
  });
});
