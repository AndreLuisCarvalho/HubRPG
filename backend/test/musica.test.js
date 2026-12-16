// Música ambiente: só o mestre controla; jogador só vê o que toca; links do Spotify são validados
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';
import { uriDoSpotify } from '../src/routes/musica.js';

let t;
let mestre;
let jogador;
let estranho;
let camp;
const PL = '37i9dQZF1DXcBWIGoYBM5M';

before(async () => {
  t = await subirApi();
  mestre = await t.conta('mestre');
  jogador = await t.conta('jogador');
  estranho = await t.conta('estranho');
  camp = (await t.api('POST', '/campanhas', mestre.token, { nome: 'Teste' })).corpo.id;
  await t.db.run("INSERT INTO membros (campanha_id, usuario_id, papel) VALUES (?, ?, 'jogador')", camp, jogador.id);
});
after(() => t.fechar());

describe('música ambiente', () => {
  it('entende links e URIs do Spotify, e recusa o resto', () => {
    assert.equal(uriDoSpotify(`https://open.spotify.com/playlist/${PL}?si=abc`), `spotify:playlist:${PL}`);
    assert.equal(uriDoSpotify(`https://open.spotify.com/intl-pt/album/${PL}`), `spotify:album:${PL}`);
    assert.equal(uriDoSpotify(`spotify:track:${PL}`), `spotify:track:${PL}`);
    assert.equal(uriDoSpotify('https://example.com/playlist/' + PL), null);
    assert.equal(uriDoSpotify('javascript:alert(1)'), null);
    assert.equal(uriDoSpotify(`https://open.spotify.com/playlist/curto`), null);
  });

  it('só o mestre muda; o jogador vê só o que toca; quem é de fora não entra', async () => {
    const url = `/campanhas/${camp}/musica`;
    const corpo = { lista: [{ nome: 'Terror', link: `https://open.spotify.com/playlist/${PL}` }], atual: { uri: `spotify:playlist:${PL}`, estado: 'tocando' } };
    assert.equal((await t.api('PUT', url, jogador.token, corpo)).status, 403);
    assert.equal((await t.api('PUT', url, estranho.token, corpo)).status, 403);
    const r = await t.api('PUT', url, mestre.token, corpo);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.atual.versao, 1);

    const doMestre = (await t.api('GET', url, mestre.token)).corpo;
    assert.equal(doMestre.lista.length, 1);
    assert.equal(doMestre.lista[0].uri, `spotify:playlist:${PL}`);

    const doJogador = (await t.api('GET', url, jogador.token)).corpo;
    assert.equal(doJogador.lista, undefined);
    assert.equal(doJogador.atual.estado, 'tocando');
    assert.equal((await t.api('GET', url, estranho.token)).status, 403);
  });

  it('pausar, pular e parar mudam a versão; link ruim é recusado', async () => {
    const url = `/campanhas/${camp}/musica`;
    const pausa = (await t.api('PUT', url, mestre.token, { atual: { estado: 'pausado' } })).corpo.atual;
    assert.equal(pausa.estado, 'pausado');
    assert.equal(pausa.uri, `spotify:playlist:${PL}`);
    const pulo = (await t.api('PUT', url, mestre.token, { atual: { pulo: 'proxima' } })).corpo.atual;
    assert.deepEqual(pulo.pulo, { n: 1, dir: 'proxima' });
    assert.ok(pulo.versao > pausa.versao);
    assert.equal((await t.api('PUT', url, mestre.token, { atual: { estado: 'voando' } })).status, 400);
    assert.equal((await t.api('PUT', url, mestre.token, { lista: [{ nome: 'x', link: 'https://evil.test/x' }] })).status, 400);
    const parou = (await t.api('PUT', url, mestre.token, { atual: { uri: null, estado: 'parado' } })).corpo.atual;
    assert.equal(parou.uri, null);
    assert.equal(parou.estado, 'parado');
  });
});
