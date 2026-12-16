/*
 * Spotify no navegador de cada pessoa (precisa do Premium de quem ouve).
 * - Entrar: OAuth com PKCE (sem segredo no site). O Client ID vem de VITE_SPOTIFY_CLIENT_ID.
 *   O endereço de retorno é a raiz do site (ex.: https://hubrpg.vercel.app/ ou http://127.0.0.1:5173/) e
 *   precisa estar cadastrado no painel do Spotify. Quando volta, voltarDoSpotify() troca o código pelo token.
 * - Tocar: Web Playback SDK. O navegador vira um "aparelho" do Spotify chamado "HubRPG".
 * O servidor do HubRPG nunca vê o token: ele só guarda o que o mestre quer tocar.
 */
export const CLIENT_ID = import.meta.env.VITE_SPOTIFY_CLIENT_ID?.trim() || '';
export const spotifyLigado = Boolean(CLIENT_ID);

const CHAVE_TOKEN = 'hubrpg:spotify';
const CHAVE_PKCE = 'hubrpg:spotify-pkce';
const ESCOPOS = 'streaming user-read-email user-read-private user-modify-playback-state user-read-playback-state';
const redirecionar = () => `${window.location.origin}/`;

const base64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const aleatorio = (n) => base64url(crypto.getRandomValues(new Uint8Array(n)));

/* ---------- Token ---------- */
function lerTokens() {
  try { return JSON.parse(localStorage.getItem(CHAVE_TOKEN) || 'null'); } catch { return null; }
}
function guardarTokens(r, antigo) {
  const t = {
    acesso: r.access_token,
    renovar: r.refresh_token ?? antigo?.renovar,
    expira: Date.now() + (r.expires_in - 60) * 1000,
  };
  localStorage.setItem(CHAVE_TOKEN, JSON.stringify(t));
  return t;
}
export const temConta = () => Boolean(lerTokens()?.renovar);
export function sairDoSpotify() { localStorage.removeItem(CHAVE_TOKEN); }

async function pedirToken(corpo) {
  const r = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ client_id: CLIENT_ID, ...corpo }),
  });
  if (!r.ok) throw new Error('O Spotify recusou o login');
  return r.json();
}

/** O token de acesso (renova sozinho quando vence) */
export async function tokenDeAcesso() {
  const t = lerTokens();
  if (!t?.renovar) throw new Error('Conecte o Spotify primeiro');
  if (Date.now() < t.expira) return t.acesso;
  try {
    return guardarTokens(await pedirToken({ grant_type: 'refresh_token', refresh_token: t.renovar }), t).acesso;
  } catch (e) {
    sairDoSpotify();
    throw e;
  }
}

/* ---------- Entrar (PKCE) ---------- */
export async function entrarNoSpotify() {
  const verificador = aleatorio(64);
  const estado = aleatorio(16);
  const desafio = base64url(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verificador)));
  sessionStorage.setItem(CHAVE_PKCE, JSON.stringify({ verificador, estado, volta: window.location.pathname + window.location.search }));
  const p = new URLSearchParams({
    client_id: CLIENT_ID, response_type: 'code', redirect_uri: redirecionar(), scope: ESCOPOS,
    code_challenge_method: 'S256', code_challenge: desafio, state: estado,
  });
  window.location.assign(`https://accounts.spotify.com/authorize?${p}`);
}

/** Na volta do Spotify (?code=…): troca o código pelo token. Devolve o caminho de onde a pessoa saiu (ou null). */
export async function voltarDoSpotify() {
  const q = new URLSearchParams(window.location.search);
  const guardado = (() => { try { return JSON.parse(sessionStorage.getItem(CHAVE_PKCE) || 'null'); } catch { return null; } })();
  if (!guardado || !q.get('state') || q.get('state') !== guardado.estado) return null;
  sessionStorage.removeItem(CHAVE_PKCE);
  if (q.get('code')) {
    guardarTokens(await pedirToken({
      grant_type: 'authorization_code', code: q.get('code'), redirect_uri: redirecionar(), code_verifier: guardado.verificador,
    }));
  }
  return guardado.volta || '/';
}
export const voltandoDoSpotify = () => {
  const q = new URLSearchParams(window.location.search);
  return Boolean(q.get('state') && sessionStorage.getItem(CHAVE_PKCE) && (q.get('code') || q.get('error')));
};

/* ---------- Player (Web Playback SDK) ---------- */
let sdkPronto = null;
function carregarSdk() {
  if (!sdkPronto) {
    sdkPronto = new Promise((ok, falhar) => {
      if (window.Spotify) return ok(window.Spotify);
      window.onSpotifyWebPlaybackSDKReady = () => ok(window.Spotify);
      const s = document.createElement('script');
      s.src = 'https://sdk.scdn.co/spotify-player.js';
      s.async = true;
      s.onerror = () => { sdkPronto = null; falhar(new Error('Não foi possível carregar o player do Spotify')); };
      document.head.appendChild(s);
    });
  }
  return sdkPronto;
}

/**
 * Liga o player deste navegador. Chame num toque do usuário (o navegador só libera o som assim).
 * Devolve { player, deviceId }. aoMudar(estado) recebe o que o SDK informa (faixa, pausado…).
 */
export async function ligarPlayer({ volume = 0.6, aoMudar, aoErro }) {
  const Spotify = await carregarSdk();
  const player = new Spotify.Player({
    name: 'HubRPG',
    getOAuthToken: (dar) => tokenDeAcesso().then(dar).catch(() => aoErro?.('Entre no Spotify de novo')),
    volume,
  });
  player.addListener('initialization_error', ({ message }) => aoErro?.(message));
  player.addListener('authentication_error', () => { sairDoSpotify(); aoErro?.('Entre no Spotify de novo'); });
  player.addListener('account_error', () => aoErro?.('Tocar aqui exige o Spotify Premium'));
  player.addListener('playback_error', ({ message }) => aoErro?.(message));
  player.addListener('player_state_changed', (e) => aoMudar?.(e));
  // O navegador só deixa tocar depois de um toque: isto destrava o som
  player.activateElement?.();
  const deviceId = await new Promise((ok, falhar) => {
    player.addListener('ready', ({ device_id: id }) => ok(id));
    player.addListener('not_ready', () => aoErro?.('O player do Spotify caiu'));
    player.connect().then((deu) => { if (!deu) falhar(new Error('Não foi possível conectar ao Spotify')); });
  });
  return { player, deviceId };
}

/** Manda o aparelho tocar uma playlist/álbum/faixa (spotify:…). Sem deviceId: o aparelho ativo do Spotify. */
export async function tocarUri(deviceId, uri) {
  const corpo = uri.startsWith('spotify:track:') || uri.startsWith('spotify:episode:') ? { uris: [uri] } : { context_uri: uri };
  await chamar('PUT', 'play', deviceId, corpo);
}

const ERROS = {
  401: 'Entre no Spotify de novo',
  403: 'Controlar o Spotify exige o Premium',
  404: 'Abra o app do Spotify neste aparelho e toque qualquer música uma vez',
};
/** Um comando do Web API do Spotify para o aparelho (deviceId vazio = o aparelho ativo) */
async function chamar(metodo, comando, deviceId, corpo, consulta = '') {
  const q = [deviceId && `device_id=${encodeURIComponent(deviceId)}`, consulta].filter(Boolean).join('&');
  const r = await fetch(`https://api.spotify.com/v1/me/player/${comando}${q ? `?${q}` : ''}`, {
    method: metodo,
    headers: { Authorization: `Bearer ${await tokenDeAcesso()}`, ...(corpo ? { 'Content-Type': 'application/json' } : {}) },
    body: corpo ? JSON.stringify(corpo) : undefined,
  });
  if (r.status === 401) sairDoSpotify();
  if (!r.ok && r.status !== 204) throw new Error(ERROS[r.status] ?? 'O Spotify não conseguiu fazer isso');
}

/*
 * Modo "app do Spotify": em vez do player do navegador (que pesa e não funciona em vários celulares/tablets),
 * o HubRPG controla o app do Spotify que a pessoa já tem aberto no aparelho (Spotify Connect).
 * Devolve algo com os mesmos comandos do player do navegador.
 */
export async function ligarApp() {
  const token = await tokenDeAcesso();
  const r = await fetch('https://api.spotify.com/v1/me/player/devices', { headers: { Authorization: `Bearer ${token}` } });
  if (r.status === 401) sairDoSpotify();
  if (r.status === 401 || r.status === 403) throw new Error(ERROS[r.status]);
  const aparelhos = r.ok ? (await r.json()).devices ?? [] : [];
  if (!aparelhos.length) throw new Error(ERROS[404]);
  return {
    pause: () => chamar('PUT', 'pause'),
    resume: () => chamar('PUT', 'play'),
    nextTrack: () => chamar('POST', 'next'),
    previousTrack: () => chamar('POST', 'previous'),
    // Alguns aparelhos (celulares) não aceitam volume por aqui: o volume é o do próprio aparelho
    setVolume: (v) => chamar('PUT', 'volume', null, null, `volume_percent=${Math.round(v * 100)}`).catch(() => {}),
    disconnect: () => {},
  };
}

/** O nome da playlist/álbum, para o mestre não precisar digitar (null se não der) */
export async function nomeDoSpotify(uri) {
  try {
    const [, tipo, id] = uri.split(':');
    const r = await fetch(`https://api.spotify.com/v1/${tipo}s/${id}?fields=name`, { headers: { Authorization: `Bearer ${await tokenDeAcesso()}` } });
    return r.ok ? (await r.json()).name : null;
  } catch { return null; }
}
