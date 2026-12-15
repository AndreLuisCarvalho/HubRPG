// Central do dono: erros agrupados, privacidade do que é guardado e acesso só do dono
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let dono;
let jogador;

before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');   // e-mail dono@exemplo.test = DONO_EMAIL
  jogador = await t.conta('jogador');
});
after(() => t.fechar());

const erro = (extra = {}) => ({
  mensagem: 'Cannot read properties of undefined (reading nome)',
  pilha: 'TypeError: x\n    at Ficha (a.js:1:1)\n    at B (b.js:2:2)',
  pagina: '/campanha/89bd2bb365b0caf5798f865453b0d2a4/combate',
  navegador: 'Teste',
  ...extra,
});

describe('erros do site', () => {
  it('sem login não grava', async () => {
    assert.equal((await t.api('POST', '/erros', null, erro())).status, 401);
  });

  it('erros iguais viram uma linha com contador', async () => {
    await t.api('POST', '/erros', jogador.token, erro());
    await t.api('POST', '/erros', jogador.token, erro());
    await t.api('POST', '/erros', dono.token, erro());
    const { corpo } = await t.api('GET', '/contas/central', dono.token);
    assert.equal(corpo.errosLista.length, 1);
    assert.equal(corpo.errosLista[0].vezes, 3);
    assert.equal(corpo.errosLista[0].contas, 2);
  });

  it('não guarda o código da campanha, e-mails nem números longos', async () => {
    await t.api('POST', '/erros', jogador.token, erro({ mensagem: 'falha de ana@x.com na ficha 12345', pilha: '' }));
    const { corpo } = await t.api('GET', '/contas/central', dono.token);
    const texto = JSON.stringify(corpo.errosLista);
    assert.ok(!texto.includes('89bd2bb3'));
    assert.ok(!texto.includes('ana@x.com'));
    assert.ok(!texto.includes('12345'));
    assert.ok(corpo.errosLista.some((e) => e.pagina === '/campanha/<codigo>/combate'));
  });

  it('resolvido some e volta se acontecer de novo', async () => {
    const { corpo } = await t.api('GET', '/contas/central', dono.token);
    const id = corpo.errosLista.find((e) => e.vezes >= 3).id;
    await t.api('POST', `/contas/central/erros/${id}/resolver`, dono.token);
    assert.ok(!(await t.api('GET', '/contas/central', dono.token)).corpo.errosLista.some((e) => e.id === id));
    await t.api('POST', '/erros', jogador.token, erro());
    assert.ok((await t.api('GET', '/contas/central', dono.token)).corpo.errosLista.some((e) => e.id === id));
  });
});

describe('só o dono', () => {
  it('jogador não abre a central nem marca nada', async () => {
    for (const [m, c] of [['GET', '/contas/central'], ['GET', '/contas/central/resumo'],
      ['POST', '/contas/central/backup-feito'], ['POST', '/contas/central/erros/resolver-todos']]) {
      assert.equal((await t.api(m, c, jogador.token)).status, 403, c);
    }
  });
});

describe('backup', () => {
  it('sem backup registrado está atrasado; depois de registrar, não', async () => {
    assert.equal((await t.api('GET', '/contas/central/resumo', dono.token)).corpo.backup.atrasado, true);
    await t.api('POST', '/contas/central/backup-feito', dono.token);
    const { corpo } = await t.api('GET', '/contas/central/resumo', dono.token);
    assert.equal(corpo.backup.atrasado, false);
    assert.equal(corpo.backup.dias, 0);
  });
});

describe('armazenamento', () => {
  it('traz o tamanho e as maiores tabelas', async () => {
    const { corpo } = await t.api('GET', '/contas/central', dono.token);
    assert.ok(corpo.armazenamento.total > 0);
    assert.ok(corpo.armazenamento.maiores.length > 0);
  });
});
