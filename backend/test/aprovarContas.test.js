// Conta nova espera o dono aprovar; o dono remove contas (e os agentes delas)
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let dono;
before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
});
after(() => t.fechar());

const cadastro = async (email) => t.api('POST', '/auth/cadastro', null, { nome: 'Nova', email, senha: '12345678', ...(await t.desafio()) });
const entrar = async (email) => t.api('POST', '/auth/entrar', null, { email, senha: '12345678', ...(await t.desafio()) });

describe('aprovação de contas', () => {
  it('conta nova não entra até o dono aprovar', async () => {
    assert.equal((await cadastro('nova@exemplo.test')).status, 403);
    assert.equal((await entrar('nova@exemplo.test')).status, 403);
    const { id } = await t.db.get("SELECT id FROM usuarios WHERE email = 'nova@exemplo.test'");
    const lista = (await t.api('GET', '/contas', dono.token)).corpo.contas;
    assert.equal(lista.find((c) => c.id === id).aprovado, 0);

    assert.equal((await t.api('POST', `/contas/${id}/aprovar`, dono.token)).status, 204);
    assert.equal((await entrar('nova@exemplo.test')).status, 200);
  });

  it('só o dono aprova', async () => {
    const outra = await t.conta('outra');
    assert.equal((await t.api('POST', `/contas/${outra.id}/aprovar`, outra.token)).status, 403);
  });
});

describe('remover conta', () => {
  it('apaga a conta e os agentes dela, mas não a de mestre de campanha', async () => {
    const mestre = await t.conta('mestre');
    const jogador = await t.conta('jogador');
    const camp = (await t.api('POST', '/campanhas', mestre.token, { nome: 'C' })).corpo.id;
    await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
    const ficha = (await t.api('POST', `/campanhas/${camp}/fichas`, mestre.token, { nome: 'Agente', tipo: 'jogador', dono_id: jogador.id, dados: {} })).corpo.id;

    assert.equal((await t.api('DELETE', `/contas/${mestre.id}`, dono.token)).status, 400);
    assert.equal((await t.api('DELETE', `/contas/${jogador.id}`, dono.token)).status, 204);
    assert.equal(await t.db.get('SELECT id FROM usuarios WHERE id = ?', jogador.id), undefined);
    assert.equal(await t.db.get('SELECT id FROM fichas WHERE id = ?', ficha), undefined);
    assert.equal(await t.db.get('SELECT 1 FROM membros WHERE usuario_id = ?', jogador.id), undefined);
    assert.equal((await t.api('DELETE', `/contas/${dono.id}`, dono.token)).status, 400);
  });
});
