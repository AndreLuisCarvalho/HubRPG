import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import {
  entrarNoSpotify, ligarApp, ligarPlayer, nomeDoSpotify, sairDoSpotify, spotifyLigado, temConta, tocarUri,
} from '../../musica/spotify';
import styles from './MusicaAmbiente.module.scss';

/*
 * Música ambiente. O mestre escolhe a playlist e controla (tocar, pausar, pular, silenciar para todos);
 * o servidor guarda só o que está tocando ("atual"). Cada pessoa que apertar "Ouvir a música" conecta o
 * próprio Spotify Premium e o player do navegador dela segue o que o mestre faz. Quem não conectar
 * continua sem a música (e só ouve os efeitos). O volume é de cada aparelho.
 * O botão fica no canto de baixo à direita, em qualquer tela da campanha.
 */
const VAZIO = { uri: null, estado: 'parado', versao: 0, pulo: { n: 0, dir: 'proxima' } };
const CHAVE_VOLUME = 'hubrpg:musica-volume';
export const EVENTO_PAINEL = 'hubrpg-musica-painel';     // o menu pede para abrir/fechar o painel
export const EVENTO_ESTADO = 'hubrpg-musica-estado';     // o painel avisa o menu: { noAr }
// Celular e tablet: o player do navegador pesa e muitas vezes nem toca; o melhor é controlar o app do Spotify
const ehAparelhoMovel = () => navigator.maxTouchPoints > 0 && /Android|iPhone|iPad/i.test(navigator.userAgent);

function Icone({ nome }) {
  const caminhos = {
    nota: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
    tocar: <path d="M7 4v16l13-8z" />,
    pausar: <><path d="M8 4v16" /><path d="M16 4v16" /></>,
    proxima: <><path d="M5 4v16l11-8z" /><path d="M19 4v16" /></>,
    anterior: <><path d="M19 4v16L8 12z" /><path d="M5 4v16" /></>,
    mudo: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9l5 6" /><path d="M22 9l-5 6" /></>,
    som: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16.5 8.5a5 5 0 0 1 0 7" /></>,
    fechar: <><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>,
    lixo: <><path d="M4 7h16" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {caminhos[nome]}
    </svg>
  );
}

export default function MusicaAmbiente({ campanha }) {
  const mestre = campanha.papel === 'mestre';
  const [atual, setAtual] = useState(VAZIO);
  const [lista, setLista] = useState([]);
  const [aberto, setAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [erro, setErro] = useState('');
  const [nome, setNome] = useState('');
  const [link, setLink] = useState('');
  const [volume, setVolume] = useState(() => {
    const v = Number(localStorage.getItem(CHAVE_VOLUME));
    return Number.isFinite(v) && v > 0 ? v : 0.6;
  });
  const player = useRef(null);
  const aparelho = useRef(null);
  const aplicado = useRef(null);   // { uri, estado, pulo }: o que este aparelho já fez
  const fila = useRef(Promise.resolve());
  const atualRef = useRef(atual);
  useEffect(() => { atualRef.current = atual; });

  const carregar = useCallback(() => {
    api.musica(campanha.id).then((m) => {
      setAtual({ ...VAZIO, ...m.atual });
      if (m.lista) setLista(m.lista);
    }).catch(() => {});
  }, [campanha.id]);

  useEffect(carregar, [carregar]);
  useAoMudar(campanha.id, ['musica'], carregar, { esperar: false });

  // Faz este aparelho acompanhar o que o mestre quer (uma coisa de cada vez)
  const aplicar = useCallback((a) => {
    fila.current = fila.current.then(async () => {
      const p = player.current;
      if (!p || !aparelho.current) return;
      const antes = aplicado.current ?? { uri: null, estado: 'parado', pulo: a.pulo.n };
      try {
        if (!a.uri || a.estado === 'parado') {
          if (antes.estado !== 'parado') await p.pause();
        } else if (a.estado === 'pausado') {
          await p.pause();
        } else if (a.uri !== antes.uri || antes.estado === 'parado') {
          await tocarUri(aparelho.current === 'app' ? null : aparelho.current, a.uri);
        } else if (a.pulo.n !== antes.pulo) {
          await (a.pulo.dir === 'anterior' ? p.previousTrack() : p.nextTrack());
        } else {
          await p.resume();
        }
        setErro('');
      } catch (e) {
        setErro(e.message);
      }
      aplicado.current = { uri: a.uri, estado: a.estado, pulo: a.pulo.n };
    });
  }, []);

  useEffect(() => { if (ouvindo) aplicar(atual); }, [atual, ouvindo, aplicar]);
  useEffect(() => {
    const espera = setTimeout(() => player.current?.setVolume(volume), 300);   // não manda a cada pixel do controle
    return () => clearTimeout(espera);
  }, [volume]);
  // Saiu da campanha: desliga o player deste aparelho
  useEffect(() => () => player.current?.disconnect(), []);

  // modo: 'app' (controla o app do Spotify do aparelho) ou 'navegador' (player dentro do site)
  async function ouvir(modo = ehAparelhoMovel() ? 'app' : 'navegador') {
    if (!temConta()) return entrarNoSpotify();   // volta para cá depois do login
    setLigando(true);
    setErro('');
    try {
      if (modo === 'app') {
        player.current = await ligarApp();
        aparelho.current = 'app';
      } else {
        const { player: p, deviceId } = await ligarPlayer({ volume, aoErro: setErro });
        player.current = p;
        aparelho.current = deviceId;
      }
      aplicado.current = { uri: null, estado: 'parado', pulo: atualRef.current.pulo.n };
      setOuvindo(true);
    } catch (e) {
      setErro(e.message);
    }
    setLigando(false);
  }

  function pararDeOuvir() {
    player.current?.disconnect();
    player.current = null;
    aparelho.current = null;
    setOuvindo(false);
  }

  function desconectar() {
    pararDeOuvir();
    sairDoSpotify();
  }

  /* ---------- Controles do mestre ---------- */
  async function enviar(corpo) {
    setErro('');
    try {
      const r = await api.salvarMusica(campanha.id, corpo);
      setAtual({ ...VAZIO, ...r.atual });
      setLista(r.lista);
    } catch (e) {
      setErro(e.message);
    }
  }

  async function adicionar(e) {
    e.preventDefault();
    if (!link.trim()) return;
    const novo = { id: '', nome: nome.trim(), link: link.trim() };
    // Sem nome: tenta buscar no Spotify (se este mestre já entrou)
    if (!novo.nome && temConta()) {
      const uri = link.trim();
      const m = uri.match(/(playlist|album|track|artist|show|episode)[/:]([A-Za-z0-9]{22})/);
      if (m) novo.nome = (await nomeDoSpotify(`spotify:${m[1]}:${m[2]}`)) ?? '';
    }
    if (!novo.nome) novo.nome = `Playlist ${lista.length + 1}`;
    await enviar({ lista: [...lista.map((i) => ({ id: i.id, nome: i.nome, uri: i.uri })), novo] });
    setNome('');
    setLink('');
  }

  const tocandoAgora = atual.uri && atual.estado === 'tocando';
  const itemAtual = lista.find((i) => i.uri === atual.uri);

  // O botão Música fica no menu lateral (ele abre este painel); avisa o menu quando há música no ar
  const noAr = Boolean(ouvindo && tocandoAgora);
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(EVENTO_ESTADO, { detail: { noAr } }));
  }, [noAr]);
  useEffect(() => {
    const alternar = () => setAberto((a) => !a);
    window.addEventListener(EVENTO_PAINEL, alternar);
    return () => window.removeEventListener(EVENTO_PAINEL, alternar);
  }, []);

  if (!spotifyLigado && !mestre) return null;

  return (
    <div className={styles.caixa}>
      {aberto && (
        <section className={styles.painel} aria-label="Música ambiente">
          <header>
            <b>Música ambiente</b>
            <button type="button" onClick={() => setAberto(false)} aria-label="Fechar"><Icone nome="fechar" /></button>
          </header>

          <>
              <p className={styles.agora}>
                {atual.uri ? <>{atual.estado === 'tocando' ? 'Tocando para todos' : 'Pausada'}: <b>{itemAtual?.nome ?? 'música'}</b></> : 'Nada tocando'}
              </p>

              {mestre && (
                <div className={styles.controles}>
                  <button type="button" onClick={() => enviar({ atual: { estado: 'tocando', pulo: 'anterior' } })} disabled={!atual.uri} aria-label="Faixa anterior" title="Faixa anterior"><Icone nome="anterior" /></button>
                  <button
                    type="button"
                    className={styles.principal}
                    onClick={() => enviar({ atual: { estado: tocandoAgora ? 'pausado' : 'tocando' } })}
                    disabled={!atual.uri}
                    aria-label={tocandoAgora ? 'Pausar para todos' : 'Retomar para todos'}
                    title={tocandoAgora ? 'Pausar para todos' : 'Retomar para todos'}
                  ><Icone nome={tocandoAgora ? 'pausar' : 'tocar'} /></button>
                  <button type="button" onClick={() => enviar({ atual: { estado: 'tocando', pulo: 'proxima' } })} disabled={!atual.uri} aria-label="Próxima faixa" title="Próxima faixa"><Icone nome="proxima" /></button>
                  <button type="button" className={styles.silenciar} onClick={() => enviar({ atual: { uri: null, estado: 'parado' } })} disabled={!atual.uri} title="Para a música em todos os aparelhos">
                    <Icone nome="mudo" /> Silenciar para todos
                  </button>
                </div>
              )}

              {!spotifyLigado ? (
                <p className={styles.aviso}>Para ouvir, falta configurar o Spotify neste site (o Client ID do aplicativo do Spotify).</p>
              ) : (
              <>
              <label className={styles.volume}>
                <Icone nome="som" />
                <span>Volume deste aparelho</span>
                <input
                  type="range" min="0" max="1" step="0.05" value={volume}
                  onChange={(e) => { setVolume(Number(e.target.value)); localStorage.setItem(CHAVE_VOLUME, e.target.value); }}
                />
              </label>

              {ouvindo ? (
                <button type="button" className={styles.link} onClick={pararDeOuvir}>Parar de ouvir neste aparelho</button>
              ) : (
                <>
                  <button type="button" className={styles.ouvir} onClick={() => ouvir('app')} disabled={ligando}>
                    {ligando ? 'Conectando…' : temConta() ? 'Ouvir no app do Spotify' : 'Conectar o Spotify e ouvir'}
                  </button>
                  {temConta() && <button type="button" onClick={() => ouvir('navegador')} disabled={ligando}>Ouvir pelo navegador</button>}
                  <p className={styles.aviso}>No app: abra o Spotify neste aparelho e toque qualquer música uma vez. Pelo navegador: só em computador.</p>
                </>
              )}
              {temConta() && <button type="button" className={styles.link} onClick={desconectar}>Desconectar minha conta do Spotify</button>}
              </>
              )}

              {mestre && (
                <>
                  <h4>Playlists da campanha</h4>
                  <ul className={styles.lista}>
                    {lista.length === 0 && <li className={styles.vazio}>Cole abaixo o link de uma playlist do Spotify.</li>}
                    {lista.map((i) => (
                      <li key={i.id} data-ativa={i.uri === atual.uri ? true : undefined}>
                        <button type="button" onClick={() => enviar({ atual: { uri: i.uri, estado: 'tocando' } })} title="Tocar para todos">
                          <Icone nome="tocar" /> <span>{i.nome}</span>
                        </button>
                        <button type="button" className={styles.lixo} onClick={() => enviar({ lista: lista.filter((x) => x.id !== i.id).map((x) => ({ id: x.id, nome: x.nome, uri: x.uri })) })} aria-label={`Tirar ${i.nome}`} title="Tirar da lista"><Icone nome="lixo" /></button>
                      </li>
                    ))}
                  </ul>
                  <form onSubmit={adicionar} className={styles.novo}>
                    <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome (opcional)" maxLength={60} />
                    <input value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link da playlist no Spotify" inputMode="url" />
                    <button type="submit" disabled={!link.trim()}>Guardar</button>
                  </form>
                </>
              )}
          </>
          {erro && <p className="erro" role="alert">{erro}</p>}
        </section>
      )}

      {/* Jogador: quando o mestre toca algo, um convite para ouvir (o resto fica no menu) */}
      {!mestre && !ouvindo && !aberto && tocandoAgora && (
        <button type="button" className={styles.convite} onClick={() => ouvir()} disabled={ligando}>
          <Icone nome="nota" />
          <span>{ligando ? 'Conectando…' : 'Ouvir a música'}</span>
        </button>
      )}
      {!aberto && erro && !mestre && <p className={styles.erroSolto} role="alert">{erro}</p>}
    </div>
  );
}
