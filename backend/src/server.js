import express from 'express';
import cors from 'cors';
import { bancoPronto, db } from './db.js';
import { assinaturaDaCapa, assinaturaDaFoto, assinaturaDoPino, exigirCampanha, exigirLogin, identificar, rotasDeLogin } from './auth.js';
import campanhasRouter from './routes/campanhas.js';
import { criarRotasDeItens } from './routes/itensDaCampanha.js';
import fichasRouter from './routes/fichas.js';
import arquivosRouter from './routes/arquivos.js';
import mapasRouter from './routes/mapas.js';
import contasRouter from './routes/contas.js';
import { avisarMudancas, rotasTempoReal } from './tempoReal.js';
import parentesRouter from './routes/parentes.js';
import fundosCombateRouter from './routes/fundosCombate.js';
import imagensDadoRouter from './routes/imagensDado.js';
import roteiroCampanhaRouter from './routes/roteiroCampanha.js';
import musicaRouter from './routes/musica.js';
import relatoriosMapaRouter from './routes/relatoriosMapa.js';
import { combateDoJogador, combatesParaJogador } from './permissoes.js';
import dadosDaContaRouter from './routes/dadosDaConta.js';
import minhaContaRouter from './routes/minhaConta.js';
import meusPersonagensRouter from './routes/meusPersonagens.js';
import enviosRouter from './routes/envios.js';
import novidadesRouter from './routes/novidades.js';
import avisosRouter from './routes/avisos.js';
import atualizacoesRouter from './routes/atualizacoes.js';
import puzzlesRouter from './routes/puzzles.js';
import backupRouter from './routes/backup.js';
import centralRouter from './routes/central.js';
import ambienteRouter from './routes/ambiente.js';
import { enviarImagem } from './imagens.js';
import { cronometrarEspera, medirPedido } from './medida.js';

// O jogador só anda com os próprios agentes no mapa furtivo: precisa saber quais fichas são dele
async function combateDoJogadorDaCampanha(corpo, atual, req) {
  const donas = await db.all('SELECT id FROM fichas WHERE campanha_id = ? AND dono_id = ?', Number(req.campanhaId), req.usuario?.id ?? -1);
  return combateDoJogador(corpo, atual, new Set(donas.map((f) => f.id)));
}

const app = express();
// Rotas diferenciam maiúsculas ("/api/Fichas/12" não cai em "/fichas/:id"); precisa vir antes de
// qualquer app.use. Cada Router() também é criado com caseSensitive: true.
app.set('case sensitive routing', true);
app.disable('x-powered-by');
// Cabeçalho Server-Timing em toda resposta: onde o tempo de cada pedido foi (medida.js)
app.use(medirPedido);

// Cabeçalhos de segurança da API: ela só devolve JSON e imagens, nada para o navegador executar ou emoldurar
app.use((req, res, next) => {
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
    'X-Frame-Options': 'DENY',
    ...((process.env.VERCEL || process.env.HUBRPG_SERVIDOR) && { 'Strict-Transport-Security': 'max-age=31536000; includeSubDomains' }),
  });
  next();
});

// Na Vercel, ORIGEM_SITE é o endereço do site (ex.: https://hubrpg.vercel.app). No PC, libera tudo.
// X-Token-Novo: o token renovado (ou o novo, depois de trocar a senha) que o site guarda no lugar do antigo
// maxAge: o navegador guarda a verificação (preflight) por até 2 h; sem isto ele repete a cada 5 s e cada chamada paga uma ida e volta a mais
app.use(cors({ origin: process.env.ORIGEM_SITE ?? true, exposedHeaders: ['X-Token-Novo'], maxAge: 7200 }));
// A ficha leva a foto (~30 KB), um arquivo pode levar um PDF pequeno (até 2 MB, ~2,7 MB em texto)
// e o fundo da campanha um GIF (até 3 MB, ~4,2 MB em texto). A Vercel aceita até 4,5 MB por requisição.
app.use(express.json({ limit: '4.4mb' }));
 
// Espera o banco ficar pronto (tabelas e migrações) antes de qualquer rota
app.use(async (req, res, next) => {
  await cronometrarEspera(bancoPronto);
  next();
});

// Sem login: o teste de saúde do Fly e a chamada leve que o site faz ao abrir (acorda o servidor e o banco)
app.get('/api/saude', (req, res) => {
  res.set('Cache-Control', 'no-store').json({ ok: true });
});

/*
 * Foto de uma ficha pelo link assinado (/api/fotos/12?v=<versão>&a=<assinatura>): sem login, porque
 * a <img> do site não manda o token. Quem tem o link é quem recebeu a ficha. Como a versão está no
 * link, a foto nunca muda nele: o celular guarda em cache por um ano e não baixa de novo.
 */
app.get('/api/fotos/:id', async (req, res) => {
  const id = Number(req.params.id);
  const versao = String(req.query.v ?? '');
  if (!Number.isInteger(id) || !/^\w{1,40}$/.test(versao) || assinaturaDaFoto(id, versao) !== String(req.query.a ?? '')) {
    return res.status(404).end();
  }
  const linha = await db.get('SELECT imagem, imagem_versao FROM fichas WHERE id = ?', id);
  if (linha?.imagem_versao !== versao) return res.status(404).end();
  enviarImagem(res, linha.imagem);
});

// A imagem de um pino do mapa, mostrada para todos (/api/pinos/<mapa>/<pino>?v=…&a=…): mesmo esquema
app.get('/api/pinos/:mapaId/:pinoId', async (req, res) => {
  const mapaId = Number(req.params.mapaId);
  const { pinoId } = req.params;
  const versao = String(req.query.v ?? '');
  if (!Number.isInteger(mapaId) || !/^\w{1,40}$/.test(pinoId) || !/^\w{1,40}$/.test(versao)
    || assinaturaDoPino(mapaId, pinoId, versao) !== String(req.query.a ?? '')) {
    return res.status(404).end();
  }
  const linha = await db.get('SELECT imagem, versao FROM pino_imagens WHERE mapa_id = ? AND pino_id = ?', mapaId, pinoId);
  if (!linha?.imagem || linha.versao !== versao) return res.status(404).end();
  enviarImagem(res, linha.imagem);
});

// O mesmo para o banner e o fundo do menu de uma campanha (/api/capas/3/fundo?v=…&a=…)
app.get('/api/capas/:id/:qual', async (req, res) => {
  const id = Number(req.params.id);
  const { qual } = req.params;
  const versao = String(req.query.v ?? '');
  const coluna = { banner: 'imagem', fundo: 'mapa' }[qual];
  if (!coluna || !Number.isInteger(id) || !/^\w{1,40}$/.test(versao)
    || assinaturaDaCapa(id, qual, versao) !== String(req.query.a ?? '')) {
    return res.status(404).end();
  }
  const linha = await db.get(`SELECT ${coluna} AS imagem, ${coluna}_versao AS versao FROM campanhas WHERE id = ?`, id);
  if (linha?.versao !== versao) return res.status(404).end();
  enviarImagem(res, linha.imagem);
});

// Login: quem é (token no cabeçalho), as rotas de entrar, e daqui para baixo só com conta
// e só nas campanhas de que a conta participa (req.papel = 'mestre' | 'jogador')
app.use('/api', identificar);
app.use('/api', rotasDeLogin);
app.use('/api', exigirLogin, exigirCampanha);
// Rede de segurança: toda rota /campanhas/<n>/… precisa ter passado pela conferência de participação
// daquela campanha, mesmo que algum caminho novo escape do exigirCampanha
app.use('/api', (req, res, next) => {
  const [a, b] = req.path.toLowerCase().split('/').filter(Boolean);
  if (a === 'campanhas' && /^\d+$/.test(b ?? '') && req.campanhaId !== Number(b)) {
    return res.status(403).json({ erro: 'Você não participa desta campanha' });
  }
  next();
});
// Tempo real: avisa a campanha a cada mudança, e dá ao site o token para ouvir
app.use('/api', avisarMudancas);
app.use('/api', rotasTempoReal);

app.use('/api', contasRouter);
app.use('/api', backupRouter);
app.use('/api', centralRouter);
app.use('/api', ambienteRouter);
app.use('/api', dadosDaContaRouter);
app.use('/api', minhaContaRouter);
app.use('/api', meusPersonagensRouter);
app.use('/api', enviosRouter);
app.use('/api', novidadesRouter);
app.use('/api', avisosRouter);
app.use('/api', atualizacoesRouter);
// Antes das campanhas: /campanhas/:id/roteiro (o quadro geral do mestre)
app.use('/api', roteiroCampanhaRouter);
app.use('/api', musicaRouter);
app.use('/api/campanhas', campanhasRouter);
// Antes das fichas: apagar uma ficha leva as imagens dos dados dela junto
app.use('/api', imagensDadoRouter);
app.use('/api', fichasRouter);
app.use('/api', arquivosRouter);
app.use('/api', mapasRouter);
app.use('/api', relatoriosMapaRouter);
app.use('/api', parentesRouter);
app.use('/api', fundosCombateRouter);
app.use('/api', puzzlesRouter);

app.use('/api', criarRotasDeItens({
  tabela: 'sessoes',
  campos: { numero: null, titulo: '', data: '', resumo: '', notas_mestre: '', mapas: '[]' },
  ordem: 'numero, id',
  // Se não informar o número, vira a próxima sessão da campanha
  preparar: async (dados, campanhaId) => {
    if (dados.numero) return dados;
    const { ultimo } = await db.get('SELECT MAX(numero) AS ultimo FROM sessoes WHERE campanha_id = ?', campanhaId);
    return { ...dados, numero: (ultimo ?? 0) + 1 };
  },
  // Jogadores leem as sessões, sem as anotações do mestre
  jogador: { ler: async (sessoes) => sessoes.map(({ notas_mestre: _notas, ...s }) => s) },
}));

app.use('/api', criarRotasDeItens({
  tabela: 'personagens',
  campos: { nome: '', tipo: 'npc', descricao: '', imagem: '' },
  obrigatorio: 'nome',
  ordem: 'tipo, nome',
}));

app.use('/api', criarRotasDeItens({
  tabela: 'notas',
  campos: { titulo: '', conteudo: '' },
  ordem: 'criado_em DESC',
}));

// Itens da campanha: o front manda "dados" já em texto JSON (imagem, dano, dono…)
// Jogadores veem só os liberados pelo mestre e os que estão com o próprio agente
app.use('/api', criarRotasDeItens({
  tabela: 'itens',
  campos: { nome: '', dados: '{}' },
  obrigatorio: 'nome',
  ordem: 'id DESC',
  jogador: {
    ler: async (itens, req) => {
      const meus = new Set((await db.all(
        'SELECT id FROM fichas WHERE campanha_id = ? AND dono_id = ?', req.campanhaId, req.usuario.id,
      )).map((f) => f.id));
      return itens.flatMap((i) => {
        try {
          const { notaMestre: _nota, ...d } = JSON.parse(i.dados || '{}');
          return d.liberado || meus.has(Number(d.dono?.fichaId)) ? [{ ...i, dados: JSON.stringify(d) }] : [];
        } catch {
          return [];
        }
      });
    },
  },
}));

// Leques: montes de cartas da aba Itens (cada item guarda dados.lequeId). O jogador vê o leque só se
// enxerga ao menos uma carta dele (liberada ou com o agente dele), sem a cena ligada (segredo do mestre)
app.use('/api', criarRotasDeItens({
  tabela: 'leques',
  campos: { nome: '', dados: '{}' },
  ordem: 'id',
  jogador: {
    ler: async (leques, req) => {
      const meus = new Set((await db.all(
        'SELECT id FROM fichas WHERE campanha_id = ? AND dono_id = ?', req.campanhaId, req.usuario.id,
      )).map((f) => f.id));
      const comCartaVisivel = new Set();
      for (const i of await db.all('SELECT dados FROM itens WHERE campanha_id = ?', req.campanhaId)) {
        try {
          const d = JSON.parse(i.dados || '{}');
          if (d.lequeId && (d.liberado || meus.has(Number(d.dono?.fichaId)))) comCartaVisivel.add(Number(d.lequeId));
        } catch { /* item com dados quebrados: ignora */ }
      }
      return leques.filter((l) => comCartaVisivel.has(l.id)).map((l) => {
        try {
          const { cena: _cena, ...d } = JSON.parse(l.dados || '{}');
          return { ...l, dados: JSON.stringify(d) };
        } catch {
          return { ...l, dados: '{}' };
        }
      });
    },
  },
}));

// Combates: "dados" também vem em texto JSON (participantes, rodada, vez); sessao_id liga à sessão do dia
// Jogadores veem e agem na luta (salvam o combate), mas não criam nem apagam
app.use('/api', criarRotasDeItens({
  tabela: 'combates',
  campos: { nome: '', sessao_id: null, dados: '{}' },
  obrigatorio: 'nome',
  ordem: 'id DESC',
  // O jogador recebe o combate sem os ocultos e sem as linhas do mestre (permissoes.js)
  jogador: { ler: (combates, req) => combatesParaJogador(combates, req.campanhaId), editar: true, limpar: combateDoJogadorDaCampanha },
}));

// Roteiro: as missões que o mestre monta (gancho, cenas, pistas…). Só o mestre vê e mexe
app.use('/api', criarRotasDeItens({
  tabela: 'missoes',
  campos: { nome: '', dados: '{}' },
  obrigatorio: 'nome',
  ordem: 'id',
}));

// Erros inesperados viram uma resposta JSON (em vez de derrubar a função na Vercel)
app.use((erro, req, res, next) => {
  console.error(erro);
  res.status(500).json({ erro: 'Erro interno no servidor' });
});
 
// No PC sobe na porta 4000; no Fly, na porta de PORT. Na Vercel, quem chama o app é a própria plataforma.
if (!process.env.VERCEL) {
  const porta = Number(process.env.PORT) || 4000;
  app.listen(porta, () => console.log(`API rodando na porta ${porta}`));
}
 
export default app;
 