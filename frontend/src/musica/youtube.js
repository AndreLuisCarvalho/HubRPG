/*
 * YouTube no navegador de cada pessoa (sem conta e sem cadastro).
 * Usa o player embutido oficial (IFrame API). O servidor do HubRPG só guarda o que o mestre quer tocar
 * ("youtube:playlist:ID" ou "youtube:video:ID"); cada aparelho toca no próprio player.
 */
let apiPronta = null;
function carregarApi() {
  if (!apiPronta) {
    apiPronta = new Promise((ok, falhar) => {
      if (window.YT?.Player) return ok(window.YT);
      const anterior = window.onYouTubeIframeAPIReady;
      window.onYouTubeIframeAPIReady = () => { anterior?.(); ok(window.YT); };
      const s = document.createElement('script');
      s.src = 'https://www.youtube.com/iframe_api';
      s.async = true;
      s.onerror = () => { apiPronta = null; falhar(new Error('Não foi possível carregar o player do YouTube')); };
      document.head.appendChild(s);
    });
  }
  return apiPronta;
}

const ERROS = {
  2: 'O link do YouTube não funciona',
  5: 'O YouTube não conseguiu tocar isso neste aparelho',
  100: 'Esse vídeo não existe mais ou é privado',
  101: 'O dono desse vídeo não deixa tocar fora do YouTube. Troque por outro',
  150: 'O dono desse vídeo não deixa tocar fora do YouTube. Troque por outro',
};

/** "youtube:playlist:ID" -> { tipo: 'playlist', id } (ou null) */
export function lerUri(uri) {
  const m = String(uri ?? '').match(/^youtube:(playlist|video):([A-Za-z0-9_-]+)$/);
  return m ? { tipo: m[1], id: m[2] } : null;
}

/**
 * Liga o player deste navegador dentro de "pai" (um elemento que fica na página, pequeno).
 * Chame num toque do usuário (o navegador só libera o som assim).
 * Devolve { pause, resume, nextTrack, previousTrack, setVolume, tocar(uri), disconnect }.
 */
export async function ligarPlayer({ pai, volume = 0.6, aoErro }) {
  const YT = await carregarApi();
  const alvo = document.createElement('div');
  pai.appendChild(alvo);
  let atualTipo = null;
  let player;
  await new Promise((ok, falhar) => {
    const limite = setTimeout(() => falhar(new Error('O player do YouTube não respondeu')), 15000);
    player = new YT.Player(alvo, {
      width: '200', height: '200',
      playerVars: { playsinline: 1, controls: 0, disablekb: 1, rel: 0, fs: 0, origin: window.location.origin },
      events: {
        onReady: () => { clearTimeout(limite); ok(); },
        onError: (e) => aoErro?.(ERROS[e.data] ?? 'O YouTube não conseguiu tocar isso'),
        onStateChange: (e) => {
          if (e.data !== YT.PlayerState.ENDED) return;
          // Música de ambiente repete: um vídeo solto volta ao começo; a playlist volta à primeira faixa quando acaba a última.
          // (Não usamos setLoop: logo depois de loadPlaylist ele recarregava a playlist anterior e a fita nova tocava a antiga.)
          if (atualTipo === 'video') { player.seekTo(0); player.playVideo(); }
          else if (atualTipo === 'playlist') {
            const total = player.getPlaylist?.()?.length ?? 0;
            if (total > 0 && (player.getPlaylistIndex?.() ?? 0) >= total - 1) player.playVideoAt(0);
          }
        },
      },
    });
  });
  player.setVolume(Math.round(volume * 100));
  let tentativa = 0;
  // Espera a lista do Mix chegar e toca a faixa do link (se outra tocar() chegar nesse meio tempo, desiste)
  function irParaSemente(semente, minha) {
    let n = 0;
    const t = setInterval(() => {
      if (minha !== tentativa || ++n > 25) { clearInterval(t); return; }
      const lista = player.getPlaylist?.() ?? [];
      const i = lista.indexOf(semente);
      if (i < 0) return;
      clearInterval(t);
      if (i > 0 && (player.getPlaylistIndex?.() ?? 0) === 0) player.playVideoAt(i);
    }, 400);
  }
  return {
    // indice = faixa da playlist; inicio = segundo em que entra (para todos ouvirem no mesmo minuto)
    tocar(uri, { indice = 0, inicio = 0 } = {}) {
      const u = lerUri(uri);
      if (!u) throw new Error('Link do YouTube inválido');
      atualTipo = u.tipo;
      tentativa += 1;
      const startSeconds = Math.max(0, inicio);
      if (u.tipo === 'playlist') {
        // Sem parar antes, o YouTube troca o nome da playlist mas continua tocando os vídeos da anterior
        player.stopVideo?.();
        player.loadPlaylist({ list: u.id, listType: 'playlist', index: indice, startSeconds });
        // Mix do YouTube ("RD" + id): a lista gira em torno do vídeo do link, mas começa em outra faixa. Vai para o vídeo do link
        if (u.id.startsWith('RD') && indice === 0) irParaSemente(u.id.slice(2), tentativa);
      } else {
        player.loadVideoById({ videoId: u.id, startSeconds });
      }
    },
    tempo: () => player.getCurrentTime?.() ?? 0,
    indice: () => (atualTipo === 'playlist' ? player.getPlaylistIndex?.() ?? 0 : 0),
    titulo: () => player.getVideoData?.()?.title ?? '',
    ir: (segundos) => player.seekTo(Math.max(0, segundos), true),
    tocando: () => player.getPlayerState?.() === YT.PlayerState.PLAYING,
    pause: () => player.pauseVideo(),
    resume: () => player.playVideo(),
    nextTrack: () => player.nextVideo(),
    previousTrack: () => player.previousVideo(),
    setVolume: (v) => player.setVolume(Math.round(v * 100)),
    disconnect: () => { try { player.destroy(); } catch { /* já saiu */ } alvo.remove(); },
  };
}

/** O título do vídeo/playlist, para o mestre não precisar digitar (null se não der) */
export async function nomeDoYoutube(link) {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?format=json&url=${encodeURIComponent(link)}`);
    return r.ok ? (await r.json()).title ?? null : null;
  } catch { return null; }
}
