import { createHmac, randomBytes, randomInt, scryptSync, timingSafeEqual } from 'node:crypto';
import { Router } from 'express';
import { db } from './db.js';
import { limparTentativas, MUITAS_TENTATIVAS, passouDoLimite } from './limite.js';

/*
 * Contas e acesso.
 * - Login com o Google: o site recebe um "ID token" do botão do Google e manda para cá; conferimos
 *   no próprio Google (tokeninfo) se é válido e se foi emitido para o nosso GOOGLE_CLIENT_ID.
 * - Ou com e-mail e senha (cadastro no próprio site): a senha fica só como hash (scrypt), e o
 *   cadastro e a entrada pedem o "não sou robô" (uma conta fácil, conferida aqui). O e-mail dessas
 *   contas não é verificado: por isso nunca valem como dono do site, e se alguém entrar pelo Google
 *   com o mesmo e-mail, a conta passa a ser dele (e a senha antiga deixa de valer).
 * - Ou com nome e código de acesso de 6 dígitos, que só o dono gera (para quem não consegue usar o
 *   Google, ex.: num videogame). Vale 30 dias, renováveis; vencido ou cancelado, a sessão aberta
 *   com ele cai (o token leva a série do código).
 * - Depois disso o servidor devolve o NOSSO token (assinado com SESSAO_SEGREDO), que o site manda
 *   em cada pedido no cabeçalho "Authorization: Bearer …" (funciona mesmo com site e API em
 *   endereços diferentes na Vercel, sem depender de cookie).
 */

// Na Vercel ou no servidor próprio (o docker-compose define HUBRPG_SERVIDOR=1): sem o segredo configurado, o servidor não sobe
const NA_NUVEM = Boolean(process.env.VERCEL || process.env.HUBRPG_SERVIDOR);
const DIA = 24 * 60 * 60 * 1000;
const DURACAO = 7 * DIA;   // o token vale 7 dias…
const RENOVAR = 6 * DIA;
export const CODIGO_DIAS = 30;   // …e quem usa o site ganha um novo por dia (vai no cabeçalho X-Token-Novo)
// Quantas contas Google o site aceita no total (contas de teste do PC não contam)
const LIMITE_CONTAS = Number(process.env.LIMITE_CONTAS) || 10;

function segredo() {
  if (process.env.SESSAO_SEGREDO) return process.env.SESSAO_SEGREDO;
  if (NA_NUVEM) throw new Error('SESSAO_SEGREDO não configurado (Vercel ou servidor próprio)');
  return 'hubrpg-segredo-so-para-o-pc';
}

const base64url = (texto) => Buffer.from(texto).toString('base64url');
const assinar = (corpo) => createHmac('sha256', segredo()).update(corpo).digest('base64url');

/*
 * Link da foto de uma ficha: /api/fotos/12?v=<versão>&a=<assinatura>. A foto vai por link (não
 * dentro da lista de fichas) para o celular baixar uma vez só e guardar em cache. A assinatura
 * (do segredo do servidor) impede adivinhar o link da foto de outra ficha.
 */
export const assinaturaDaFoto = (id, versao) => assinar(`foto:${id}:${versao}`).slice(0, 22);
// A imagem de um pino do mapa: /api/pinos/<mapa>/<pino>?v=…&a=…
export const assinaturaDoPino = (mapaId, pinoId, versao) => assinar(`pino:${mapaId}:${pinoId}:${versao}`).slice(0, 22);
// O mesmo para o banner e o fundo do menu de uma campanha: /api/capas/3/fundo?v=…&a=…
export const assinaturaDaCapa = (id, qual, versao) => assinar(`capa:${qual}:${id}:${versao}`).slice(0, 22);

// v: a versão da sessão da conta. Trocar a senha ou "Sair de todos os aparelhos" sobe a versão,
// e os tokens antigos (de outros aparelhos, ou roubados) deixam de valer.
export function criarToken(usuarioId, versao = 0, serieDoCodigo = null) {
  const corpo = base64url(JSON.stringify({
    u: usuarioId, v: Number(versao) || 0,
    // Com código a sessão dura o prazo dele (quem fica uma semana sem jogar não precisa digitar de novo)
    exp: Date.now() + (serieDoCodigo !== null ? CODIGO_DIAS * DIA : DURACAO),
    ...(serieDoCodigo !== null && { c: Number(serieDoCodigo) }),
  }));
  return `${corpo}.${assinar(corpo)}`;
}

/** Derruba as outras sessões da conta e devolve um token novo para quem pediu */
export async function novaSessao(usuarioId, serieDoCodigo = null) {
  await db.run('UPDATE usuarios SET sessao_versao = COALESCE(sessao_versao, 0) + 1 WHERE id = ?', usuarioId);
  const { sessao_versao: versao } = await db.get('SELECT sessao_versao FROM usuarios WHERE id = ?', usuarioId);
  return criarToken(usuarioId, versao, serieDoCodigo);
}

function lerToken(token) {
  const [corpo, assinatura] = String(token ?? '').split('.');
  if (!corpo || !assinatura) return null;
  const esperada = Buffer.from(assinar(corpo));
  const recebida = Buffer.from(assinatura);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return null;
  try {
    const dados = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    return dados.exp > Date.now() ? dados : null;
  } catch {
    return null;
  }
}

/** A conta entra pelo Google? (as de e-mail e senha e as só de código têm um prefixo no google_sub) */
export const ehDoGoogle = (sub) => !/^(email|codigo):/.test(String(sub ?? ''));

/**
 * O dono do site: a conta Google com o e-mail DONO_EMAIL (só ela abre a tela de Contas).
 */
export function ehDono(usuario) {
  if (!usuario) return false;
  if (usuario.teste) return false;   // contas de teste antigas (o login de teste saiu do site)
  // Conta de e-mail e senha (ou só de código): o e-mail não foi verificado, não vale como dono
  if (!ehDoGoogle(usuario.google_sub)) return false;
  const dono = process.env.DONO_EMAIL?.trim().toLowerCase();
  return Boolean(dono) && usuario.email?.toLowerCase() === dono;
}

export const CAMPOS_DA_CONTA = `id, email, nome, foto, teste, bloqueado, aprovado, google_sub, nome_proprio, foto_propria,
  CASE WHEN senha <> '' THEN 1 ELSE 0 END AS tem_senha, preferencias, sessao_versao,
  CASE WHEN codigo_acesso <> '' THEN 1 ELSE 0 END AS tem_codigo, codigo_vence, codigo_serie`;
const lerJson = (t) => {
  try { const v = JSON.parse(t || '{}'); return v && typeof v === 'object' ? v : {}; } catch { return {}; }
};
/**
 * O que o site recebe da conta: sem "bloqueado", o google_sub e a senha; com "dono" (botão Contas),
 * comGoogle / comSenha (como a conta entra) e as preferências.
 */
export const paraOSite = ({
  bloqueado: _b, aprovado: _a, google_sub: sub, tem_senha: temSenha, nome_proprio: nomeProprio, foto_propria: fotoPropria, preferencias,
  sessao_versao: _versao, tem_codigo: _temCodigo, codigo_vence: _vence, codigo_serie: _serie, ...u
}) => ({
  ...u,
  dono: ehDono({ ...u, google_sub: sub }),
  comGoogle: !u.teste && ehDoGoogle(sub),
  comSenha: Boolean(temSenha),
  nomeProprio: Boolean(nomeProprio),
  fotoPropria: Boolean(fotoPropria),
  preferencias: lerJson(preferencias),
});

/** Middleware: lê o token (se houver) e põe req.usuario. Conta bloqueada fica sem login. */
export async function identificar(req, res, next) {
  const token = req.get('authorization')?.replace(/^Bearer\s+/i, '');
  const dados = token ? lerToken(token) : null;
  const conta = dados && await db.get(`SELECT ${CAMPOS_DA_CONTA} FROM usuarios WHERE id = ?`, dados.u);
  // Token de uma sessão derrubada (senha trocada, "sair de todos"): não vale mais
  const versao = Number(conta?.sessao_versao ?? 0);
  // Sessão aberta com código: só vale enquanto for o mesmo código, dentro do prazo
  const porCodigo = dados?.c !== undefined;
  const codigoVale = !porCodigo || Boolean(conta?.tem_codigo && Number(conta.codigo_serie) === dados.c && Number(conta.codigo_vence) > Date.now());
  if (conta && codigoVale && !conta.bloqueado && conta.aprovado !== 0 && versao === Number(dados.v ?? 0)) {
    req.usuario = paraOSite(conta);
    if (porCodigo) req.usuario.porCodigo = dados.c;
    // Perto de vencer: o site recebe um token novo e quem joga toda semana não precisa entrar de novo
    if (dados.exp - Date.now() < RENOVAR) res.set('X-Token-Novo', criarToken(conta.id, versao, porCodigo ? dados.c : null));
  }
  next();
}

/** Middleware: só o dono do site */
export function exigirDono(req, res, next) {
  if (!req.usuario?.dono) return res.status(403).json({ erro: 'Só o dono do site abre as contas' });
  next();
}

export const marcarAcesso = (id) => db.run('UPDATE usuarios SET ultimo_acesso = CURRENT_TIMESTAMP WHERE id = ?', id);

/** Middleware: sem login, 401 */
export function exigirLogin(req, res, next) {
  if (!req.usuario) return res.status(401).json({ erro: 'Entre com a sua conta', login: true });
  next();
}

/* ---------- Código da campanha ---------- */
// "k7q2mx", "K7Q 2MX" → "K7Q-2MX"
export function normalizarCodigo(texto) {
  const s = String(texto ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.length === 6 ? `${s.slice(0, 3)}-${s.slice(3)}` : null;
}

/* ---------- Usuários ---------- */
/**
 * Cria (ou atualiza) a conta. A PRIMEIRA conta Google criada vira mestre de todas as campanhas
 * que ainda não têm mestre (as que já existiam antes do login). Contas de teste nunca pegam essas.
 */
export async function entrarComo({ googleSub, email, nome, foto, teste = false, senha = '' }) {
  let existente = await db.get('SELECT id, bloqueado, aprovado FROM usuarios WHERE google_sub = ?', googleSub);
  // Google com o e-mail de uma conta de e-mail e senha: a conta passa a ser deste Google (o e-mail
  // agora está verificado) e a senha antiga sai (quem cadastrou um e-mail que não era dele perde o acesso)
  if (!existente && !teste && email) {
    const deSenha = await db.get(
      "SELECT id, bloqueado, aprovado FROM usuarios WHERE google_sub LIKE 'email:%' AND LOWER(email) = LOWER(?)", email,
    );
    if (deSenha) {
      // A versão sobe junto: quem já estava logado com a senha antiga cai na hora
      await db.run(
        "UPDATE usuarios SET google_sub = ?, senha = '', sessao_versao = COALESCE(sessao_versao, 0) + 1 WHERE id = ?",
        googleSub, deSenha.id,
      );
      existente = deSenha;
    }
  }
  if (existente) {
    if (existente.bloqueado) {
      const erro = new Error('Esta conta foi bloqueada. Fale com o dono do site.');
      erro.status = 403;
      throw erro;
    }
    if (existente.aprovado === 0) throw contaAguardando();
    // Nome e foto do Google: guardados sempre; só aparecem se a pessoa não escolheu os dela
    await db.run(
      `UPDATE usuarios SET email = ?, google_nome = ?, google_foto = ?,
         nome = CASE WHEN nome_proprio = 1 THEN nome ELSE ? END,
         foto = CASE WHEN foto_propria = 1 THEN foto ELSE ? END
       WHERE id = ?`,
      email, nome, foto, nome, foto, existente.id,
    );
    return existente.id;
  }
  // "total" conta todas as contas Google já criadas (decide quem é a primeira); as vagas, só as não bloqueadas
  const { total } = await db.get('SELECT COUNT(*) AS total FROM usuarios WHERE teste = 0');
  // O site é só para o grupo: depois de LIMITE_CONTAS contas Google, ninguém novo entra
  if (!teste && await vagasUsadas() >= LIMITE_CONTAS) {
    const erro = new Error('O HubRPG está com todas as vagas ocupadas. Fale com o dono do site.');
    erro.status = 403;
    throw erro;
  }
  // Conta nova espera o dono aprovar; entram direto: o dono, a primeira conta e as de teste
  const entraDireto = teste || total === 0 || ehDono({ email, google_sub: googleSub });
  const { lastInsertRowid: id } = await db.run(
    'INSERT INTO usuarios (google_sub, email, nome, foto, teste, google_nome, google_foto, senha, aprovado) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    googleSub, email, nome, foto, teste ? 1 : 0, teste ? '' : nome, teste ? '' : foto, senha ? hashDaSenha(senha) : '', entraDireto ? 1 : 0,
  );
  if (!teste && total === 0) {
    await db.run(
      `INSERT INTO membros (campanha_id, usuario_id, papel)
       SELECT id, ?, 'mestre' FROM campanhas
       WHERE id NOT IN (SELECT campanha_id FROM membros WHERE papel = 'mestre')`,
      id,
    );
  }
  if (!entraDireto) throw contaAguardando();
  return id;
}

function contaAguardando() {
  const erro = new Error('Sua conta foi criada e está aguardando a aprovação do dono do site. Tente entrar de novo mais tarde.');
  erro.status = 403;
  return erro;
}

export const LIMITE = LIMITE_CONTAS;
export async function vagasUsadas() {
  const { usadas } = await db.get('SELECT COUNT(*) AS usadas FROM usuarios WHERE teste = 0 AND bloqueado = 0');
  return usadas;
}

// Dono: quantas pessoas pedem sua atenção em Contas (senha nova ou conta nova esperando aprovação)
export const pedidosDeSenha = async () => (await db.get('SELECT COUNT(*) AS n FROM usuarios WHERE pedido_senha IS NOT NULL OR aprovado = 0')).n;

async function respostaDeLogin(id, serieDoCodigo = null) {
  await marcarAcesso(id);
  const usuario = paraOSite(await db.get(`SELECT ${CAMPOS_DA_CONTA} FROM usuarios WHERE id = ?`, id));
  if (usuario.dono) usuario.pedidosDeSenha = await pedidosDeSenha();
  const { sessao_versao: versao } = await db.get('SELECT sessao_versao FROM usuarios WHERE id = ?', id);
  return { token: criarToken(id, versao, serieDoCodigo), usuario: { ...usuario, ...(serieDoCodigo !== null && { porCodigo: serieDoCodigo }) } };
}

/* ---------- Código de acesso ---------- */
export const CODIGO_ERROS_MAXIMO = 20;   // erros seguidos até só o dono destravar
export const validadeDoCodigo = () => Date.now() + CODIGO_DIAS * DIA;
export const novoCodigo = () => String(randomInt(1_000_000)).padStart(6, '0');
// "  João  Silva " e "joao silva" são o mesmo nome na hora de entrar
export const chaveDoNome = (nome) => String(nome ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().replace(/\s+/g, ' ').toLowerCase();

/** A conta (com código) que entra com este nome, ou undefined */
export async function contaDoCodigo(nome) {
  const chave = chaveDoNome(nome);
  const contas = await db.all(`SELECT id, codigo_nome, codigo_acesso, codigo_vence, codigo_serie, codigo_erros, bloqueado, aprovado
    FROM usuarios WHERE codigo_acesso <> ''`);
  return contas.find((c) => chaveDoNome(c.codigo_nome) === chave);
}

/* ---------- Senha ---------- */
// "sal:hash" em hex (scrypt, 64 bytes)
export function hashDaSenha(senha) {
  const sal = randomBytes(16).toString('hex');
  return `${sal}:${scryptSync(String(senha), sal, 64).toString('hex')}`;
}

export function senhaConfere(senha, guardada) {
  const [sal, hash] = String(guardada ?? '').split(':');
  if (!sal || !hash) return false;
  const esperado = Buffer.from(hash, 'hex');
  const calculado = scryptSync(String(senha ?? ''), sal, 64);
  return esperado.length === calculado.length && timingSafeEqual(esperado, calculado);
}

export const SENHA_MINIMA = 8;
export function problemaNaSenha(senha) {
  const s = String(senha ?? '');
  if (s.length < SENHA_MINIMA) return `A senha precisa de pelo menos ${SENHA_MINIMA} caracteres`;
  if (s.length > 200) return 'Senha longa demais';
  return null;
}

const emailValido = (e) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e) && e.length <= 160;

/*
 * ---------- "Não sou robô" ----------
 * Uma conta fácil ("3 + 4"). O site recebe a pergunta e um "desafio" assinado que NÃO traz a
 * resposta (só um HMAC dela com um sorteio): sem o segredo do servidor não dá para descobrir.
 * Vale 10 minutos. É simples de propósito: barra os robôs que só preenchem formulário.
 */
const DESAFIO_DURA = 10 * 60 * 1000;
const marcaDaResposta = (sorteio, resposta) => assinar(`desafio:${sorteio}:${Number(resposta)}`);

function novoDesafio() {
  const a = randomInt(2, 10);
  const b = randomInt(1, 10);
  const sorteio = randomBytes(8).toString('hex');
  const corpo = base64url(JSON.stringify({ s: sorteio, m: marcaDaResposta(sorteio, a + b), exp: Date.now() + DESAFIO_DURA }));
  return { pergunta: `${a} + ${b}`, desafio: `${corpo}.${assinar(corpo)}` };
}

function desafioResolvido(desafio, resposta) {
  const [corpo, assinatura] = String(desafio ?? '').split('.');
  if (!corpo || !assinatura) return false;
  const esperada = Buffer.from(assinar(corpo));
  const recebida = Buffer.from(assinatura);
  if (esperada.length !== recebida.length || !timingSafeEqual(esperada, recebida)) return false;
  try {
    const d = JSON.parse(Buffer.from(corpo, 'base64url').toString());
    if (!(d.exp > Date.now()) || !/^\d{1,3}$/.test(String(resposta ?? '').trim())) return false;
    const marca = Buffer.from(marcaDaResposta(d.s, String(resposta).trim()));
    const guardada = Buffer.from(String(d.m));
    return marca.length === guardada.length && timingSafeEqual(marca, guardada);
  } catch {
    return false;
  }
}

/*
 * Com as chaves do reCAPTCHA (RECAPTCHA_SITE_KEY / RECAPTCHA_SECRET), vale a caixinha do Google
 * ("Não sou um robô", que às vezes pede para escolher imagens): o site manda o token dela e
 * conferimos no próprio Google. Sem as chaves, vale a conta simples acima.
 */
const chaveDoSite = () => process.env.RECAPTCHA_SITE_KEY?.trim() || null;
const segredoDoRecaptcha = () => process.env.RECAPTCHA_SECRET?.trim() || null;
const comRecaptcha = () => Boolean(chaveDoSite() && segredoDoRecaptcha());

async function naoERobo(corpo) {
  if (!comRecaptcha()) return desafioResolvido(corpo?.desafio, corpo?.resposta);
  const token = String(corpo?.recaptcha ?? '');
  if (!token || token.length > 4000) return false;
  try {
    const r = await fetch('https://www.google.com/recaptcha/api/siteverify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ secret: segredoDoRecaptcha(), response: token }),
    });
    const resultado = r.ok ? await r.json() : null;
    return resultado?.success === true;
  } catch {
    return false;
  }
}

const robo = (res) => res.status(400).json({ erro: 'Confirme o "não sou um robô" de novo', robo: true });

export const rotasDeLogin = Router({ caseSensitive: true });

// O que o site precisa saber para mostrar a tela de login
rotasDeLogin.get('/auth/config', (req, res) => {
  res.json({
    googleClientId: process.env.GOOGLE_CLIENT_ID ?? null,
    loginComSenha: true,
    senhaMinima: SENHA_MINIMA,
    // A chave do site do reCAPTCHA é pública (vai no navegador); a secreta fica só aqui
    recaptcha: comRecaptcha() ? chaveDoSite() : null,
  });
});

rotasDeLogin.get('/auth/desafio', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(novoDesafio());
});

// Criar conta com e-mail e senha
rotasDeLogin.post('/auth/cadastro', async (req, res) => {
  const { nome, email, senha } = req.body ?? {};
  if (!(await naoERobo(req.body))) return robo(res);
  const e = String(email ?? '').trim().toLowerCase();
  const n = String(nome ?? '').trim().slice(0, 40);
  if (!n) return res.status(400).json({ erro: 'Digite o seu nome' });
  if (!emailValido(e)) return res.status(400).json({ erro: 'Digite um e-mail válido' });
  const problema = problemaNaSenha(senha);
  if (problema) return res.status(400).json({ erro: problema });
  if (await db.get('SELECT id FROM usuarios WHERE teste = 0 AND LOWER(email) = ?', e)) {
    return res.status(409).json({ erro: 'Este e-mail já tem conta. Entre com a senha ou com o Google.' });
  }
  try {
    const id = await entrarComo({ googleSub: `email:${e}`, email: e, nome: n, foto: '', senha });
    res.status(201).json(await respostaDeLogin(id));
  } catch (erro) {
    if (erro.status) return res.status(erro.status).json({ erro: erro.message });
    throw erro;
  }
});

// Entrar com e-mail e senha
rotasDeLogin.post('/auth/entrar', async (req, res) => {
  const { email, senha } = req.body ?? {};
  if (!(await naoERobo(req.body))) return robo(res);
  const e = String(email ?? '').trim().toLowerCase();
  // Vale para qualquer e-mail, com ou sem conta (a resposta não entrega quem tem)
  const chave = `login:${e.slice(0, 160)}`;
  if (await passouDoLimite(chave)) return res.status(429).json({ erro: MUITAS_TENTATIVAS });
  const conta = e && await db.get("SELECT id, senha, bloqueado, aprovado FROM usuarios WHERE teste = 0 AND LOWER(email) = ? AND senha <> ''", e);
  // A mesma resposta para e-mail sem conta e senha errada (não entrega quem tem conta)
  if (!conta || !senhaConfere(senha, conta.senha)) return res.status(401).json({ erro: 'E-mail ou senha errados' });
  await limparTentativas(chave);
  if (conta.bloqueado) return res.status(403).json({ erro: 'Esta conta foi bloqueada. Fale com o dono do site.' });
  if (conta.aprovado === 0) return res.status(403).json({ erro: contaAguardando().message });
  // Lembrou a senha: o pedido de senha nova (se havia) sai da lista do dono
  await db.run('UPDATE usuarios SET pedido_senha = NULL WHERE id = ?', conta.id);
  res.json(await respostaDeLogin(conta.id));
});

/*
 * Entrar com nome + código. Sem "não sou robô" (não funciona em todo navegador): quem protege é a
 * trava de erros (5 seguidos param o nome por 15 minutos; 20 seguidos, até o dono renovar).
 */
rotasDeLogin.post('/auth/codigo', async (req, res) => {
  const nome = chaveDoNome(req.body?.nome).slice(0, 80);
  const codigo = String(req.body?.codigo ?? '').replace(/\D/g, '');
  if (!nome || codigo.length !== 6) return res.status(400).json({ erro: 'Digite o seu nome e os 6 números do código' });
  const chave = `codigo:${nome}`;
  if (await passouDoLimite(chave)) return res.status(429).json({ erro: 'Muitas tentativas. Espere 15 minutos e tente de novo.' });
  const conta = await contaDoCodigo(nome);
  if (conta && conta.codigo_erros >= CODIGO_ERROS_MAXIMO) {
    return res.status(429).json({ erro: 'Este código foi travado por muitos erros. Fale com o dono do site.' });
  }
  if (!conta || !senhaConfere(codigo, conta.codigo_acesso)) {
    if (conta) await db.run('UPDATE usuarios SET codigo_erros = codigo_erros + 1 WHERE id = ?', conta.id);
    return res.status(401).json({ erro: 'Nome ou código errados' });
  }
  await limparTentativas(chave);
  if (conta.bloqueado) return res.status(403).json({ erro: 'Esta conta foi bloqueada. Fale com o dono do site.' });
  if (conta.codigo_vence <= Date.now()) return res.status(403).json({ erro: 'O seu código venceu. Peça ao dono do site para renovar.' });
  await db.run('UPDATE usuarios SET codigo_erros = 0 WHERE id = ?', conta.id);
  res.json(await respostaDeLogin(conta.id, conta.codigo_serie));
});

/*
 * "Esqueci a senha" (sem envio de e-mail): a pessoa deixa um pedido, que aparece para o dono do site
 * na tela de Contas; ele gera uma senha provisória e passa para ela. A resposta é sempre a mesma,
 * tenha o e-mail conta ou não (não entrega quem tem conta).
 */
rotasDeLogin.post('/auth/esqueci', async (req, res) => {
  if (!(await naoERobo(req.body))) return robo(res);
  const e = String(req.body?.email ?? '').trim().toLowerCase();
  if (!emailValido(e)) return res.status(400).json({ erro: 'Digite um e-mail válido' });
  await db.run(
    "UPDATE usuarios SET pedido_senha = CURRENT_TIMESTAMP WHERE teste = 0 AND bloqueado = 0 AND LOWER(email) = ? AND senha <> ''", e,
  );
  res.json({ ok: true });
});

rotasDeLogin.post('/auth/google', async (req, res) => {
  const clienteId = process.env.GOOGLE_CLIENT_ID;
  if (!clienteId) return res.status(500).json({ erro: 'GOOGLE_CLIENT_ID não configurado' });
  const credencial = req.body?.credencial;
  if (!credencial) return res.status(400).json({ erro: 'Faltou a credencial do Google' });

  const conferido = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credencial)}`);
  const info = conferido.ok ? await conferido.json() : null;
  const valido = info
    && info.aud === clienteId
    && ['accounts.google.com', 'https://accounts.google.com'].includes(info.iss)
    && Number(info.exp) * 1000 > Date.now()
    && (info.email_verified === true || info.email_verified === 'true');
  if (!valido) return res.status(401).json({ erro: 'Não foi possível confirmar o login com o Google' });

  try {
    const id = await entrarComo({ googleSub: info.sub, email: info.email, nome: info.name ?? info.email, foto: info.picture ?? '' });
    res.json(await respostaDeLogin(id));
  } catch (erro) {
    if (erro.status) return res.status(erro.status).json({ erro: erro.message });
    throw erro;
  }
});

// O site chama ao abrir: conta também como acesso
rotasDeLogin.get('/auth/eu', exigirLogin, async (req, res) => {
  await marcarAcesso(req.usuario.id);
  // O dono vê no botão Contas quantas pessoas pediram senha nova
  const extra = req.usuario.dono ? { pedidosDeSenha: await pedidosDeSenha() } : {};
  res.json({ usuario: { ...req.usuario, ...extra } });
});

/* ---------- Acesso às campanhas ---------- */
// Tabelas cujos itens são acessados direto por id (/fichas/12): de qual campanha é o item
const TABELAS = ['fichas', 'sessoes', 'personagens', 'notas', 'itens', 'combates', 'arquivos', 'mapas', 'parentes', 'missoes', 'puzzles', 'leques'];

/** Papel do usuário na campanha: 'mestre', 'jogador' ou null */
export async function papelNa(campanhaId, usuarioId) {
  const m = await db.get('SELECT papel FROM membros WHERE campanha_id = ? AND usuario_id = ?', Number(campanhaId), usuarioId);
  return m?.papel ?? null;
}

/**
 * Middleware: descobre de qual campanha é o pedido (/campanhas/:id/… ou /<tabela>/:id) e só deixa
 * passar quem participa dela. Põe req.campanhaId e req.papel.
 */
export async function exigirCampanha(req, res, next) {
  const partes = req.path.split('/').filter(Boolean);
  // O nome do recurso sempre em minúsculas: "/Fichas/12" não pode escapar da conferência
  // (as rotas também diferenciam maiúsculas, mas a conferência não depende disso)
  if (partes[0]) partes[0] = partes[0].toLowerCase();
  // Id que não é só dígitos ("58.0", "0x3A", "5.8e1") viraria o mesmo número nas rotas (Number())
  // sem passar pela conferência abaixo: recusa logo. /campanhas/entrar e /campanhas/endereco/… seguem.
  const ehItem = partes[0] === 'campanhas' || TABELAS.includes(partes[0]);
  const semConferir = partes[0] === 'campanhas' && ['entrar', 'endereco'].includes(partes[1]);
  if (ehItem && partes[1] !== undefined && !semConferir && !/^\d+$/.test(partes[1])) {
    return res.status(404).json({ erro: 'Não encontrado' });
  }
  let campanhaId = null;
  if (partes[0] === 'campanhas' && /^\d+$/.test(partes[1] ?? '')) {
    campanhaId = Number(partes[1]);
  } else if (TABELAS.includes(partes[0]) && /^\d+$/.test(partes[1] ?? '')) {
    const item = await db.get(`SELECT campanha_id FROM ${partes[0]} WHERE id = ?`, Number(partes[1]));
    if (!item) return res.status(404).json({ erro: 'Não encontrado' });
    campanhaId = item.campanha_id;
  }
  if (campanhaId == null) return next();   // /campanhas (lista, criar, entrar) e /auth
  const papel = await papelNa(campanhaId, req.usuario.id);
  if (!papel) return res.status(403).json({ erro: 'Você não participa desta campanha' });
  req.campanhaId = campanhaId;
  req.papel = papel;
  next();
}

export function exigirMestre(req, res, next) {
  if (req.papel !== 'mestre') return res.status(403).json({ erro: 'Só o mestre da campanha pode fazer isso' });
  next();
}
