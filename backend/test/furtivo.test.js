// Furtividade: o medidor de ruído é do mestre; o barulho do grupo o faz subir por uma linha do registro que o servidor confere
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

let t;
let mestre;
let jogador;
let camp;

before(async () => {
  t = await subirApi();
  mestre = await t.conta('mestre');
  jogador = await t.conta('jogador');
  camp = (await t.api('POST', '/campanhas', mestre.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
});
after(() => t.fechar());

const lerDados = (c) => (typeof c.dados === 'string' ? JSON.parse(c.dados) : c.dados);
const ficha = async (nome, tipo, dono = null) => Number((await t.db.run("INSERT INTO fichas (campanha_id, tipo, nome, dados, dono_id) VALUES (?, ?, ?, '{}', ?)", camp, tipo, nome, dono)).lastInsertRowid);

describe('furtividade: medidor de ruído', () => {
  let combate;
  const doBanco = async () => JSON.parse((await t.db.get('SELECT dados FROM combates WHERE id = ?', combate)).dados);
  const salvar = (token, dados) => t.api('PUT', `/combates/${combate}`, token, { dados: JSON.stringify(dados) });
  const linha = (id, extra) => ({ id, rodada: 1, tipo: 'acao', texto: 'barulho', textoJogadores: 'barulho', carimbo: null, ...(extra && { dados: extra }) });

  before(async () => {
    const agente = await ficha('Ana', 'jogador', jogador.id);
    combate = (await t.api('POST', `/campanhas/${camp}/combates`, mestre.token, {
      nome: 'Infiltração',
      dados: JSON.stringify({
        estado: 'andamento', rodada: 1, vez: 'a0', log: [], furtivo: { ruido: 0 },
        participantes: [{ id: 'a0', lado: 'agentes', fichaId: agente, iniciativa: 10 }],
      }),
    })).corpo.id;
  });

  it('o jogador vê o medidor, mas não o muda direto', async () => {
    const d = await doBanco();
    const r = await salvar(jogador.token, { ...d, furtivo: { ruido: 0, ativo: false }, tipo: 'normal' });
    assert.equal(r.status, 200);
    assert.deepEqual((await doBanco()).furtivo, { ruido: 0 });
  });

  it('o barulho do grupo, numa linha do registro, sobe o medidor (no máximo a 3)', async () => {
    let d = await doBanco();
    await salvar(jogador.token, { ...d, log: [linha('r1', { ruido: 1 })] });
    assert.equal((await doBanco()).furtivo.ruido, 1);
    d = await doBanco();
    await salvar(jogador.token, { ...d, log: [...d.log, linha('r2', { ruido: 3 })] });
    assert.equal((await doBanco()).furtivo.ruido, 3);
  });

  it('valor inválido não conta e a mesma linha não soma duas vezes', async () => {
    const mestreSalva = await doBanco();
    await salvar(mestre.token, { ...mestreSalva, furtivo: { ruido: 0 } });
    let d = await doBanco();
    await salvar(jogador.token, { ...d, log: [...d.log, linha('r3', { ruido: 'muito' }), linha('r4', { ruido: -5 })] });
    assert.equal((await doBanco()).furtivo.ruido, 0);
    await salvar(jogador.token, { ...d, log: [...d.log, linha('r5', { ruido: 1 })] });
    d = await doBanco();
    await salvar(jogador.token, { ...d });
    assert.equal((await doBanco()).furtivo.ruido, 1);
  });

  it('o mestre ajusta o medidor e desliga a furtividade', async () => {
    let d = await doBanco();
    await salvar(mestre.token, { ...d, furtivo: { ruido: 2 } });
    assert.equal((await doBanco()).furtivo.ruido, 2);
    d = await doBanco();
    const { furtivo: _f, ...semFurtivo } = d;
    await salvar(mestre.token, semFurtivo);
    assert.equal((await doBanco()).furtivo, undefined);
  });

  it('sem furtividade ligada, o barulho do jogador não cria medidor', async () => {
    const d = await doBanco();
    await salvar(jogador.token, { ...d, log: [...d.log, linha('r6', { ruido: 2 })], furtivo: { ruido: 3 } });
    assert.equal((await doBanco()).furtivo, undefined);
  });
});

describe('furtividade: planta em grade', () => {
  let combate;
  const doBanco = async () => JSON.parse((await t.db.get('SELECT dados FROM combates WHERE id = ?', combate)).dados);
  const mover = async (id, pos, token = jogador.token) => {
    const d = await doBanco();
    await t.api('PUT', `/combates/${combate}`, token, { dados: JSON.stringify({ ...d, participantes: d.participantes.map((p) => (p.id === id ? { ...p, pos, olhar: 4 } : p)) }) });
    return (await doBanco()).participantes.find((p) => p.id === id);
  };

  before(async () => {
    const ana = await ficha('Ana2', 'jogador', jogador.id);
    const bruno = await ficha('Bruno2', 'jogador');
    const guarda = await ficha('Guarda', 'monstro');
    combate = (await t.api('POST', `/campanhas/${camp}/combates`, mestre.token, {
      nome: 'Planta',
      dados: JSON.stringify({
        estado: 'andamento', rodada: 1, vez: 'ana', log: [],
        furtivo: { ruido: 0, mapa: { l: 16, a: 10, paredes: ['3,3'], portas: [], esconderijos: [] } },
        participantes: [
          { id: 'ana', lado: 'agentes', fichaId: ana, pos: { x: 1, y: 1 } },
          { id: 'bru', lado: 'agentes', fichaId: bruno, pos: { x: 1, y: 5 } },
          { id: 'g1', lado: 'ameacas', fichaId: guarda, pos: { x: 8, y: 8 }, olhar: 0 },
        ],
      }),
    })).corpo.id;
  });

  it('o jogador anda com o próprio agente até 6 casas', async () => {
    assert.deepEqual((await mover('ana', { x: 5, y: 3 })).pos, { x: 5, y: 3 });
  });

  it('não anda mais que 6 casas, nem sobre parede, nem para fora da planta', async () => {
    assert.deepEqual((await mover('ana', { x: 15, y: 3 })).pos, { x: 5, y: 3 });
    assert.deepEqual((await mover('ana', { x: 3, y: 3 })).pos, { x: 5, y: 3 });
    assert.deepEqual((await mover('ana', { x: -1, y: 3 })).pos, { x: 5, y: 3 });
  });

  it('não move agente de outro jogador nem o guarda, nem muda para onde ele olha', async () => {
    assert.deepEqual((await mover('bru', { x: 2, y: 5 })).pos, { x: 1, y: 5 });
    const g = await mover('g1', { x: 8, y: 7 });
    assert.deepEqual(g.pos, { x: 8, y: 8 });
    assert.equal(g.olhar, 0);
  });

  it('o mestre move qualquer um para qualquer lugar', async () => {
    assert.deepEqual((await mover('g1', { x: 12, y: 2 }, mestre.token)).pos, { x: 12, y: 2 });
  });

  it('a isca sonora do jogador vira um ponto na planta, só em casa livre', async () => {
    const mandar = async (isca) => {
      const d = await doBanco();
      const linha = { id: `l${Math.random()}`, tipo: 'acao', texto: 'isca', dados: { isca } };
      await t.api('PUT', `/combates/${combate}`, jogador.token, { dados: JSON.stringify({ ...d, log: [...(d.log ?? []), linha] }) });
      return (await doBanco()).furtivo.isca;
    };
    assert.deepEqual(await mandar({ x: 6, y: 4 }), { x: 6, y: 4 });
    assert.deepEqual(await mandar({ x: 3, y: 3 }), { x: 6, y: 4 });    // parede
    assert.deepEqual(await mandar({ x: 40, y: 4 }), { x: 6, y: 4 });   // fora da planta
  });

  it('o jogador não põe a isca direto no medidor', async () => {
    const d = await doBanco();
    await t.api('PUT', `/combates/${combate}`, jogador.token, { dados: JSON.stringify({ ...d, furtivo: { ...d.furtivo, isca: { x: 0, y: 0 } } }) });
    assert.deepEqual((await doBanco()).furtivo.isca, { x: 6, y: 4 });
  });

  it('o agente esconde o corpo de um guarda caído num esconderijo perto, e só nele', async () => {
    const base = await doBanco();
    const mapa = { ...base.furtivo.mapa, esconderijos: ['7,4'] };
    const partic = base.participantes.map((p) => (p.id === 'g1' ? { ...p, pos: { x: 6, y: 3 } } : p));
    await t.api('PUT', `/combates/${combate}`, mestre.token, { dados: JSON.stringify({ ...base, participantes: partic, furtivo: { ...base.furtivo, mapa, caidos: ['g1'] } }) });
    const arrastar = async (x, y, id = 'g1') => {
      const d = await doBanco();
      const linha = { id: `c${Math.random()}`, tipo: 'acao', texto: 'corpo', dados: { corpo: { id, x, y } } };
      await t.api('PUT', `/combates/${combate}`, jogador.token, { dados: JSON.stringify({ ...d, log: [...(d.log ?? []), linha] }) });
      return (await doBanco()).participantes.find((p) => p.id === id).pos;
    };
    assert.deepEqual(await arrastar(5, 2), { x: 6, y: 3 });   // não é esconderijo
    assert.deepEqual(await arrastar(7, 4), { x: 7, y: 4 });
  });

  it('não esconde quem não caiu', async () => {
    const d = await doBanco();
    await t.api('PUT', `/combates/${combate}`, mestre.token, { dados: JSON.stringify({ ...d, furtivo: { ...d.furtivo, caidos: [] }, participantes: d.participantes.map((p) => (p.id === 'g1' ? { ...p, pos: { x: 6, y: 3 } } : p)) }) });
    const linha = { id: 'x1', tipo: 'acao', texto: 'corpo', dados: { corpo: { id: 'g1', x: 7, y: 4 } } };
    const atual = await doBanco();
    await t.api('PUT', `/combates/${combate}`, jogador.token, { dados: JSON.stringify({ ...atual, log: [...(atual.log ?? []), linha] }) });
    assert.deepEqual((await doBanco()).participantes.find((p) => p.id === 'g1').pos, { x: 6, y: 3 });
  });
});
