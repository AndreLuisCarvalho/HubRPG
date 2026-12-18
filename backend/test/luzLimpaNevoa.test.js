// A luz do agente limpa a névoa por onde ele anda (opção do mapa) e o que foi aberto fica aberto
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { subirApi } from './apoio.js';

let t;
let dono;
let jogador;
let camp;
let mapa;
let ficha;

const alfaDe = async (nevoa, x, y) => {
  const png = Buffer.from(nevoa.split(',')[1], 'base64');
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return data[(Math.round(y * (info.height - 1)) * info.width + Math.round(x * (info.width - 1))) * 4 + 3];
};

before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
  jogador = await t.conta('jogador');
  camp = (await t.api('POST', '/campanhas', dono.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
  ficha = (await t.api('POST', `/campanhas/${camp}/fichas`, jogador.token, { nome: 'Agente', tipo: 'jogador', dados: {} })).corpo.id;

  const jpg = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#556' } }).jpeg().toBuffer();
  const imagem = `data:image/jpeg;base64,${jpg.toString('base64')}`;
  const dados = JSON.stringify({
    usarNevoa: true,
    luzLimpaNevoa: true,
    jogadoresMovem: true,
    tokens: [{ id: 'k1', fichaId: ficha, x: 0.1, y: 0.5, luz: { ligada: true, raio: 10 } }],
  });
  mapa = (await t.api('POST', `/campanhas/${camp}/mapas`, dono.token, { nome: 'Casa', dados, imagem })).corpo.id;
});
after(() => t.fechar());

const mascara = async () => (await t.api('GET', `/mapas/${mapa}`, dono.token)).corpo.nevoa;

describe('luz limpa a névoa', () => {
  it('o agente que anda com a luz ligada abre a névoa onde está, e o que abriu continua aberto', async () => {
    await t.api('PUT', `/mapas/${mapa}/token/${ficha}`, jogador.token, { x: 0.3, y: 0.5 });
    const depois = await mascara();
    assert.match(depois, /^data:image\/png/);
    assert.equal(await alfaDe(depois, 0.3, 0.5), 0);     // onde ele está: limpo
    assert.equal(await alfaDe(depois, 0.9, 0.5), 255);   // longe: ainda coberto

    await t.api('PUT', `/mapas/${mapa}/token/${ficha}`, jogador.token, { x: 0.7, y: 0.5 });
    const andou = await mascara();
    assert.equal(await alfaDe(andou, 0.7, 0.5), 0);      // o novo lugar abriu
    assert.equal(await alfaDe(andou, 0.3, 0.5), 0);      // o antigo continua aberto
  });

  it('a imagem dos jogadores já vem aberta onde a luz passou', async () => {
    const vista = (await t.api('GET', `/mapas/${mapa}`, jogador.token)).corpo.imagem;
    const { data, info } = await sharp(Buffer.from(vista.split(',')[1], 'base64')).raw().toBuffer({ resolveWithObject: true });
    const pixel = (x, y) => data[(Math.round(y * (info.height - 1)) * info.width + Math.round(x * (info.width - 1))) * info.channels];
    assert.ok(pixel(0.7, 0.5) > 60, 'onde a luz passou aparece o mapa');
    assert.ok(pixel(0.95, 0.5) < 40, 'o resto continua escuro');
  });

  it('sem a opção do mapa a luz não mexe na névoa', async () => {
    const dados = JSON.stringify({ usarNevoa: true, jogadoresMovem: true, tokens: [{ id: 'k1', fichaId: ficha, x: 0.1, y: 0.5, luz: { ligada: true, raio: 10 } }] });
    const jpg = await sharp({ create: { width: 400, height: 200, channels: 3, background: '#556' } }).jpeg().toBuffer();
    const outro = (await t.api('POST', `/campanhas/${camp}/mapas`, dono.token, { nome: 'Sem opcao', dados, imagem: `data:image/jpeg;base64,${jpg.toString('base64')}` })).corpo.id;
    await t.api('PUT', `/mapas/${outro}/token/${ficha}`, jogador.token, { x: 0.5, y: 0.5 });
    assert.equal((await t.api('GET', `/mapas/${outro}`, dono.token)).corpo.nevoa ?? '', '');
  });
});
