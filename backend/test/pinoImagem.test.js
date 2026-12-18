// Imagem de um pino do mapa: só o mestre guarda e vê; os jogadores a recebem só quando ele mostra para todos
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';

const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

let t;
let dono;
let jogador;
let camp;
let mapa;

before(async () => {
  t = await subirApi();
  dono = await t.conta('dono');
  jogador = await t.conta('jogador');
  camp = (await t.api('POST', '/campanhas', dono.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
  const dados = JSON.stringify({ pinos: [{ id: 'p1', x: 0.5, y: 0.5, tipo: 'lugar', nome: 'Hall', temImagem: true }] });
  mapa = (await t.api('POST', `/campanhas/${camp}/mapas`, dono.token, { nome: 'Casa', dados })).corpo.id;
});
after(() => t.fechar());

const caminho = () => `/mapas/${mapa}/pinos/p1/imagem`;
const vitrine = (token) => t.api('GET', `/campanhas/${camp}/vitrine`, token);

describe('imagem do pino', () => {
  it('só o mestre guarda e lê; a imagem precisa ser uma imagem', async () => {
    assert.equal((await t.api('PUT', caminho(), jogador.token, { imagem: PNG })).status, 403);
    assert.equal((await t.api('GET', caminho(), jogador.token)).status, 403);
    assert.equal((await t.api('PUT', caminho(), dono.token, { imagem: 'texto' })).status, 400);
    assert.equal((await t.api('PUT', caminho(), dono.token, { imagem: PNG })).status, 200);
    assert.equal((await t.api('GET', caminho(), dono.token)).corpo.imagem, PNG);
  });

  it('o jogador só a recebe quando o mestre mostra para todos, e some ao fechar', async () => {
    assert.equal((await vitrine(jogador.token)).corpo.fichaId, null);
    assert.equal((await vitrine(jogador.token)).corpo.imagem, undefined);

    // Só o mestre mostra; pino sem imagem não abre
    assert.equal((await t.api('PUT', `/campanhas/${camp}/vitrine`, jogador.token, { mapaId: mapa, pinoId: 'p1' })).status, 403);
    assert.equal((await t.api('PUT', `/campanhas/${camp}/vitrine`, dono.token, { mapaId: mapa, pinoId: 'outro' })).status, 400);
    assert.equal((await t.api('PUT', `/campanhas/${camp}/vitrine`, dono.token, { mapaId: mapa, pinoId: 'p1' })).status, 204);

    const aberta = (await vitrine(jogador.token)).corpo;
    assert.equal(aberta.pino, true);
    assert.equal(aberta.nome, 'Hall');
    const baixada = await fetch(`${t.url}${aberta.imagem}`);
    assert.equal(baixada.status, 200);
    assert.equal(baixada.headers.get('content-type'), 'image/png');
    // O link não vale com a assinatura trocada
    assert.equal((await fetch(`${t.url}${aberta.imagem.replace(/a=.{4}/, 'a=xxxx')}`)).status, 404);

    assert.equal((await t.api('PUT', `/campanhas/${camp}/vitrine`, dono.token, {})).status, 204);
    assert.equal((await vitrine(jogador.token)).corpo.imagem, undefined);
  });

  it('tirar a imagem fecha o que estava na tela de todos e apaga o link', async () => {
    await t.api('PUT', `/campanhas/${camp}/vitrine`, dono.token, { mapaId: mapa, pinoId: 'p1' });
    const { imagem } = (await vitrine(dono.token)).corpo;
    assert.equal((await t.api('PUT', caminho(), dono.token, { imagem: '' })).status, 200);
    assert.equal((await vitrine(jogador.token)).corpo.imagem, undefined);
    assert.equal((await fetch(`${t.url}${imagem}`)).status, 404);
    assert.equal((await t.api('GET', caminho(), dono.token)).corpo.imagem, '');
  });
});
