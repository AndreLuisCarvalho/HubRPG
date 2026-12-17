// Música ambiente: só o mestre controla; jogador só vê o que toca; links do YouTube são validados
import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { subirApi } from './apoio.js';
import { uriDoYoutube } from '../src/routes/musica.js';

let t;
let mestre;
let jogador;
let estranho;
let camp;
const PL = 'PLFgquLnL59alCl_2TQvOiD5Vgm1hCaGSI';
const VID = 'dQw4w9WgXcQ';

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
  it('entende links e URIs do YouTube, e recusa o resto', () => {
    assert.equal(uriDoYoutube(`https://www.youtube.com/playlist?list=${PL}`), `youtube:playlist:${PL}`);
    assert.equal(uriDoYoutube(`https://www.youtube.com/watch?v=${VID}&list=${PL}`), `youtube:playlist:${PL}`);
    assert.equal(uriDoYoutube(`https://www.youtube.com/watch?v=${VID}`), `youtube:video:${VID}`);
    assert.equal(uriDoYoutube(`https://youtu.be/${VID}?t=10`), `youtube:video:${VID}`);
    assert.equal(uriDoYoutube(`https://music.youtube.com/watch?v=${VID}`), `youtube:video:${VID}`);
    assert.equal(uriDoYoutube(`youtube:playlist:${PL}`), `youtube:playlist:${PL}`);
    // Mix do YouTube (list=RD…) toca como playlist (passa de faixa); UL… vale só o vídeo
    assert.equal(uriDoYoutube('https://www.youtube.com/watch?v=6b02hELah9Y&list=RD6b02hELah9Y&start_radio=1'), 'youtube:playlist:RD6b02hELah9Y');
    // "Meu Mix" (list=RDMM) é da conta de quem copiou o link: usa o Mix do vídeo
    assert.equal(uriDoYoutube('https://www.youtube.com/watch?v=h00s9EltccA&list=RDMM&start_radio=1&rv=6b02hELah9Y'), 'youtube:playlist:RD6b02hELah9Y');
    assert.equal(uriDoYoutube('https://www.youtube.com/watch?v=h00s9EltccA&list=RDMM'), 'youtube:playlist:RDh00s9EltccA');
    assert.equal(uriDoYoutube('https://www.youtube.com/watch?v=6b02hELah9Y&list=UL6b02hELah9Y'), 'youtube:video:6b02hELah9Y');
    assert.equal(uriDoYoutube('https://www.youtube.com/playlist?list=UL6b02hELah9Y'), null);
    assert.equal(uriDoYoutube(`https://evil.test/watch?v=${VID}`), null);
    assert.equal(uriDoYoutube('https://open.spotify.com/playlist/37i9dQZF1DXcBWIGoYBM5M'), null);
    assert.equal(uriDoYoutube('javascript:alert(1)'), null);
    assert.equal(uriDoYoutube('https://www.youtube.com/watch?v=curto'), null);
  });

  it('só o mestre muda; o jogador vê só o que toca; quem é de fora não entra', async () => {
    const url = `/campanhas/${camp}/musica`;
    const corpo = { lista: [{ nome: 'Terror', link: `https://www.youtube.com/playlist?list=${PL}` }], atual: { uri: `youtube:playlist:${PL}`, estado: 'tocando' } };
    assert.equal((await t.api('PUT', url, jogador.token, corpo)).status, 403);
    assert.equal((await t.api('PUT', url, estranho.token, corpo)).status, 403);
    const r = await t.api('PUT', url, mestre.token, corpo);
    assert.equal(r.status, 200);
    assert.equal(r.corpo.atual.versao, 1);

    const doMestre = (await t.api('GET', url, mestre.token)).corpo;
    assert.equal(doMestre.lista.length, 1);
    assert.equal(doMestre.lista[0].uri, `youtube:playlist:${PL}`);

    const doJogador = (await t.api('GET', url, jogador.token)).corpo;
    assert.equal(doJogador.lista, undefined);
    assert.equal(doJogador.atual.estado, 'tocando');
    assert.equal((await t.api('GET', url, estranho.token)).status, 403);
  });

  it('pausar, pular e parar mudam a versão; link ruim é recusado', async () => {
    const url = `/campanhas/${camp}/musica`;
    const pausa = (await t.api('PUT', url, mestre.token, { atual: { estado: 'pausado' } })).corpo.atual;
    assert.equal(pausa.estado, 'pausado');
    assert.equal(pausa.uri, `youtube:playlist:${PL}`);
    const pulo = (await t.api('PUT', url, mestre.token, { atual: { pulo: 'proxima' } })).corpo.atual;
    assert.deepEqual(pulo.pulo, { n: 1, dir: 'proxima' });
    assert.ok(pulo.versao > pausa.versao);
    assert.equal((await t.api('PUT', url, mestre.token, { atual: { estado: 'voando' } })).status, 400);
    assert.equal((await t.api('PUT', url, mestre.token, { lista: [{ nome: 'x', link: 'https://evil.test/x' }] })).status, 400);
    const parou = (await t.api('PUT', url, mestre.token, { atual: { uri: null, estado: 'parado' } })).corpo.atual;
    assert.equal(parou.uri, null);
    assert.equal(parou.estado, 'parado');
  });

  it('guarda o minuto: pausa congela, play volta do mesmo ponto, marco acerta sem acordar ninguém', async () => {
    const url = `/campanhas/${camp}/musica`;
    const toca = (await t.api('PUT', url, mestre.token, { atual: { uri: `youtube:playlist:${PL}`, nome: 'Terror', estado: 'tocando' } })).corpo;
    assert.equal(toca.atual.posicao, 0);
    assert.equal(toca.atual.nome, 'Terror');
    assert.ok(toca.atual.desde > 0 && toca.agora >= toca.atual.desde);

    const pausa = (await t.api('PUT', url, mestre.token, { atual: { estado: 'pausado', posicao: 130, indice: 2 } })).corpo.atual;
    assert.equal(pausa.posicao, 130);
    assert.equal(pausa.indice, 2);
    const volta = (await t.api('PUT', url, mestre.token, { atual: { estado: 'tocando' } })).corpo.atual;
    assert.equal(volta.posicao, 130);
    assert.equal(volta.indice, 2);

    const marco = (await t.api('PUT', url, mestre.token, { atual: { marco: true, posicao: 200, indice: 3 } })).corpo.atual;
    assert.equal(marco.posicao, 200);
    assert.equal(marco.versao, volta.versao);

    await t.api('PUT', url, mestre.token, { atual: { estado: 'pausado', posicao: 50 } });
    const marcoParado = (await t.api('PUT', url, mestre.token, { atual: { marco: true, posicao: 999 } })).corpo.atual;
    assert.equal(marcoParado.posicao, 50);

    const doJogador = (await t.api('GET', url, jogador.token)).corpo;
    assert.ok(doJogador.agora > 0);
    assert.equal((await t.api('PUT', url, jogador.token, { atual: { marco: true, posicao: 1 } })).status, 403);
  });

  it('guarda no máximo 5 fitas (quem já tinha mais mantém, sem crescer)', async () => {
    const url = `/campanhas/${camp}/musica`;
    const fita = (n) => ({ nome: `Fita ${n}`, link: `https://www.youtube.com/watch?v=${String(n).padStart(11, 'a')}` });
    const cinco = [1, 2, 3, 4, 5].map(fita);
    assert.equal((await t.api('PUT', url, mestre.token, { lista: cinco })).status, 200);
    const seis = (await t.api('PUT', url, mestre.token, { lista: [...cinco, fita(6)] }));
    assert.equal(seis.status, 400);
    assert.match(seis.corpo.erro, /5 fitas/);
    assert.equal((await t.api('PUT', url, mestre.token, { lista: cinco.slice(0, 4) })).status, 200);
  });

  it('tirar da prateleira a fita que toca para o rádio', async () => {
    const url = `/campanhas/${camp}/musica`;
    const lista = [
      { nome: 'A', link: 'https://www.youtube.com/watch?v=aaaaaaaaaaa' },
      { nome: 'B', link: 'https://www.youtube.com/watch?v=bbbbbbbbbbb' },
    ];
    const salva = (await t.api('PUT', url, mestre.token, { lista })).corpo.lista;
    await t.api('PUT', url, mestre.token, { atual: { uri: salva[0].uri, estado: 'tocando' } });
    // Tirar outra fita não mexe no que toca
    let r = (await t.api('PUT', url, mestre.token, { lista: [salva[0]] })).corpo;
    assert.equal(r.atual.estado, 'tocando');
    // Tirar a que toca (ou todas) para o rádio
    r = (await t.api('PUT', url, mestre.token, { lista: [] })).corpo;
    assert.equal(r.atual.estado, 'parado');
    assert.equal(r.atual.uri, null);
  });
});
