// Contas, sessões, senha e limite de tentativas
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

const entrar = async (email, senha) => t.api('POST', '/auth/entrar', null, { email, senha, ...(await t.desafio()) });
// Conta nova espera o dono aprovar: aqui o dono aprova na hora e a conta entra
const cadastrar = async (email, nome = 'Conta') => {
  const r = await t.api('POST', '/auth/cadastro', null, { nome, email, senha: '12345678', ...(await t.desafio()) });
  assert.equal(r.status, 403);
  await t.db.run('UPDATE usuarios SET aprovado = 1 WHERE LOWER(email) = ?', email.toLowerCase());
  return entrar(email, '12345678');
};
const eu = (token) => t.api('GET', '/auth/eu', token);

describe('medida de tempo', () => {
  it('toda resposta traz o Server-Timing, e só a primeira marca instância nova', async () => {
    const pedir = () => fetch(`${t.url}/api/auth/config`);
    const [primeira, segunda] = [await pedir(), await pedir()];
    for (const r of [primeira, segunda]) {
      assert.match(r.headers.get('server-timing'), /^total;dur=[\d.]+, espera;dur=[\d.]+, banco;dur=[\d.]+, consultas;desc="\d+"/);
      assert.equal(r.headers.get('timing-allow-origin'), '*');
    }
    assert.ok(!segunda.headers.get('server-timing').includes('fria'));
    const comConsulta = await fetch(`${t.url}/api/auth/eu`, { headers: { Authorization: `Bearer ${dono.token}` } });
    assert.match(comConsulta.headers.get('server-timing'), /consultas;desc="[1-9]/);
  });
});

describe('preflight', () => {
  it('o navegador pode guardar a verificação por 2 horas', async () => {
    const r = await fetch(`${t.url}/api/campanhas`, {
      method: 'OPTIONS',
      headers: { Origin: 'https://site.exemplo', 'Access-Control-Request-Method': 'GET', 'Access-Control-Request-Headers': 'authorization' },
    });
    assert.equal(r.status, 204);
    assert.equal(r.headers.get('access-control-max-age'), '7200');
  });
});

describe('sessão', () => {
  it('sem token ou com token adulterado: 401', async () => {
    assert.equal((await eu()).status, 401);
    assert.equal((await eu(`${dono.token}x`)).status, 401);
  });

  it('conta de e-mail que se passa por outra cai quando a dona entra pelo Google', async () => {
    const intruso = await cadastrar('vitima@exemplo.test');
    assert.equal((await eu(intruso.corpo.token)).status, 200);

    const id = await t.auth.entrarComo({ googleSub: 'g-vitima', email: 'vitima@exemplo.test', nome: 'V', foto: '' });
    assert.equal((await eu(intruso.corpo.token)).status, 401);
    assert.equal((await entrar('vitima@exemplo.test', '12345678')).status, 401);

    const { sessao_versao: versao } = await t.db.get('SELECT sessao_versao FROM usuarios WHERE id = ?', id);
    assert.equal((await eu(t.auth.criarToken(id, versao))).status, 200);
  });

  it('senha provisória derruba a sessão antiga, sem derrubar a do dono', async () => {
    const conta = await cadastrar('provisoria@exemplo.test');
    const reset = await t.api('POST', `/contas/${conta.corpo.usuario.id}/senha`, dono.token);
    assert.equal(reset.status, 200);
    assert.equal(reset.corpo.senha.length, 10);
    assert.equal((await eu(conta.corpo.token)).status, 401);
    assert.equal((await eu(dono.token)).status, 200);
  });

  it('conta de e-mail com o e-mail do dono não vira dono', async () => {
    const outro = await t.auth.entrarComo({ googleSub: 'email:dono@exemplo.test', email: 'dono@exemplo.test', nome: 'Falso', foto: '' });
    assert.equal((await t.api('GET', '/contas/backup/indice', t.auth.criarToken(outro))).status, 403);
  });
});

describe('limite de senhas erradas', () => {
  it('a 6ª tentativa é barrada, com ou sem conta', async () => {
    for (let i = 0; i < 5; i += 1) assert.equal((await entrar('ninguem@exemplo.test', 'errada123')).status, 401);
    assert.equal((await entrar('ninguem@exemplo.test', 'errada123')).status, 429);
  });

  it('acertar zera a contagem, e a senha provisória libera quem parou', async () => {
    const conta = await cadastrar('esquecido@exemplo.test');
    for (let i = 0; i < 4; i += 1) await entrar('esquecido@exemplo.test', 'errada123');
    assert.equal((await entrar('esquecido@exemplo.test', '12345678')).status, 200);
    assert.equal((await entrar('esquecido@exemplo.test', 'errada123')).status, 401);

    for (let i = 0; i < 5; i += 1) await entrar('esquecido@exemplo.test', 'errada123');
    assert.equal((await entrar('esquecido@exemplo.test', '12345678')).status, 429);
    const { corpo } = await t.api('POST', `/contas/${conta.corpo.usuario.id}/senha`, dono.token);
    assert.equal((await entrar('esquecido@exemplo.test', corpo.senha)).status, 200);
  });
});
