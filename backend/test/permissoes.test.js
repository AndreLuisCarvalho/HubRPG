// O que o jogador (e quem é de fora) não pode ver nem mexer
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let dono;
let jogador;
let estranho;
let camp;

before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
  jogador = await t.conta('jogador');
  estranho = await t.conta('estranho');
  camp = (await t.api('POST', '/campanhas', dono.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
});
after(() => t.fechar());

const codigo = async () => (await t.db.get('SELECT codigo FROM campanhas WHERE id = ?', camp)).codigo;

describe('quem não é da campanha', () => {
  it('não lê nada dela', async () => {
    for (const lista of ['fichas', 'mapas', 'sessoes', 'itens', 'arquivos', 'combates']) {
      assert.equal((await t.api('GET', `/campanhas/${camp}/${lista}`, estranho.token)).status, 403, lista);
    }
  });

  it('sem login, 401', async () => {
    assert.equal((await t.api('GET', `/campanhas/${camp}/fichas`)).status, 401);
  });
});

describe('segredos do mestre', () => {
  it('jogador mexe na vida do monstro, sem ver o resto da ficha', async () => {
    const ficha = (await t.api('POST', `/campanhas/${camp}/fichas`, dono.token, {
      nome: 'Monstro', tipo: 'monstro', dados: { descricao: 'SEGREDO', pv: 10, pvMax: 10 },
    })).corpo.id;
    await t.api('POST', `/campanhas/${camp}/combates`, dono.token, {
      nome: 'C', dados: JSON.stringify({ estado: 'andamento', participantes: [{ id: 'a', fichaId: ficha }] }),
    });

    const vazio = await t.api('PUT', `/fichas/${ficha}`, jogador.token, { dados: {} });
    assert.equal(vazio.status, 200);
    assert.ok(!JSON.stringify(vazio.corpo).includes('SEGREDO'));
    const dano = await t.api('PUT', `/fichas/${ficha}`, jogador.token, { dados: { pv: 7 } });
    assert.equal(dano.corpo.dados.pv, 7);
    const doMestre = await t.api('PUT', `/fichas/${ficha}`, dono.token, { dados: {} });
    assert.equal(doMestre.corpo.dados.descricao, 'SEGREDO');
  });

  it('sessão chega ao jogador sem as anotações do mestre', async () => {
    await t.api('POST', `/campanhas/${camp}/sessoes`, dono.token, { titulo: 'Um', notas_mestre: 'SEGREDO' });
    const { status, corpo } = await t.api('GET', `/campanhas/${camp}/sessoes`, jogador.token);
    assert.equal(status, 200);
    assert.equal(corpo.length, 1);
    assert.ok(!JSON.stringify(corpo).includes('SEGREDO'));
  });

  it('item não liberado não aparece', async () => {
    await t.api('POST', `/campanhas/${camp}/itens`, dono.token, { nome: 'Escondido', dados: JSON.stringify({ liberado: false }) });
    await t.api('POST', `/campanhas/${camp}/itens`, dono.token, { nome: 'Liberado', dados: JSON.stringify({ liberado: true, notaMestre: 'SEGREDO' }) });
    const { corpo } = await t.api('GET', `/campanhas/${camp}/itens`, jogador.token);
    assert.deepEqual(corpo.map((i) => i.nome), ['Liberado']);
    assert.ok(!JSON.stringify(corpo).includes('SEGREDO'));
  });

  it('jogador não lê o roteiro nem cria combate', async () => {
    assert.equal((await t.api('GET', `/campanhas/${camp}/missoes`, jogador.token)).status, 403);
    assert.equal((await t.api('POST', `/campanhas/${camp}/combates`, jogador.token, { nome: 'X' })).status, 403);
  });

  it('jogador não abre as contas', async () => {
    assert.equal((await t.api('POST', `/contas/${estranho.id}/bloquear`, jogador.token)).status, 403);
  });

  it('arquivo com senha barra a 6ª tentativa do jogador, não a do mestre', async () => {
    const arquivo = (await t.api('POST', `/campanhas/${camp}/arquivos`, dono.token, {
      titulo: 'A', dados: JSON.stringify({ liberado: true, senha: 'chave' }),
    })).corpo.id;
    for (let i = 0; i < 5; i += 1) await t.api('POST', `/arquivos/${arquivo}/destrancar`, jogador.token, { senha: 'x' });
    assert.equal((await t.api('POST', `/arquivos/${arquivo}/destrancar`, jogador.token, { senha: 'chave' })).status, 429);
    assert.equal((await t.api('POST', `/arquivos/${arquivo}/destrancar`, dono.token, { senha: 'chave' })).corpo.certo, true);
  });
});

describe('remover e bloquear', () => {
  it('o mestre remove e o código da campanha muda', async () => {
    const antigo = await codigo();
    const saiu = await t.api('DELETE', `/campanhas/${camp}/membros/${jogador.id}`, dono.token);
    assert.notEqual(saiu.corpo.codigo, antigo);
    assert.equal(saiu.corpo.codigo, await codigo());
    assert.equal((await t.api('POST', '/campanhas/entrar', jogador.token, { codigo: antigo })).status, 404);
    await t.api('POST', '/campanhas/entrar', jogador.token, { codigo: saiu.corpo.codigo });
  });

  it('sair sozinho não muda o código', async () => {
    const antes = await codigo();
    assert.equal((await t.api('DELETE', `/campanhas/${camp}/membros/${jogador.id}`, jogador.token)).status, 204);
    assert.equal(await codigo(), antes);
    await t.api('POST', '/campanhas/entrar', jogador.token, { codigo: antes });
  });

  it('bloquear a conta mantém o agente dela', async () => {
    const agente = (await t.api('POST', `/campanhas/${camp}/fichas`, jogador.token, { nome: 'Agente' })).corpo.id;
    assert.equal((await t.api('POST', `/contas/${jogador.id}/bloquear`, dono.token)).status, 204);
    assert.equal((await t.db.get('SELECT dono_id FROM fichas WHERE id = ?', agente)).dono_id, jogador.id);
    assert.equal((await t.api('GET', '/auth/eu', jogador.token)).status, 401);
  });
});
