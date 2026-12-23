import { createClient } from '@libsql/client';
import { createHash, randomBytes } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { cronometrarConsulta } from './medida.js';
import { criarLiberacoes } from './liberacoes.js';
 
// Onde fica o banco:
// - Na Vercel: no Turso (variáveis TURSO_DATABASE_URL e TURSO_AUTH_TOKEN)
// - No seu PC: no arquivo backend/data/hubrpg.sqlite (o mesmo de antes, fora do Git)
function enderecoDoBanco() {
  if (process.env.TURSO_DATABASE_URL) return process.env.TURSO_DATABASE_URL;
  const pastaDados = path.join(import.meta.dirname, '..', 'data');
  mkdirSync(pastaDados, { recursive: true });
  return `file:${path.join(pastaDados, 'hubrpg.sqlite')}`;
}
 
const cliente = createClient({
  url: enderecoDoBanco(),
  authToken: process.env.TURSO_AUTH_TOKEN,
});
 
// O Turso devolve linhas "especiais"; aqui viram objetos comuns { coluna: valor }
const paraObjetos = (resultado) =>
  resultado.rows.map((linha) => Object.fromEntries(resultado.columns.map((coluna, i) => [coluna, linha[i]])));
 
// Atalhos no mesmo formato de antes (get, all, run), só que agora com await
export const db = {
  async get(sql, ...args) {
    return paraObjetos(await cronometrarConsulta(() => cliente.execute({ sql, args })))[0];
  },
  async all(sql, ...args) {
    return paraObjetos(await cronometrarConsulta(() => cliente.execute({ sql, args })));
  },
  async run(sql, ...args) {
    const resultado = await cronometrarConsulta(() => cliente.execute({ sql, args }));
    return { changes: resultado.rowsAffected, lastInsertRowid: Number(resultado.lastInsertRowid) };
  },
  // Vários comandos de uma vez, numa transação (se um falhar, nenhum vale)
  async lote(comandos) {
    return cronometrarConsulta(() => cliente.batch(comandos.map(([sql, ...args]) => ({ sql, args })), 'write'));
  },
};
 
/* ---------- Código da campanha ("K7Q-2MX") ---------- */
// Sem letras que se confundem (0/O, 1/I/L)
const LETRAS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
function gerarCodigo() {
  const s = [...randomBytes(6)].map((b) => LETRAS[b % LETRAS.length]).join('');
  return `${s.slice(0, 3)}-${s.slice(3)}`;
}

/** Um código que nenhuma campanha usa */
export async function codigoLivre() {
  for (;;) {
    const codigo = gerarCodigo();
    if (!(await db.get('SELECT id FROM campanhas WHERE codigo = ?', codigo))) return codigo;
  }
}

// Migrações: adicionam colunas novas em bancos que já existiam
async function adicionarColuna(tabela, coluna, definicao) {
  const existentes = (await db.all(`PRAGMA table_info(${tabela})`)).map((c) => c.name);
  if (!existentes.includes(coluna)) {
    await db.run(`ALTER TABLE ${tabela} ADD COLUMN ${coluna} ${definicao}`);
  }
}
 
async function iniciar() {
  await cliente.executeMultiple(`
    CREATE TABLE IF NOT EXISTS campanhas (
      id        INTEGER PRIMARY KEY AUTOINCREMENT,
      nome      TEXT NOT NULL,
      sistema   TEXT DEFAULT '',
      descricao TEXT DEFAULT '',
      imagem    TEXT DEFAULT '',
      cor       TEXT DEFAULT '#8b5cf6',
      status    TEXT DEFAULT 'ativa',
      criado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );
 
    CREATE TABLE IF NOT EXISTS sessoes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      numero      INTEGER,
      titulo      TEXT DEFAULT '',
      data        TEXT DEFAULT '',
      resumo      TEXT DEFAULT ''
    );
 
    CREATE TABLE IF NOT EXISTS personagens (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      nome        TEXT NOT NULL,
      tipo        TEXT DEFAULT 'npc',
      descricao   TEXT DEFAULT '',
      imagem      TEXT DEFAULT ''
    );
 
    CREATE TABLE IF NOT EXISTS notas (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      titulo      TEXT DEFAULT '',
      conteudo    TEXT DEFAULT '',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
    );
 
    CREATE TABLE IF NOT EXISTS fichas (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id   INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      tipo          TEXT NOT NULL DEFAULT 'jogador',
      nome          TEXT NOT NULL,
      imagem        TEXT DEFAULT '',
      dados         TEXT NOT NULL DEFAULT '{}',
      criado_em     TEXT DEFAULT CURRENT_TIMESTAMP,
      atualizado_em TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Catálogo de itens da campanha (aba Itens); "dados" é o item inteiro em JSON
    CREATE TABLE IF NOT EXISTS itens (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      nome        TEXT NOT NULL,
      dados       TEXT NOT NULL DEFAULT '{}',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Arquivos da campanha (aba Arquivos): "dados" é o resumo em JSON, "conteudo" o texto/imagem/PDF
    CREATE TABLE IF NOT EXISTS arquivos (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      titulo      TEXT NOT NULL,
      dados       TEXT NOT NULL DEFAULT '{}',
      conteudo    TEXT NOT NULL DEFAULT '',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Mapas da campanha (aba Mapas): "dados" tem os pinos e opções em JSON, "imagem" a imagem
    CREATE TABLE IF NOT EXISTS mapas (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      nome        TEXT NOT NULL,
      dados       TEXT NOT NULL DEFAULT '{}',
      imagem      TEXT NOT NULL DEFAULT '',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Combates (aba Combate): "dados" tem participantes, iniciativa, rodada e de quem é a vez em JSON
    CREATE TABLE IF NOT EXISTS combates (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
      nome        TEXT NOT NULL,
      sessao_id   INTEGER,
      dados       TEXT NOT NULL DEFAULT '{}',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Contas (login com o Google; "teste" = conta de teste criada no PC)
    CREATE TABLE IF NOT EXISTS usuarios (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      google_sub TEXT NOT NULL UNIQUE,
      email      TEXT DEFAULT '',
      nome       TEXT DEFAULT '',
      foto       TEXT DEFAULT '',
      teste      INTEGER NOT NULL DEFAULT 0,
      criado_em  TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Parentes de um agente (ficha de jogador): ficha simples; "dados" em JSON
    -- (foto, relacao, situacao, idade, mora, aparencia, historia, notaMestre)
    CREATE TABLE IF NOT EXISTS parentes (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      campanha_id INTEGER NOT NULL,
      ficha_id    INTEGER NOT NULL,
      nome        TEXT NOT NULL,
      dados       TEXT NOT NULL DEFAULT '{}',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
    );

    -- Quem participa de cada campanha: papel 'mestre' ou 'jogador'
    CREATE TABLE IF NOT EXISTS membros (
      campanha_id INTEGER NOT NULL,
      usuario_id  INTEGER NOT NULL,
      papel       TEXT NOT NULL DEFAULT 'jogador',
      criado_em   TEXT DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (campanha_id, usuario_id)
    );
  `);
 
  await adicionarColuna('membros', 'descricao', "TEXT DEFAULT ''");   // perfil da mesa: descrição curta de cada um
  await adicionarColuna('campanhas', 'mapa', "TEXT DEFAULT ''");
  await adicionarColuna('campanhas', 'tema', "TEXT DEFAULT 'padrao'");
  await adicionarColuna('campanhas', 'sistema_id', "TEXT DEFAULT ''");
  // Anotações da sessão que não aparecem na Visão geral (vista pelos jogadores)
  await adicionarColuna('sessoes', 'notas_mestre', "TEXT DEFAULT ''");
  // Sessão ao vivo (1 = o mestre iniciou e ainda não encerrou; só uma por campanha)
  await adicionarColuna('sessoes', 'ao_vivo', 'INTEGER NOT NULL DEFAULT 0');
  // Os mapas usados na sessão (ids, em JSON): o mestre escolhe na tela Sessões
  await adicionarColuna('sessoes', 'mapas', "TEXT DEFAULT '[]'");
  // Névoa do mapa: máscara em PNG (data URL), separada para os pinos continuarem leves
  await adicionarColuna('mapas', 'nevoa', "TEXT DEFAULT ''");
  // Ordem dos mapas na campanha (o mestre arrasta) e a imagem em primeira pessoa (POV) do local
  await adicionarColuna('mapas', 'ordem', 'INTEGER DEFAULT 0');
  await adicionarColuna('mapas', 'pov', "TEXT DEFAULT ''");
  // A imagem que os jogadores recebem num mapa com névoa: o coberto já escurecido ('' = gerar ao pedir)
  await adicionarColuna('mapas', 'imagem_jogadores', "TEXT DEFAULT ''");
  // Versão da sessão da conta: subir derruba os tokens antigos (senha trocada, "sair de todos")
  await adicionarColuna('usuarios', 'sessao_versao', 'INTEGER DEFAULT 0');
  // Código para entrar na campanha como jogador ("K7Q-2MX")
  await adicionarColuna('campanhas', 'codigo', 'TEXT');
  await db.run('CREATE UNIQUE INDEX IF NOT EXISTS campanhas_codigo ON campanhas (codigo)');
  // Endereço na URL (/campanha/<md5>), no lugar do número
  await adicionarColuna('campanhas', 'endereco', 'TEXT');
  await db.run('CREATE UNIQUE INDEX IF NOT EXISTS campanhas_endereco ON campanhas (endereco)');
  // Conta do jogador que usa o agente (null = do mestre)
  await adicionarColuna('fichas', 'dono_id', 'INTEGER');
  // Versão da foto (muda quando a foto muda): o site busca a foto por um link com essa versão
  await adicionarColuna('fichas', 'imagem_versao', 'TEXT');
  // Banner (imagem) e fundo do menu (mapa) da campanha: a versão vai no link de cada um
  await adicionarColuna('campanhas', 'imagem_versao', 'TEXT');
  await adicionarColuna('campanhas', 'mapa_versao', 'TEXT');
  // Tela de Contas: conta bloqueada pelo dono do site (não entra e não ocupa vaga) e último acesso
  await adicionarColuna('usuarios', 'bloqueado', 'INTEGER NOT NULL DEFAULT 0');
  // Conta nova só entra depois que o dono aprova (0 = aguardando). As que já existiam ficam aprovadas
  await adicionarColuna('usuarios', 'aprovado', 'INTEGER NOT NULL DEFAULT 1');
  await adicionarColuna('usuarios', 'ultimo_acesso', 'TEXT');
  // Conta com e-mail e senha: "sal:hash" (scrypt). Vazio = só entra pelo Google
  await adicionarColuna('usuarios', 'senha', "TEXT DEFAULT ''");
  // "Esqueci a senha": quando a pessoa pediu uma senha nova ao dono (vazio = sem pedido)
  await adicionarColuna('usuarios', 'pedido_senha', 'TEXT');
  // Apelido e foto escolhidos pela pessoa: o login do Google não passa mais por cima deles.
  // google_nome / google_foto guardam os do Google (para "voltar à foto do Google")
  await adicionarColuna('usuarios', 'nome_proprio', 'INTEGER NOT NULL DEFAULT 0');
  await adicionarColuna('usuarios', 'foto_propria', 'INTEGER NOT NULL DEFAULT 0');
  await adicionarColuna('usuarios', 'google_nome', "TEXT DEFAULT ''");
  await adicionarColuna('usuarios', 'google_foto', "TEXT DEFAULT ''");
  // Preferências da conta (visão, seções recolhidas…), em JSON: valem em qualquer aparelho
  await adicionarColuna('usuarios', 'preferencias', "TEXT DEFAULT '{}'");
  // Código de acesso (entrar sem Google): hash do código, o nome digitado para entrar, até quando
  // vale (ms), a série (sobe a cada código novo ou cancelado) e os erros seguidos
  await adicionarColuna('usuarios', 'codigo_acesso', "TEXT DEFAULT ''");
  await adicionarColuna('usuarios', 'codigo_nome', "TEXT DEFAULT ''");
  await adicionarColuna('usuarios', 'codigo_vence', 'INTEGER DEFAULT 0');
  await adicionarColuna('usuarios', 'codigo_serie', 'INTEGER DEFAULT 0');
  await adicionarColuna('usuarios', 'codigo_erros', 'INTEGER DEFAULT 0');
  // Mapa (ou cômodo) onde o mestre está: a tela dos jogadores vai junto
  await adicionarColuna('campanhas', 'foco_mapa', 'INTEGER');
  // Enquadramento do banner e do fundo do menu: JSON { banner: { x, y, z }, fundo: { x, y, z } }
  await adicionarColuna('campanhas', 'enquadre', "TEXT DEFAULT ''");
  // Imagem/GIF de fundo de um combate: fora de "dados", que vai e volta a cada ação da luta
  await db.run(`CREATE TABLE IF NOT EXISTS fundos_combate (
    combate_id INTEGER PRIMARY KEY,
    imagem     TEXT NOT NULL DEFAULT ''
  )`);
  // Roteiro do mestre: as missões (gancho, cenas, pistas, NPCs, confronto, clímax) em "dados" (JSON)
  await db.run(`CREATE TABLE IF NOT EXISTS missoes (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id INTEGER NOT NULL REFERENCES campanhas(id) ON DELETE CASCADE,
    nome        TEXT DEFAULT '',
    dados       TEXT DEFAULT '{}',
    criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // Relatório de um mapa ao encerrar a sessão: o retrato (miniatura leve) de como o mapa terminou,
  // uma para o mestre e outra para os jogadores (com a névoa, sem o oculto), e o que havia nele
  await db.run(`CREATE TABLE IF NOT EXISTS relatorios_mapa (
    id                  INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id         INTEGER NOT NULL,
    sessao_id           INTEGER,
    nome                TEXT NOT NULL DEFAULT '',
    miniatura_mestre    TEXT NOT NULL DEFAULT '',
    miniatura_jogadores TEXT NOT NULL DEFAULT '',
    dados               TEXT NOT NULL DEFAULT '{}',
    criado_em           TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // Pistas do grupo: notas que os jogadores (e o mestre) prendem no mural de Investigação
  await db.run(`CREATE TABLE IF NOT EXISTS pistas_do_grupo (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id INTEGER NOT NULL,
    missao_id   INTEGER,
    usuario_id  INTEGER NOT NULL,
    texto       TEXT NOT NULL DEFAULT '',
    criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // privada = 1: só quem anotou vê (nem o mestre). As antigas eram todas do grupo (0)
  await adicionarColuna('pistas_do_grupo', 'privada', 'INTEGER NOT NULL DEFAULT 0');
  // Lousa de Investigação: onde cada nota/pista está e os fios entre elas (um registro por campanha)
  // dados: { posicoes: { 'n12': {x, y}, 'p3': {x, y} }, fios: [{ id, de, para }] }  (n = nota do grupo, p = pista do mestre)
  await db.run(`CREATE TABLE IF NOT EXISTS mural_campanha (
    campanha_id INTEGER PRIMARY KEY,
    dados       TEXT NOT NULL DEFAULT '{}'
  )`);
  // Música ambiente (YouTube): a lista do mestre e o que toca agora, um por campanha
  await db.run(`CREATE TABLE IF NOT EXISTS musica_campanha (
    campanha_id INTEGER PRIMARY KEY,
    dados       TEXT NOT NULL DEFAULT '{}'
  )`);
  // Roteiro da campanha (o quadro geral do mestre): um por campanha
  await db.run(`CREATE TABLE IF NOT EXISTS roteiros_campanha (
    campanha_id INTEGER PRIMARY KEY,
    dados       TEXT NOT NULL DEFAULT '{}'
  )`);
  // Imagens próprias para os dados de uma ficha (fundo das faces): fora de "dados", que é lido o tempo todo
  await db.run(`CREATE TABLE IF NOT EXISTS imagens_dado (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    ficha_id  INTEGER NOT NULL,
    imagem    TEXT NOT NULL,
    criado_em TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // Puzzles (aba Puzzles): "dados" é o puzzle que o mestre monta (com a resposta);
  // "estado" é o que aconteceu na mesa (tentativas, travas, resolvido, penalidades)
  await db.run(`CREATE TABLE IF NOT EXISTS puzzles (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id INTEGER NOT NULL,
    nome        TEXT NOT NULL DEFAULT '',
    dados       TEXT NOT NULL DEFAULT '{}',
    estado      TEXT NOT NULL DEFAULT '{}',
    criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // Leques de itens: cartas agrupadas num monte (aba Itens). "dados" = { cena: { missaoId, cenaId }, sessaoId };
  // cada item do leque guarda dados.lequeId
  await db.run(`CREATE TABLE IF NOT EXISTS leques (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id INTEGER NOT NULL,
    nome        TEXT NOT NULL DEFAULT '',
    dados       TEXT NOT NULL DEFAULT '{}',
    criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
  )`);

  // Senhas erradas seguidas, por e-mail no login e por conta no arquivo trancado (limite.js)
  await db.run(`CREATE TABLE IF NOT EXISTS tentativas (
    chave TEXT PRIMARY KEY,
    erros INTEGER NOT NULL,
    ate   INTEGER NOT NULL
  )`);

  // Central do dono: erros que quebraram telas (agrupados pela assinatura) e avisos guardados (último backup…)
  await db.run(`CREATE TABLE IF NOT EXISTS erros_site (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    assinatura  TEXT NOT NULL UNIQUE,
    mensagem    TEXT NOT NULL DEFAULT '',
    pilha       TEXT NOT NULL DEFAULT '',
    pagina      TEXT NOT NULL DEFAULT '',
    navegador   TEXT NOT NULL DEFAULT '',
    vezes       INTEGER NOT NULL DEFAULT 1,
    contas      INTEGER NOT NULL DEFAULT 1,
    ultima_conta INTEGER,
    resolvido   INTEGER NOT NULL DEFAULT 0,
    primeiro_em TEXT DEFAULT CURRENT_TIMESTAMP,
    ultimo_em   TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await db.run('CREATE TABLE IF NOT EXISTS central (chave TEXT PRIMARY KEY, valor TEXT NOT NULL DEFAULT \'\')');
  // Personagem enviado para uma campanha, esperando o mestre (cópia do jeito que foi enviado)
  await db.run(`CREATE TABLE IF NOT EXISTS envios_personagem (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id INTEGER NOT NULL,
    usuario_id  INTEGER NOT NULL,
    nome        TEXT NOT NULL,
    imagem      TEXT NOT NULL DEFAULT '',
    dados       TEXT NOT NULL DEFAULT '{}',
    recusado    INTEGER NOT NULL DEFAULT 0,
    criado_em   TEXT DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (campanha_id, usuario_id)
  )`);
  // Recados curtos do mestre para a mesa
  await db.run(`CREATE TABLE IF NOT EXISTS avisos (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    campanha_id INTEGER NOT NULL,
    texto       TEXT NOT NULL,
    criado_em   TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  await criarLiberacoes(db);
  // Textos do dono do site para todas as contas
  await db.run(`CREATE TABLE IF NOT EXISTS atualizacoes (
    id        INTEGER PRIMARY KEY AUTOINCREMENT,
    texto     TEXT NOT NULL,
    criado_em TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // Agentes que a conta guarda fora de campanha ("Meus personagens" no menu)
  await db.run(`CREATE TABLE IF NOT EXISTS meus_personagens (
    id            INTEGER PRIMARY KEY AUTOINCREMENT,
    usuario_id    INTEGER NOT NULL,
    nome          TEXT NOT NULL,
    imagem        TEXT NOT NULL DEFAULT '',
    dados         TEXT NOT NULL DEFAULT '{}',
    criado_em     TEXT DEFAULT CURRENT_TIMESTAMP,
    atualizado_em TEXT DEFAULT CURRENT_TIMESTAMP
  )`);
  // De qual deles veio o pedido e o agente: é assim que o menu sabe em que campanha o personagem está
  await adicionarColuna('envios_personagem', 'personagem_id', 'INTEGER');
  await adicionarColuna('fichas', 'personagem_id', 'INTEGER');

  // O som que o mestre está tocando para todos (id de um arquivo de áudio; null = nenhum)
  await adicionarColuna('campanhas', 'som_tocando', 'INTEGER');
  await adicionarColuna('campanhas', 'som_loop', 'INTEGER NOT NULL DEFAULT 0');   // 1 = repete até o mestre parar
  // A ficha cuja imagem o mestre está mostrando na tela de todos (null = nenhuma)
  await adicionarColuna('campanhas', 'vitrine_ficha', 'INTEGER');
  // ...ou a imagem de um pino do mapa ("mapaId:pinoId"; null = nenhuma)
  await adicionarColuna('campanhas', 'vitrine_pino', 'TEXT');
  // Imagem de um pino do mapa (primeira pessoa do lugar): fora do "dados" do mapa, que é lista leve
  await db.run(`CREATE TABLE IF NOT EXISTS pino_imagens (
    mapa_id INTEGER NOT NULL REFERENCES mapas(id) ON DELETE CASCADE,
    pino_id TEXT NOT NULL,
    imagem  TEXT NOT NULL DEFAULT '',
    versao  TEXT NOT NULL DEFAULT '',
    PRIMARY KEY (mapa_id, pino_id)
  )`);
  // Sobrevivendo ao Horror: regras de medo ligadas pelo mestre (1) no lugar de Insanidade & Loucura
  await adicionarColuna('campanhas', 'regras_medo', 'INTEGER NOT NULL DEFAULT 0');
  // Kits de dados da CONTA ({ kits, ativo, kit }): valem em todas as campanhas; os agentes da conta
  // levam uma cópia do kit em uso (ficha.dados.dado.kit), que é o que as outras telas leem
  await adicionarColuna('usuarios', 'dado', "TEXT DEFAULT ''");
  // Imagem própria da conta (as antigas são de uma ficha; as da conta ficam com ficha_id = 0)
  await adicionarColuna('imagens_dado', 'usuario_id', 'INTEGER');

  // Dados iniciais, só se o banco estiver vazio
  const { total } = await db.get('SELECT COUNT(*) AS total FROM campanhas');
  if (total === 0) {
    const inserir = 'INSERT INTO campanhas (nome, sistema, sistema_id, descricao, cor) VALUES (?, ?, ?, ?, ?)';
    await db.lote([
      [inserir, 'A Cidade Sem Sol', 'Ordem Paranormal', 'ordem-paranormal', 'Investigação em uma cidade onde o sol nunca nasce.', '#a347ff'],
      [inserir, 'Ruínas de Valkaria', 'Tormenta20', 'tormenta20', 'Exploração das ruínas da antiga capital.', '#c68f3f'],
    ]);
  }

  // Campanhas antigas ganham um código
  for (const { id } of await db.all('SELECT id FROM campanhas WHERE codigo IS NULL')) {
    await db.run('UPDATE campanhas SET codigo = ? WHERE id = ?', await codigoLivre(), id);
  }
  // Endereço da campanha na URL (/campanha/<md5>): as campanhas antigas ganham o delas agora
  for (const { id, nome } of await db.all('SELECT id, nome FROM campanhas WHERE endereco IS NULL')) {
    await db.run('UPDATE campanhas SET endereco = ? WHERE id = ?', gerarEndereco(id, nome), id);
  }
  // Fotos das fichas: as antigas ganham a versão (a foto vai por link, com cache, fora da lista)
  for (const { id, imagem } of await db.all("SELECT id, imagem FROM fichas WHERE imagem_versao IS NULL AND imagem <> ''")) {
    await db.run('UPDATE fichas SET imagem_versao = ? WHERE id = ?', versaoDaImagem(imagem), id);
  }
  // Banner e fundo do menu das campanhas: o mesmo (vão por link, fora da lista do menu)
  for (const c of await db.all(
    "SELECT id, imagem, mapa FROM campanhas WHERE (imagem_versao IS NULL AND imagem <> '') OR (mapa_versao IS NULL AND mapa <> '')",
  )) {
    await db.run('UPDATE campanhas SET imagem_versao = ?, mapa_versao = ? WHERE id = ?', versaoDaImagem(c.imagem), versaoDaImagem(c.mapa), c.id);
  }

  /*
   * Índices: sem eles, "as fichas da campanha 7" lia as fichas de TODAS as campanhas para filtrar
   * (mais lento conforme o site cresce, e o Turso conta cada linha lida). Um pedido só, em lote.
   */
  const indices = [
    ['membros', 'usuario_id'], ['membros', 'campanha_id'],
    ['fichas', 'campanha_id'], ['fichas', 'dono_id'],
    ['sessoes', 'campanha_id'], ['combates', 'campanha_id'], ['mapas', 'campanha_id'],
    ['arquivos', 'campanha_id'], ['itens', 'campanha_id'], ['notas', 'campanha_id'], ['personagens', 'campanha_id'],
    ['parentes', 'campanha_id'], ['parentes', 'ficha_id'], ['missoes', 'campanha_id'],
    ['pistas_do_grupo', 'campanha_id'], ['imagens_dado', 'ficha_id'], ['imagens_dado', 'usuario_id'],
    ['puzzles', 'campanha_id'], ['leques', 'campanha_id'], ['meus_personagens', 'usuario_id'],
  ];
  await db.lote(indices.map(([tabela, coluna]) => [`CREATE INDEX IF NOT EXISTS ${tabela}_${coluna} ON ${tabela} (${coluna})`]));
}

/** Uma "impressão" curta da imagem: muda quando a foto muda (o link da foto muda junto) */
export const versaoDaImagem = (imagem) => (imagem ? createHash('sha1').update(imagem).digest('hex').slice(0, 12) : null);

/*
 * Partida rápida: a API acorda muitas vezes na Vercel, e conferir tabelas e colunas a cada vez
 * custava ~60 consultas ao banco antes do primeiro pedido. Agora o banco guarda a "impressão" do
 * código acima (iniciar): se for a mesma, está tudo em dia e pula direto (1 consulta). Mudou o
 * código (coluna nova, tabela nova), a impressão muda e as conferências rodam uma vez.
 */
export const ESQUEMA = createHash('sha1').update(iniciar.toString()).digest('hex').slice(0, 16);

async function prepararBanco() {
  await db.run('CREATE TABLE IF NOT EXISTS esquema (id INTEGER PRIMARY KEY CHECK (id = 1), versao TEXT NOT NULL)');
  const atual = await db.get('SELECT versao FROM esquema WHERE id = 1');
  if (atual?.versao === ESQUEMA) return;
  await iniciar();
  await db.run('INSERT INTO esquema (id, versao) VALUES (1, ?) ON CONFLICT(id) DO UPDATE SET versao = excluded.versao', ESQUEMA);
}

/*
 * Endereço da campanha na URL: MD5 do id + nome + o segredo do servidor + um sorteio, gerado UMA vez
 * (ao criar) e guardado. Renomear não muda o link, dois nomes iguais nunca colidem e ninguém calcula
 * o endereço de outra campanha a partir do nome.
 */
export function gerarEndereco(id, nome) {
  return createHash('md5')
    .update(`${id}:${nome}:${process.env.SESSAO_SEGREDO ?? ''}:${randomBytes(16).toString('hex')}`)
    .digest('hex');
}
 
// Promessa que termina quando o banco está pronto (o server.js espera por ela)
export const bancoPronto = prepararBanco();
 