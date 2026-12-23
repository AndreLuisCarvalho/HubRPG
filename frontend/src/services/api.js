// Endereço da API:
// - No PC fica vazio: o Vite redireciona /api para o back (vite.config.js)
// - Na Vercel vem da variável VITE_API_URL (ex.: https://hubrpg-api.vercel.app)
const BASE = import.meta.env.VITE_API_URL ?? '';
 
/* ---------- Login: o token da conta fica no navegador ---------- */
const CHAVE_TOKEN = 'hubrpg:token';
export const EVENTO_SAIU = 'hubrpg:saiu';   // o servidor recusou o token: a tela volta para o login

export function lerToken() {
  try {
    return localStorage.getItem(CHAVE_TOKEN) ?? '';
  } catch {
    return '';
  }
}

export function guardarToken(token) {
  try {
    if (token) localStorage.setItem(CHAVE_TOKEN, token);
    else localStorage.removeItem(CHAVE_TOKEN);
  } catch {
    // sem armazenamento (aba anônima): vale só enquanto a página estiver aberta
  }
}

/* ---------- Requisição ---------- */
// Identifica esta aba: o servidor repassa no aviso de tempo real, e a aba ignora o aviso do que ela mesma fez
export const ORIGEM = Math.random().toString(36).slice(2, 10);

async function requisicao(caminho, opcoes = {}) {
  const token = lerToken();
  const resposta = await fetch(`${BASE}/api${caminho}`, {
    ...opcoes,
    headers: {
      'Content-Type': 'application/json',
      'X-Origem': ORIGEM,
      ...(token && { Authorization: `Bearer ${token}` }),
    },
    body: opcoes.body ? JSON.stringify(opcoes.body) : undefined,
  });

  // Token renovado pelo servidor (perto de vencer, ou novo depois de trocar a senha): fica no lugar do antigo
  const tokenNovo = resposta.headers.get('X-Token-Novo');
  if (tokenNovo && resposta.ok) guardarToken(tokenNovo);

  // Login vencido ou inválido: esquece o token e avisa a tela
  if (resposta.status === 401 && token && !caminho.startsWith('/auth/')) {
    guardarToken('');
    window.dispatchEvent(new Event(EVENTO_SAIU));
  }

  if (!resposta.ok) {
    const erro = await resposta.json().catch(() => ({}));
    throw new Error(erro.erro ?? `Erro ${resposta.status}`);
  }
  return resposta.status === 204 ? null : resposta.json();
}

// A foto da ficha vem como link (/api/fotos/…, com cache longo), não mais dentro da ficha: aqui ganha
// o endereço da API (na Vercel o site e a API ficam em endereços diferentes)
const comFoto = (ficha) => (ficha?.imagem?.startsWith('/api/') ? { ...ficha, imagem: `${BASE}${ficha.imagem}` } : ficha);

// O mesmo para o banner (imagem) e o fundo do menu (mapa) da campanha
const comCapas = (c) => c && {
  ...c,
  ...(c.imagem?.startsWith('/api/') && { imagem: `${BASE}${c.imagem}` }),
  ...(c.mapa?.startsWith('/api/') && { mapa: `${BASE}${c.mapa}` }),
};

export const api = {
  // Backup (só o dono): o banco em pedaços
  // Central do dono: o que pede atenção (erros do site, backup, segurança, armazenamento)
  resumoCentral: () => requisicao('/contas/central/resumo'),
  central: () => requisicao('/contas/central'),
  resolverErro: (id) => requisicao(`/contas/central/erros/${id}/resolver`, { method: 'POST' }),
  resolverTodosErros: () => requisicao('/contas/central/erros/resolver-todos', { method: 'POST' }),
  backupFeito: () => requisicao('/contas/central/backup-feito', { method: 'POST' }),
  relatarErro: (corpo) => requisicao('/erros', { method: 'POST', body: corpo }),
  backupIndice: () => requisicao('/contas/backup/indice'),
  backupLinhas: (tabela, depois) => requisicao(`/contas/backup/${tabela}?depois=${depois}`),
  backupPedaco: (tabela, rowid, coluna, inicio) => requisicao(`/contas/backup/${tabela}/${rowid}/${coluna}?inicio=${inicio}`),

  restaurarContas: (subs) => requisicao('/contas/backup/restaurar/contas', { method: 'POST', body: { subs } }),
  restaurarCampanha: (valores) => requisicao('/contas/backup/restaurar/campanha', { method: 'POST', body: { valores } }),
  restaurarLinha: (campanha, tabela, valores) => requisicao(`/contas/backup/restaurar/${campanha}/${tabela}`, { method: 'POST', body: { valores } }),
  restaurarColuna: (campanha, tabela, rowid, corpo) => requisicao(`/contas/backup/restaurar/${campanha}/${tabela}/${rowid}`, { method: 'POST', body: corpo }),

  // Conta
  configDoLogin: () => requisicao('/auth/config'),
  entrarComGoogle: (credencial) => requisicao('/auth/google', { method: 'POST', body: { credencial } }),
  eu: () => requisicao('/auth/eu'),
  entrarComCodigo: (dados) => requisicao('/auth/codigo', { method: 'POST', body: dados }),
  // Código de acesso (só o dono): sem id cria uma conta nova
  gerarCodigo: (id, nome) => requisicao(id ? `/contas/${id}/codigo` : '/contas/codigo', { method: 'POST', body: { nome } }),
  renovarCodigo: (id) => requisicao(`/contas/${id}/codigo/renovar`, { method: 'POST' }),
  cancelarCodigo: (id) => requisicao(`/contas/${id}/codigo`, { method: 'DELETE' }),
  // Minha conta (devolvem { usuario })
  salvarPerfil: (mudancas) => requisicao('/conta/perfil', { method: 'PUT', body: mudancas }),
  // Derruba a conta nos outros aparelhos; esta aba continua (recebe um token novo)
  sairDeTodos: () => requisicao('/conta/sair-de-todos', { method: 'POST' }),
  salvarPreferencias: (mudancas) => requisicao('/conta/preferencias', { method: 'PUT', body: { mudancas } }),

  // Contas do site (só o dono): { limite, usadas, contas: [{ …, campanhas: [{ id, nome, papel }] }] }
  listarContas: () => requisicao('/contas'),
  bloquearConta: (id) => requisicao(`/contas/${id}/bloquear`, { method: 'POST' }),
  aprovarConta: (id) => requisicao(`/contas/${id}/aprovar`, { method: 'POST' }),
  removerConta: (id) => requisicao(`/contas/${id}`, { method: 'DELETE' }),
  desbloquearConta: (id) => requisicao(`/contas/${id}/desbloquear`, { method: 'POST' }),
  // Dono do site: todas as campanhas, e excluir qualquer uma
  todasAsCampanhas: () => requisicao('/contas/campanhas'),
  excluirQualquerCampanha: (id) => requisicao(`/contas/campanhas/${id}`, { method: 'DELETE' }),
  tirarDaCampanha: (id, campanhaId) => requisicao(`/contas/${id}/campanhas/${campanhaId}`, { method: 'DELETE' }),

  // Campanhas (cada uma vem com "papel": 'mestre' | 'jogador'; o "codigo" só para o mestre)
  // Banner e fundo vêm como link (com cache), não mais dentro da campanha
  listarCampanhas: async () => (await requisicao('/campanhas')).map(comCapas),
  buscarCampanha: async (id) => comCapas(await requisicao(`/campanhas/${id}`)),
  // A campanha pelo endereço da URL (/campanha/<md5>)
  campanhaPorEndereco: async (endereco) => comCapas(await requisicao(`/campanhas/endereco/${encodeURIComponent(endereco)}`)),
  criarCampanha: async (dados) => comCapas(await requisicao('/campanhas', { method: 'POST', body: dados })),
  entrarNaCampanha: async (codigo) => comCapas(await requisicao('/campanhas/entrar', { method: 'POST', body: { codigo } })),
  atualizarCampanha: async (id, dados) => comCapas(await requisicao(`/campanhas/${id}`, { method: 'PUT', body: dados })),
  // Só o mestre: apaga a campanha e tudo dela
  excluirCampanha: (id) => requisicao(`/campanhas/${id}`, { method: 'DELETE' }),
  // Fundo da campanha no menu: { fundo } (data URL; '' = sem fundo). Para trocar: atualizarCampanha(id, { mapa })
  fundoDaCampanha: (id) => requisicao(`/campanhas/${id}/fundo`),
  listarMembros: (id) => requisicao(`/campanhas/${id}/membros`),
  salvarDescricao: (id, descricao) => requisicao(`/campanhas/${id}/membros/eu`, { method: 'PUT', body: { descricao } }),
  tirarMembro: (id, usuarioId) => requisicao(`/campanhas/${id}/membros/${usuarioId}`, { method: 'DELETE' }),
  // Tempo real: { ligado, canal, token } (ligado = false quando o servidor não tem o Ably configurado)
  tokenTempoReal: (id) => requisicao(`/campanhas/${id}/tempo-real`),
 
  // Fichas
  listarFichas: async (campanhaId, tipo) =>
    (await requisicao(`/campanhas/${campanhaId}/fichas${tipo ? `?tipo=${tipo}` : ''}`)).map(comFoto),
  // Na arena: quem está na luta vem com os números do combate (o jogador não recebe a ficha toda dos outros)
  listarFichasDaLuta: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/fichas?combate=1`)).map(comFoto),
  buscarFicha: async (id) => comFoto(await requisicao(`/fichas/${id}`)),
  // Entregar um agente do mestre a um jogador: o mestre convida, o jogador aceita ou recusa
  convidarAgente: async (id, usuarioId) => comFoto(await requisicao(`/fichas/${id}/convite`, { method: 'POST', body: { usuarioId } })),
  cancelarConvite: async (id) => comFoto(await requisicao(`/fichas/${id}/convite`, { method: 'DELETE' })),
  convitesDeAgente: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/convites-ficha`)).map(comFoto),
  aceitarConvite: async (id) => comFoto(await requisicao(`/fichas/${id}/convite/aceitar`, { method: 'POST', body: {} })),
  recusarConvite: (id) => requisicao(`/fichas/${id}/convite/recusar`, { method: 'POST', body: {} }),
  // Uma ficha como a arena vê (para recarregar só a que mudou, em vez da lista inteira)
  buscarFichaDaLuta: async (id) => comFoto(await requisicao(`/fichas/${id}?combate=1`)),
  criarFicha: async (campanhaId, ficha) =>
    comFoto(await requisicao(`/campanhas/${campanhaId}/fichas`, { method: 'POST', body: ficha })),
  atualizarFicha: async (id, alteracoes) => comFoto(await requisicao(`/fichas/${id}`, { method: 'PUT', body: alteracoes })),
  excluirFicha: (id) => requisicao(`/fichas/${id}`, { method: 'DELETE' }),

  // Parentes dos agentes (só o dono do agente e o mestre veem): "dados" entra e sai como objeto
  listarParentes: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/parentes`)).map(lerItem),
  criarParente: async (campanhaId, parente) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/parentes`, { method: 'POST', body: parente })),
  atualizarParente: async (id, parente) => lerItem(await requisicao(`/parentes/${id}`, { method: 'PUT', body: parente })),
  excluirParente: (id) => requisicao(`/parentes/${id}`, { method: 'DELETE' }),

  // Meus personagens: os agentes que a conta guarda fora de campanha
  meusPersonagens: () => requisicao('/meus-personagens'),
  novidades: () => requisicao('/novidades'),
  listarAtualizacoes: () => requisicao('/atualizacoes'),
  publicarAtualizacao: (texto) => requisicao('/atualizacoes', { method: 'POST', body: { texto } }),
  excluirAtualizacao: (id) => requisicao(`/atualizacoes/${id}`, { method: 'DELETE' }),
  listarAvisos: (campanhaId) => requisicao(`/campanhas/${campanhaId}/avisos`),
  criarAviso: (campanhaId, texto) => requisicao(`/campanhas/${campanhaId}/avisos`, { method: 'POST', body: { texto } }),
  excluirAviso: (id) => requisicao(`/avisos/${id}`, { method: 'DELETE' }),
  // Envio de um personagem para a campanha (o mestre aceita ou recusa)
  envios: (c) => requisicao(`/campanhas/${c}/envios`),
  enviarPersonagem: (c, personagemId) => requisicao(`/campanhas/${c}/envios`, { method: 'POST', body: { personagemId } }),
  aceitarEnvio: (c, id) => requisicao(`/campanhas/${c}/envios/${id}/aceitar`, { method: 'POST' }),
  recusarEnvio: (c, id) => requisicao(`/campanhas/${c}/envios/${id}/recusar`, { method: 'POST' }),
  cancelarEnvio: (c, id) => requisicao(`/campanhas/${c}/envios/${id}`, { method: 'DELETE' }),
  buscarPersonagem: (id) => requisicao(`/meus-personagens/${id}`),
  criarPersonagem: (personagem) => requisicao('/meus-personagens', { method: 'POST', body: personagem }),
  atualizarPersonagem: (id, alteracoes) => requisicao(`/meus-personagens/${id}`, { method: 'PUT', body: alteracoes }),
  excluirPersonagem: (id) => requisicao(`/meus-personagens/${id}`, { method: 'DELETE' }),

  // Sessões (o número é automático: a próxima da campanha)
  listarSessoes: (campanhaId) => requisicao(`/campanhas/${campanhaId}/sessoes`),
  criarSessao: (campanhaId, sessao) =>
    requisicao(`/campanhas/${campanhaId}/sessoes`, { method: 'POST', body: sessao }),
  atualizarSessao: (id, alteracoes) => requisicao(`/sessoes/${id}`, { method: 'PUT', body: alteracoes }),
  // Relatórios de mapa (ao encerrar a sessão): a lista é leve; a miniatura vem à parte
  relatoriosMapa: (campanhaId) => requisicao(`/campanhas/${campanhaId}/relatorios-mapa`),
  miniaturaRelatorioMapa: (campanhaId, id) => requisicao(`/campanhas/${campanhaId}/relatorios-mapa/${id}/miniatura`),
  criarRelatorioMapa: (campanhaId, relatorio) => requisicao(`/campanhas/${campanhaId}/relatorios-mapa`, { method: 'POST', body: relatorio }),
  apagarRelatorioMapa: (campanhaId, id) => requisicao(`/campanhas/${campanhaId}/relatorios-mapa/${id}`, { method: 'DELETE' }),
  // Sessão ao vivo (só o mestre): ligar = false encerra
  sessaoAoVivo: (campanhaId, id, ligar = true) => requisicao(`/campanhas/${campanhaId}/sessoes/${id}/ao-vivo`, { method: 'POST', body: { ligar } }),
  excluirSessao: (id) => requisicao(`/sessoes/${id}`, { method: 'DELETE' }),

  // Itens da campanha: o banco guarda "dados" em texto; aqui entra e sai como objeto
  listarItens: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/itens`)).map(lerItem),
  criarItem: async (campanhaId, item) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/itens`, { method: 'POST', body: escreverItem(item) })),
  atualizarItem: async (id, item) =>
    lerItem(await requisicao(`/itens/${id}`, { method: 'PUT', body: escreverItem(item) })),
  excluirItem: (id) => requisicao(`/itens/${id}`, { method: 'DELETE' }),
  // Leques: montes de cartas (cada item guarda dados.lequeId)
  listarLeques: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/leques`)).map(lerItem),
  criarLeque: async (campanhaId, leque) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/leques`, { method: 'POST', body: escreverItem(leque) })),
  atualizarLeque: async (id, leque) =>
    lerItem(await requisicao(`/leques/${id}`, { method: 'PUT', body: escreverItem(leque) })),
  excluirLeque: (id) => requisicao(`/leques/${id}`, { method: 'DELETE' }),

  // Arquivos: a lista vem sem o conteúdo (pesado); buscarArquivo traz tudo
  listarArquivos: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/arquivos`)).map(lerItem),
  buscarArquivo: async (id) => lerItem(await requisicao(`/arquivos/${id}`)),
  criarArquivo: async (campanhaId, arquivo) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/arquivos`, { method: 'POST', body: escreverArquivo(arquivo) })),
  // Manda só o que veio: { dados } para liberar/destrancar; com "conteudo" quando o arquivo mudou
  atualizarArquivo: async (id, arquivo) =>
    lerItem(await requisicao(`/arquivos/${id}`, { method: 'PUT', body: escreverArquivo(arquivo) })),
  excluirArquivo: (id) => requisicao(`/arquivos/${id}`, { method: 'DELETE' }),
  // Senha do terminal: { certo, arquivo } (o arquivo já destrancado, quando acerta)
  destrancarArquivo: async (id, senha) => {
    const r = await requisicao(`/arquivos/${id}/destrancar`, { method: 'POST', body: { senha } });
    return r.certo ? { certo: true, arquivo: lerItem(r.arquivo) } : { certo: false };
  },

  // Mapas: a lista vem sem a imagem; buscarMapa traz tudo. atualizarMapa devolve sem a imagem.
  listarMapas: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/mapas`)).map(lerItem),
  buscarMapa: async (id) => lerItem(await requisicao(`/mapas/${id}`)),
  criarMapa: async (campanhaId, mapa) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/mapas`, { method: 'POST', body: escreverMapa(mapa) })),
  atualizarMapa: async (id, mapa) =>
    lerItem(await requisicao(`/mapas/${id}`, { method: 'PUT', body: escreverMapa(mapa) })),
  excluirMapa: (id) => requisicao(`/mapas/${id}`, { method: 'DELETE' }),
  ordenarMapas: (campanhaId, ids) => requisicao(`/campanhas/${campanhaId}/mapas-ordem`, { method: 'PUT', body: { ids } }),
  // Imagem em primeira pessoa (POV) do local: vem e vai à parte ('' = sem POV)
  povDoMapa: async (id) => (await requisicao(`/mapas/${id}/pov`)).pov ?? '',
  salvarPov: async (id, pov) => lerItem(await requisicao(`/mapas/${id}/pov`, { method: 'PUT', body: { pov } })),
  // Imagem de um pino (só o mestre): vem e vai à parte ('' = sem imagem)
  imagemDoPino: async (mapaId, pinoId) => (await requisicao(`/mapas/${mapaId}/pinos/${pinoId}/imagem`)).imagem ?? '',
  salvarImagemDoPino: (mapaId, pinoId, imagem) => requisicao(`/mapas/${mapaId}/pinos/${pinoId}/imagem`, { method: 'PUT', body: { imagem } }),
  mostrarPinoParaTodos: (campanhaId, mapaId, pinoId) => requisicao(`/campanhas/${campanhaId}/vitrine`, { method: 'PUT', body: { mapaId, pinoId } }),
  // Onde o mestre está no mapa (os jogadores seguem): { mapaId }
  focoDoMapa: (campanhaId) => requisicao(`/campanhas/${campanhaId}/foco-mapa`),
  focarMapa: (campanhaId, mapaId, como = null) =>
    requisicao(`/campanhas/${campanhaId}/foco-mapa`, { method: 'PUT', body: { mapaId, como } }),
  // Mover um token: o mestre qualquer um; o jogador o do próprio agente, se o mestre liberou no mapa
  moverToken: (mapaId, fichaId, pos) => requisicao(`/mapas/${mapaId}/token/${fichaId}`, { method: 'PUT', body: pos }),
  pedirMovimento: (mapaId, fichaId, pos) => requisicao(`/mapas/${mapaId}/pedidos`, { method: 'POST', body: { fichaId, ...pos } }),
  tirarPedido: (mapaId, fichaId) => requisicao(`/mapas/${mapaId}/pedidos/${fichaId}`, { method: 'DELETE' }),
  permitirPedido: (mapaId, fichaId) => requisicao(`/mapas/${mapaId}/pedidos/${fichaId}/permitir`, { method: 'POST' }),
  // Mapa ao vivo: arrasto de token e câmera do mestre (não fica salvo)
  mapaAoVivo: (campanhaId, corpo) => requisicao(`/campanhas/${campanhaId}/mapa-ao-vivo`, { method: 'PUT', body: corpo }),
  // Caneta do mestre: repassa o traço para as telas de todos (não fica salvo)
  rabisco: (campanhaId, corpo) => requisicao(`/campanhas/${campanhaId}/rabisco`, { method: 'PUT', body: corpo }),

  // Combates: "dados" entra e sai como objeto
  listarCombates: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/combates`)).map(lerItem),
  // Um combate só (o que o tempo real disse que mudou): não traz de novo todos os da campanha
  buscarCombate: async (id) => lerItem(await requisicao(`/combates/${id}`)),
  criarCombate: async (campanhaId, combate) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/combates`, { method: 'POST', body: escreverCombate(combate) })),
  atualizarCombate: async (id, combate) =>
    lerItem(await requisicao(`/combates/${id}`, { method: 'PUT', body: escreverCombate(combate) })),
  excluirCombate: (id) => requisicao(`/combates/${id}`, { method: 'DELETE' }),
  // Imagem/GIF de fundo do combate (à parte dos dados da luta)
  fundoDoCombate: (id) => requisicao(`/combates/${id}/fundo`),
  salvarFundoDoCombate: (id, imagem) => requisicao(`/combates/${id}/fundo`, { method: 'PUT', body: { imagem } }),

  // Roteiro do mestre: missões ("dados" entra e sai como objeto)
  listarMissoes: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/missoes`)).map(lerItem),
  pistasDoGrupo: (campanhaId) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo`),
  criarPistaDoGrupo: (campanhaId, pista) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo`, { method: 'POST', body: pista }),
  // Som para todos: o mestre toca um arquivo de áudio na tela de cada um (null = parar)
  tocarParaTodos: (campanhaId, arquivoId, loop = false) => requisicao(`/campanhas/${campanhaId}/som`, { method: 'PUT', body: { arquivoId, loop } }),
  somTocando: (campanhaId) => requisicao(`/campanhas/${campanhaId}/som`),
  // Imagem para todos: o mestre mostra a foto de uma ficha na tela de cada um (null = fechar)
  mostrarParaTodos: (campanhaId, fichaId) => requisicao(`/campanhas/${campanhaId}/vitrine`, { method: 'PUT', body: { fichaId } }),
  // O link da foto vem como "/api/fotos/…": no site publicado a API fica em outro endereço (comFoto)
  vitrine: async (campanhaId) => comFoto(await requisicao(`/campanhas/${campanhaId}/vitrine`)),
  mudarPistaDoGrupo: (campanhaId, id, mudancas) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo/${id}`, { method: 'PUT', body: mudancas }),
  muralDaCampanha: (campanhaId) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo/mural`),
  moverNoMural: (campanhaId, chave, x, y) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo/posicao`, { method: 'PUT', body: { chave, x, y } }),
  ligarNoMural: (campanhaId, de, para) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo/fios`, { method: 'POST', body: { de, para } }),
  soltarFio: (campanhaId, fioId) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo/fios/${fioId}`, { method: 'DELETE' }),
  apagarPistaDoGrupo: (campanhaId, id) => requisicao(`/campanhas/${campanhaId}/pistas-do-grupo/${id}`, { method: 'DELETE' }),
  criarMissao: async (campanhaId, missao) =>
    lerItem(await requisicao(`/campanhas/${campanhaId}/missoes`, { method: 'POST', body: escreverMissao(missao) })),
  atualizarMissao: async (id, missao) =>
    lerItem(await requisicao(`/missoes/${id}`, { method: 'PUT', body: escreverMissao(missao) })),
  excluirMissao: (id) => requisicao(`/missoes/${id}`, { method: 'DELETE' }),
  // Quadro de investigação (todos): as pistas que o mestre marcou como encontradas
  investigacao: (campanhaId) => requisicao(`/campanhas/${campanhaId}/investigacao`),
  // O quadro geral da campanha (premissa, verdade, ameaça, relógio, facções, arco, desfechos)
  roteiroDaCampanha: async (campanhaId) => (await requisicao(`/campanhas/${campanhaId}/roteiro`)).dados,
  salvarRoteiroDaCampanha: (campanhaId, dados) =>
    requisicao(`/campanhas/${campanhaId}/roteiro`, { method: 'PUT', body: { dados } }),

  // Música ambiente (YouTube): o mestre recebe { lista, atual }; o jogador só { atual }
  ambiente: () => requisicao('/ambiente'),
  salvarAmbiente: (corpo) => requisicao('/ambiente', { method: 'PUT', body: corpo }),
  musica: (campanhaId) => requisicao(`/campanhas/${campanhaId}/musica`),
  salvarMusica: (campanhaId, corpo) => requisicao(`/campanhas/${campanhaId}/musica`, { method: 'PUT', body: corpo }),
  // Presença: "estou aqui" (aba na tela) e "fiquei em segundo plano e passou o tempo" (o servidor confere e pausa)
  musicaPresenca: (campanhaId) => requisicao(`/campanhas/${campanhaId}/musica/presenca`, { method: 'POST', body: {} }),
  musicaAusencia: (campanhaId) => requisicao(`/campanhas/${campanhaId}/musica/ausencia`, { method: 'POST', body: {} }),

  // Puzzles: "dados" (o que o mestre monta) e "estado" (a mesa) vêm como objeto.
  // O jogador nunca recebe a resposta: o acerto é conferido no servidor (tentarPuzzle)
  listarPuzzles: (campanhaId) => requisicao(`/campanhas/${campanhaId}/puzzles`),
  buscarPuzzle: (id) => requisicao(`/puzzles/${id}`),
  criarPuzzle: (campanhaId, puzzle) => requisicao(`/campanhas/${campanhaId}/puzzles`, { method: 'POST', body: puzzle }),
  atualizarPuzzle: (id, puzzle) => requisicao(`/puzzles/${id}`, { method: 'PUT', body: puzzle }),
  excluirPuzzle: (id) => requisicao(`/puzzles/${id}`, { method: 'DELETE' }),
  // { certo, puzzle, penalidade } · teste = o mestre experimentando (não conta nada)
  tentarPuzzle: (id, resposta, teste = false) => requisicao(`/puzzles/${id}/tentar`, { method: 'POST', body: { resposta, teste } }),
  // Girar ao vivo (cadeado/relógio do grupo): só repassa a posição para as outras telas
  girarPuzzle: (campanhaId, id, posicao) => requisicao(`/campanhas/${campanhaId}/puzzles/${id}/girar`, { method: 'PUT', body: { posicao } }),
  // Cifra: anotar uma letra na tabela (letra '' apaga)
  anotarCifra: (id, unidade, letra) => requisicao(`/puzzles/${id}/tabela`, { method: 'PUT', body: { unidade, letra } }),
  destravarPuzzle: (id, usuarioId = null) => requisicao(`/puzzles/${id}/destravar`, { method: 'POST', body: { usuarioId } }),
  reiniciarPuzzle: (id) => requisicao(`/puzzles/${id}/reiniciar`, { method: 'POST' }),
  // Dicas: o mestre libera/esconde e abre o teste; o resultado do teste (rolado no site ou digitado pelo mestre)
  liberarDica: (id, dicaId, liberada = true) => requisicao(`/puzzles/${id}/dicas/${dicaId}`, { method: 'POST', body: { liberada } }),
  abrirTesteDeDicas: (id, aberto) => requisicao(`/puzzles/${id}/teste`, { method: 'POST', body: { aberto } }),
  testarDicas: (id, corpo) => requisicao(`/puzzles/${id}/testar`, { method: 'POST', body: corpo }),
  // Relógio regressivo: iniciar | pausar | zerar | mais; "acabou" = esta tela viu chegar a zero
  tempoDoPuzzle: (id, acao, minutos) => requisicao(`/puzzles/${id}/tempo`, { method: 'POST', body: { acao, minutos } }),
  tempoAcabou: (id) => requisicao(`/puzzles/${id}/tempo/acabou`, { method: 'POST' }),
  // Lado negativo: o que esta conta deve descontar nos agentes dela, e "vou aplicar" (vale uma vez)
  penalidadesDePuzzle: (campanhaId) => requisicao(`/campanhas/${campanhaId}/puzzles/penalidades`),
  // Item ganho em puzzle para o meu agente: a tela põe na ficha e avisa (vale uma vez só)
  entregasDePuzzle: (campanhaId) => requisicao(`/campanhas/${campanhaId}/puzzles/entregas`),
  aplicarEntrega: (puzzleId, entregaId, fichaId, dono) =>
    requisicao(`/puzzles/${puzzleId}/entregas/${entregaId}/aplicar`, { method: 'POST', body: { fichaId, dono } }),
  aplicarPenalidade: (puzzleId, penalidadeId, fichaId) =>
    requisicao(`/puzzles/${puzzleId}/penalidades/${penalidadeId}/aplicar`, { method: 'POST', body: { fichaId } }),

  // Imagens próprias dos dados de uma ficha (fundo das faces)
  listarImagensDado: (fichaId) => requisicao(`/fichas/${fichaId}/imagens-dado`),
  // Imagem da conta (peça com ficha: 'conta') ou a antiga, de uma ficha
  imagemDado: (fichaId, id) => requisicao(fichaId === 'conta' ? `/imagens-dado/${id}` : `/fichas/${fichaId}/imagens-dado/${id}`),
  // Kits de dados da conta (valem em todas as campanhas)
  meuDado: () => requisicao('/conta/dado'),
  salvarMeuDado: (dado) => requisicao('/conta/dado', { method: 'PUT', body: { dado } }),
  enviarMinhaImagemDado: (imagem) => requisicao('/conta/imagens-dado', { method: 'POST', body: { imagem } }),
  apagarMinhaImagemDado: (id) => requisicao(`/conta/imagens-dado/${id}`, { method: 'DELETE' }),
  enviarImagemDado: (fichaId, imagem) => requisicao(`/fichas/${fichaId}/imagens-dado`, { method: 'POST', body: { imagem } }),
  apagarImagemDado: (fichaId, id) => requisicao(`/fichas/${fichaId}/imagens-dado/${id}`, { method: 'DELETE' }),
};

const escreverMissao = ({ nome, dados }) => ({
  ...(nome !== undefined ? { nome } : {}),
  ...(dados ? { dados: JSON.stringify(dados) } : {}),
});

const escreverCombate =({ nome, sessao_id, dados }) => ({
  ...(nome !== undefined ? { nome } : {}),
  ...(sessao_id !== undefined ? { sessao_id } : {}),
  ...(dados ? { dados: JSON.stringify(dados) } : {}),
});

const escreverMapa = ({ nome, dados, imagem, nevoa }) => ({
  nome,
  ...(dados ? { dados: JSON.stringify(dados) } : {}),
  ...(imagem !== undefined ? { imagem } : {}),
  ...(nevoa !== undefined ? { nevoa } : {}),
});

const escreverArquivo = ({ titulo, dados, conteudo }) => ({
  titulo,
  ...(dados ? { dados: JSON.stringify(dados) } : {}),
  ...(conteudo !== undefined ? { conteudo } : {}),
});

function lerItem(linha) {
  try {
    return { ...linha, dados: JSON.parse(linha.dados || '{}') };
  } catch {
    return { ...linha, dados: {} };
  }
}

const escreverItem = ({ nome, dados }) => ({ nome, dados: JSON.stringify(dados ?? {}) });
 