// Combate furtivo (mapa de zonas): névoa para o jogador, e só ele anda com o próprio agente, para uma zona ligada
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

describe('combate furtivo: mapa de zonas', () => {
  let combate;
  let zonas;
  const doJogador = async () => lerDados((await t.api('GET', `/campanhas/${camp}/combates`, jogador.token)).corpo.find((x) => x.id === combate));
  const doBanco = async () => JSON.parse((await t.db.get('SELECT dados FROM combates WHERE id = ?', combate)).dados);
  const salvar = (token, dados) => t.api('PUT', `/combates/${combate}`, token, { dados: JSON.stringify(dados) });

  before(async () => {
    const ana = await ficha('Ana', 'jogador', jogador.id);
    const bruno = await ficha('Bruno', 'jogador');
    const guarda1 = await ficha('Guarda 1', 'monstro');
    const guarda2 = await ficha('Guarda 2', 'monstro');
    zonas = [
      { id: 'z1', nome: 'Entrada', luz: 'penumbra', esconderijos: 1, liga: ['z2'] },
      { id: 'z2', nome: 'Corredor', luz: 'escuro', esconderijos: 2, liga: ['z1', 'z3'] },
      { id: 'z3', nome: 'Sala dos guardas', luz: 'claro', esconderijos: 0, liga: ['z2', 'z4'] },
      { id: 'z4', nome: 'Cofre', luz: 'claro', esconderijos: 0, liga: ['z3'] },
    ];
    const participantes = [
      { id: 'ana', lado: 'agentes', fichaId: ana, zona: 'z1' },
      { id: 'bru', lado: 'agentes', fichaId: bruno, zona: 'z1' },
      { id: 'g1', lado: 'ameacas', fichaId: guarda1, zona: 'z1' },
      { id: 'g2', lado: 'ameacas', fichaId: guarda2, zona: 'z3' },
    ];
    combate = (await t.api('POST', `/campanhas/${camp}/combates`, mestre.token, {
      nome: 'Infiltração',
      dados: JSON.stringify({ estado: 'andamento', rodada: 1, tipo: 'furtivo', zonas, conhecidas: ['z1'], participantes }),
    })).corpo.id;
  });

  it('o jogador só vê zonas visitadas e, das vizinhas, a saída', async () => {
    const d = await doJogador();
    assert.deepEqual(d.zonas.map((z) => z.id), ['z1', 'z2']);
    assert.equal(d.zonas.find((z) => z.id === 'z1').nome, 'Entrada');
    const saida = d.zonas.find((z) => z.id === 'z2');
    assert.equal(saida.desconhecida, true);
    assert.equal(saida.nome, undefined);
    assert.equal(saida.esconderijos, undefined);
    assert.deepEqual(saida.liga, ['z1']);
  });

  it('só vê as ameaças que estão numa zona com agente (as outras viram sombra, sem zona)', async () => {
    const d = await doJogador();
    const g1 = d.participantes.find((p) => p.id === 'g1');
    const g2 = d.participantes.find((p) => p.id === 'g2');
    assert.equal(g1.zona, 'z1');
    assert.notEqual(g1.sombra, true);
    assert.equal(g2.sombra, true);
    assert.equal(g2.zona, undefined);
    assert.equal(g2.nome, '?');
  });

  it('o mestre vê tudo', async () => {
    const d = lerDados((await t.api('GET', `/campanhas/${camp}/combates`, mestre.token)).corpo.find((x) => x.id === combate));
    assert.equal(d.zonas.length, 4);
    assert.equal(d.participantes.find((p) => p.id === 'g2').zona, 'z3');
  });

  it('o jogador anda com o próprio agente para zona ligada e o grupo passa a conhecer a zona', async () => {
    const d = await doJogador();
    d.participantes.find((p) => p.id === 'ana').zona = 'z2';
    await salvar(jogador.token, d);
    const real = await doBanco();
    assert.equal(real.participantes.find((p) => p.id === 'ana').zona, 'z2');
    assert.deepEqual(real.conhecidas.sort(), ['z1', 'z2']);
    const novo = await doJogador();
    assert.equal(novo.zonas.find((z) => z.id === 'z2').nome, 'Corredor');
    assert.equal(novo.zonas.find((z) => z.id === 'z3').desconhecida, true);
  });

  it('não pula zona, não move outro agente nem uma ameaça, não mexe no mapa', async () => {
    const antes = await doBanco();
    const d = await doJogador();
    d.participantes.find((p) => p.id === 'ana').zona = 'z4';      // longe demais
    d.participantes.find((p) => p.id === 'bru').zona = 'z2';      // não é dele
    d.participantes.find((p) => p.id === 'g1').zona = 'z2';       // ameaça
    d.zonas = [{ id: 'z9', nome: 'Inventada', liga: [] }];
    d.conhecidas = ['z1', 'z2', 'z3', 'z4'];
    d.tipo = 'normal';
    await salvar(jogador.token, d);
    const real = await doBanco();
    const zonaDe = (x, id) => x.participantes.find((p) => p.id === id).zona;
    assert.equal(zonaDe(real, 'ana'), 'z2');
    assert.equal(zonaDe(real, 'bru'), 'z1');
    assert.equal(zonaDe(real, 'g1'), 'z1');
    assert.deepEqual(real.zonas, antes.zonas);
    assert.deepEqual(real.conhecidas.sort(), ['z1', 'z2']);
    assert.equal(real.tipo, 'furtivo');
  });
  it('o jogador se esconde (só o próprio agente) e a ronda do guarda continua secreta', async () => {
    const d = await doJogador();
    assert.equal(d.participantes.find((p) => p.id === 'g1').rota, undefined);
    d.participantes.find((p) => p.id === 'ana').escondido = 17;
    d.participantes.find((p) => p.id === 'bru').escondido = 30;     // não é dele
    const g1 = d.participantes.find((p) => p.id === 'g1');
    g1.rota = ['z1', 'z2'];
    g1.cacando = 3;
    await salvar(jogador.token, d);
    const real = await doBanco();
    const de = (id) => real.participantes.find((p) => p.id === id);
    assert.equal(de('ana').escondido, 17);
    assert.equal(de('bru').escondido, undefined);
    assert.equal(de('g1').rota, undefined);
    assert.equal(de('g1').cacando, undefined);
  });

  it('o jogador não vê nem muda a desconfiança dos guardas', async () => {
    const d = await doJogador();
    const g1 = d.participantes.find((p) => p.id === 'g1');
    assert.equal(g1.desconfiado, undefined);
    g1.desconfiado = 'z1';
    await salvar(jogador.token, d);
    assert.equal((await doBanco()).participantes.find((p) => p.id === 'g1').desconfiado, undefined);
  });

  it('o barulho do jogador (linha do registro) deixa os guardas que ouvem desconfiados', async () => {
    const d = await doJogador();
    d.log = [...(d.log ?? []), { id: 'ruido1', tipo: 'acao', texto: 'barulho', textoJogadores: 'barulho', dados: { ruido: { zona: 'z2', valor: 2 } } }];
    await salvar(jogador.token, d);
    const real = await doBanco();
    const de = (id) => real.participantes.find((p) => p.id === id);
    assert.equal(de('g1').desconfiado, 'z2');   // z1 é vizinha de z2
    assert.equal(de('g2').desconfiado, 'z2');   // z3 também
    const d2 = await doJogador();
    assert.equal(d2.participantes.find((p) => p.id === 'g1').desconfiado, undefined);
  });
});
