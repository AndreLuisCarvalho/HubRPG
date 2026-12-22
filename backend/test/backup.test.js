// Backup no Drive: rotas do dono e o código real do site
import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { gunzipSync } from 'node:zlib';
import { subirApi } from './apoio.js';
import { carregarDoSite } from './navegador.js';

let t;
let carregar;
before(async () => {
  t = await subirApi();
  carregar = carregarDoSite(t.url);
});
after(() => t.fechar());

test('backup no drive: rotas do dono e o código real do site', async (teste) => {
  const { url, db, auth } = t;
  const conferir = (nome, ok) => teste.test(nome, () => assert.ok(ok));

  const dono = await auth.entrarComo({ googleSub: 'g-dono', email: 'dono@exemplo.test', nome: 'Dono', foto: '' });
  const jogador = await auth.entrarComo({ googleSub: 'g-jog', email: 'jog@exemplo.test', nome: 'Jog', foto: '' });
  const tDono = auth.criarToken(dono);
  const tJog = auth.criarToken(jogador);
  await db.run('UPDATE usuarios SET senha = ? WHERE id = ?', 'HASH-SECRETO', jogador);

  const camp = (await (await fetch(`${url}/api/campanhas`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tDono}` }, body: JSON.stringify({ nome: 'Ação' }),
  })).json()).id;
  // Valores grandes (com acento e emoji, que contam diferente no banco e no navegador) e muitas linhas
  const enorme = 'data:image/png;base64,' + 'ç😀a'.repeat(900_000);
  const medio = 'x'.repeat(150_000);
  await db.run('INSERT INTO mapas (campanha_id, nome, imagem, imagem_jogadores) VALUES (?, ?, ?, ?)', camp, 'Mapa', enorme, 'REFEITA');
  for (let i = 0; i < 40; i += 1) await db.run('INSERT INTO notas (campanha_id, titulo, conteudo) VALUES (?, ?, ?)', camp, `n${i}`, medio.slice(0, 90_000));
  for (let i = 0; i < 250; i += 1) await db.run('INSERT INTO notas (campanha_id, titulo, conteudo) VALUES (?, ?, ?)', camp, `p${i}`, medio.slice(0, 10));

  const pedir = (caminho, token) => fetch(`${url}/api${caminho}`, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  await conferir('sem login: 401', (await pedir('/contas/backup/indice')).status === 401);
  for (const c of ['/contas/backup/indice', '/contas/backup/usuarios', '/contas/backup/mapas/1/imagem']) {
    await conferir(`jogador recebe 403 em ${c}`, (await pedir(c, tJog)).status === 403);
  }
  await conferir('maiúsculas não passam por fora', (await pedir('/CONTAS/BACKUP/indice', tJog)).status !== 200);
  await conferir('tabela fora da lista: 404', (await pedir('/contas/backup/tentativas', tDono)).status === 404);
  await conferir('coluna de senha: 404', (await pedir(`/contas/backup/usuarios/${jogador}/senha`, tDono)).status === 404);
  let maior = 0;

  // O código do site, com o Drive trocado por um falso
  globalThis.localStorage = { getItem: () => tDono, setItem() {}, removeItem() {} };
  const real = globalThis.fetch;
  let arquivos = [];
  let pastaCriada = false;
  let enviado = null;
  let falharEnvio = false;
  const json = (o, extra) => new Response(JSON.stringify(o), { status: 200, ...extra });
  globalThis.fetch = async (alvo, opcoes = {}) => {
    const u = String(alvo);
    if (u.startsWith(url)) {
      const r = await real(alvo, opcoes);
      const corpo = await r.arrayBuffer();
      maior = Math.max(maior, corpo.byteLength);
      return new Response(corpo, { status: r.status, headers: r.headers });
    }
    if (u.startsWith('https://www.googleapis.com/upload/')) return json({}, { headers: { Location: 'https://drive.falso/envio' } });
    if (u === 'https://drive.falso/envio') {
      if (falharEnvio) return json({ error: { message: 'sem espaço' } }, { status: 403 });
      enviado = opcoes.body;
      const id = `novo-${arquivos.length}-${Math.random()}`;
      arquivos.unshift({ id, name: 'hubrpg-novo' });
      return json({ id });
    }
    if (opcoes.method === 'DELETE') {
      const id = u.split('/').pop();
      arquivos = arquivos.filter((a) => a.id !== id);
      return new Response(null, { status: 204 });
    }
    if (opcoes.method === 'POST') { pastaCriada = true; return json({ id: 'pasta' }); }
    const q = new URL(u).searchParams.get('q');
    if (q.includes('mimeType')) return json({ files: pastaCriada ? [{ id: 'pasta' }] : [] });
    return json({ files: arquivos });
  };
  const { fazerBackup } = await carregar();

  await fazerBackup('token-falso');
  const copia = JSON.parse(gunzipSync(Buffer.from(await enviado.arrayBuffer())).toString('utf8'));
  await conferir('nenhuma resposta passa de 4,5 MB', maior < 4_500_000);
  let iguais = true;
  for (const [tabela, linhas] of Object.entries(copia.tabelas)) {
    const fora = { usuarios: ['senha', 'codigo_acesso'], mapas: ['imagem_jogadores'] }[tabela] ?? [];
    const noBanco = (await db.all(`SELECT * FROM ${tabela} ORDER BY rowid`)).map((l) => Object.fromEntries(Object.entries(l).filter(([c]) => !fora.includes(c))));
    const ordenar = (l) => JSON.stringify(Object.keys(l).sort().map((c) => [c, l[c]]));
    if (noBanco.length !== linhas.length || noBanco.some((l, i) => ordenar(l) !== ordenar(linhas[i]))) iguais = false;
  }
  await conferir('todas as linhas voltam idênticas', iguais);
  await conferir('290 notas, na ordem', copia.tabelas.notas.length === 290);
  await conferir('sem hash de senha nem cópia com névoa', !JSON.stringify(copia).includes('HASH-SECRETO') && !('imagem_jogadores' in copia.tabelas.mapas[0]));

  for (let i = 0; i < 4; i += 1) await fazerBackup('token-falso');
  await conferir('ficam 3 cópias', arquivos.length === 3);
  const antes = arquivos.map((a) => a.id).join();
  falharEnvio = true;
  const erro = await fazerBackup('token-falso').catch((e) => e.message);
  await conferir('envio que falha não apaga nada', erro.includes('sem espaço') && arquivos.map((a) => a.id).join() === antes);
  globalThis.fetch = real;
});
