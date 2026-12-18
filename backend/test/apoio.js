// Sobe a API num banco descartável, numa pasta temporária. O ambiente é definido ANTES de carregar o
// servidor: nenhum teste toca em backend/data nem no Turso, e nada sai para a internet.
import { mkdtempSync, rmSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export async function subirApi() {
  const pasta = mkdtempSync(path.join(os.tmpdir(), 'hubrpg-teste-'));
  for (const nome of ['TURSO_AUTH_TOKEN', 'ABLY_KEY', 'RECAPTCHA_SITE_KEY', 'RECAPTCHA_SECRET',
    'GOOGLE_CLIENT_ID', 'ORIGEM_SITE', 'LIMITE_CONTAS']) delete process.env[nome];
  Object.assign(process.env, {
    VERCEL: '1',   // não abre a porta 4000
    SESSAO_SEGREDO: 'so-para-teste',
    DONO_EMAIL: 'dono@exemplo.test',
    TURSO_DATABASE_URL: `file:${path.join(pasta, 'banco.sqlite')}`,
  });

  const { default: app } = await import('../src/server.js');
  const { db, bancoPronto } = await import('../src/db.js');
  const auth = await import('../src/auth.js');
  await bancoPronto;

  const servidor = app.listen(0);
  const url = `http://127.0.0.1:${servidor.address().port}`;

  const api = async (metodo, caminho, token, corpo) => {
    const r = await fetch(`${url}/api${caminho}`, {
      method: metodo,
      headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
      body: corpo && JSON.stringify(corpo),
    });
    return { status: r.status, corpo: await r.json().catch(() => null) };
  };

  // Uma conta "do Google" criada direto no banco, já com o token
  const conta = async (apelido, email = `${apelido}@exemplo.test`) => {
    const id = await authAprovado.entrarComo({ googleSub: `g-${apelido}`, email, nome: apelido, foto: '' });
    return { id, token: auth.criarToken(id) };
  };

  // O "não sou um robô" simples (sem as chaves do reCAPTCHA)
  const desafio = async () => {
    const { corpo } = await api('GET', '/auth/desafio');
    const [a, b] = corpo.pergunta.split(' + ').map(Number);
    return { desafio: corpo.desafio, resposta: a + b };
  };

  const fechar = () => {
    servidor.close();
    servidor.closeAllConnections();
    // No Windows o arquivo do banco pode continuar preso até o processo sair
    try { rmSync(pasta, { recursive: true, force: true }); } catch { /* a pasta temporária fica */ }
  };

  // Conta nova espera o dono aprovar; nos testes, quem entra por aqui já nasce aprovada
  const authAprovado = {
    ...auth,
    entrarComo: async (dados) => {
      try {
        return await auth.entrarComo(dados);
      } catch (e) {
        const nova = e.status === 403 && await db.get('SELECT id FROM usuarios WHERE google_sub = ? AND aprovado = 0', dados.googleSub);
        if (!nova) throw e;
        await db.run('UPDATE usuarios SET aprovado = 1 WHERE id = ?', nova.id);
        return nova.id;
      }
    },
  };

  return { url, db, auth: authAprovado, api, conta, desafio, fechar };
}
