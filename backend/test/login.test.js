// Contas e sessões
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

  it('conta antiga de e-mail passa para o Google com o mesmo e-mail, e a sessão antiga cai', async () => {
    const antiga = await t.auth.entrarComo({ googleSub: 'email:vitima@exemplo.test', email: 'vitima@exemplo.test', nome: 'V', foto: '' });
    const token = t.auth.criarToken(antiga);
    assert.equal((await eu(token)).status, 200);

    const id = await t.auth.entrarComo({ googleSub: 'g-vitima', email: 'vitima@exemplo.test', nome: 'V', foto: '' });
    assert.equal(id, antiga);
    assert.equal((await eu(token)).status, 401);
  });

  it('conta de e-mail com o e-mail do dono não vira dono', async () => {
    const outro = await t.auth.entrarComo({ googleSub: 'email:dono@exemplo.test', email: 'dono@exemplo.test', nome: 'Falso', foto: '' });
    assert.equal((await t.api('GET', '/contas/backup/indice', t.auth.criarToken(outro))).status, 403);
  });
});

describe('e-mail e senha saíram do site', () => {
  it('as rotas não existem mais', async () => {
    for (const rota of ['/auth/cadastro', '/auth/entrar', '/auth/esqueci']) {
      const r = await t.api('POST', rota, null, { nome: 'N', email: 'n@exemplo.test', senha: '12345678' });
      assert.ok(r.status >= 400, rota);
      assert.ok(!r.corpo?.token, rota);
    }
    assert.equal(await t.db.get("SELECT id FROM usuarios WHERE email = 'n@exemplo.test'"), undefined);
  });
});
