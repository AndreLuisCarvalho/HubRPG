// Entrar com nome + código de 6 dígitos (só o dono gera): prazo, renovação, cancelamento e trava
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

const entrar = (nome, codigo) => t.api('POST', '/auth/codigo', null, { nome, codigo });
const gerar = (nome) => t.api('POST', '/contas/codigo', dono.token, { nome });
const errado = (codigo) => (codigo === '000000' ? '111111' : '000000');

describe('código de acesso', () => {
  it('o dono gera e a pessoa entra com o nome (sem ligar para acento ou maiúscula)', async () => {
    const { status, corpo } = await gerar('João do Switch');
    assert.equal(status, 201);
    assert.match(corpo.codigo, /^\d{6}$/);
    const r = await entrar('  joao DO switch ', corpo.codigo);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.usuario.nome, 'João do Switch');
    assert.equal(r.corpo.usuario.comGoogle, false);
    assert.equal(r.corpo.usuario.dono, false);
    assert.equal((await t.api('GET', '/auth/eu', r.corpo.token)).status, 200);
    assert.equal((await t.api('PUT', '/conta/senha', r.corpo.token, { nova: '12345678' })).status, 400);
    assert.equal((await gerar('joao do switch')).status, 409);
  });

  it('só o dono gera, e nunca para a própria conta', async () => {
    const outra = await t.conta('outra');
    assert.equal((await t.api('POST', '/contas/codigo', outra.token, { nome: 'X y' })).status, 403);
    assert.equal((await t.api('POST', `/contas/${dono.id}/codigo`, dono.token, {})).status, 400);
  });

  it('vencido derruba a sessão do código, renovar devolve; a do Google não cai', async () => {
    const amigo = await t.conta('amigo');
    const { corpo } = await t.api('POST', `/contas/${amigo.id}/codigo`, dono.token, {});
    const { token } = (await entrar('amigo', corpo.codigo)).corpo;
    await t.db.run('UPDATE usuarios SET codigo_vence = 1 WHERE id = ?', amigo.id);
    assert.equal((await t.api('GET', '/auth/eu', token)).status, 401);
    assert.equal((await t.api('GET', '/auth/eu', amigo.token)).status, 200);
    assert.equal((await entrar('amigo', corpo.codigo)).status, 403);
    assert.equal((await t.api('POST', `/contas/${amigo.id}/codigo/renovar`, dono.token)).status, 200);
    assert.equal((await entrar('amigo', corpo.codigo)).status, 200);
    assert.equal((await t.api('GET', '/auth/eu', token)).status, 200);
  });

  it('código novo ou cancelado derruba quem entrou com o anterior', async () => {
    const { id, codigo } = (await gerar('Troca')).corpo;
    const { token } = (await entrar('troca', codigo)).corpo;
    const novo = (await t.api('POST', `/contas/${id}/codigo`, dono.token, {})).corpo;
    assert.equal((await t.api('GET', '/auth/eu', token)).status, 401);
    const outro = (await entrar('troca', novo.codigo)).corpo.token;
    assert.equal((await t.api('DELETE', `/contas/${id}/codigo`, dono.token)).status, 204);
    assert.equal((await t.api('GET', '/auth/eu', outro)).status, 401);
    assert.equal((await entrar('troca', novo.codigo)).status, 401);
  });

  it('apelido novo não muda o nome de entrar; conta pendente é aprovada e a bloqueada recusada', async () => {
    const { id, codigo } = (await gerar('Nome Antigo')).corpo;
    const { token } = (await entrar('nome antigo', codigo)).corpo;
    const perfil = await t.api('PUT', '/conta/perfil', token, { nome: 'Apelido' });
    assert.equal(typeof perfil.corpo.usuario.porCodigo, 'number');
    await t.db.run('UPDATE usuarios SET aprovado = 0 WHERE id = ?', id);
    const novo = (await t.api('POST', `/contas/${id}/codigo`, dono.token, {})).corpo;
    assert.equal(novo.nome, 'Nome Antigo');
    const r = await entrar('nome antigo', novo.codigo);
    assert.equal((await t.api('GET', '/auth/eu', r.corpo.token)).status, 200);
    const { exp } = JSON.parse(Buffer.from(r.corpo.token.split('.')[0], 'base64url'));
    assert.ok(exp > Date.now() + 29 * 86_400_000);
    await t.db.run('UPDATE usuarios SET bloqueado = 1 WHERE id = ?', id);
    assert.equal((await t.api('POST', `/contas/${id}/codigo`, dono.token, {})).status, 400);
  });

  it('5 erros travam por 15 minutos; o dono renova e destrava', async () => {
    const { id, codigo } = (await gerar('Errante')).corpo;
    for (let i = 0; i < 5; i += 1) assert.equal((await entrar('errante', errado(codigo))).status, 401);
    assert.equal((await entrar('errante', codigo)).status, 429);
    await t.db.run('UPDATE usuarios SET codigo_erros = 20 WHERE id = ?', id);
    await t.db.run('DELETE FROM tentativas');
    assert.equal((await entrar('errante', codigo)).status, 429);
    assert.equal((await t.api('GET', '/contas/central/resumo', dono.token)).corpo.codigosTravados, 1);
    await t.api('POST', `/contas/${id}/codigo/renovar`, dono.token);
    assert.equal((await entrar('errante', codigo)).status, 200);
  });
});
