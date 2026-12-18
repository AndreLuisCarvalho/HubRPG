import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import { ligarPlayer, nomeDoYoutube } from '../../musica/youtube';
import { useAmbiente } from '../../musica/ambiente';
import LinhaAmbiente from '../../components/FitaAmbiente/LinhaAmbiente';
import styles from './MusicaAmbiente.module.scss';

/*
 * Rádio da mesa. O mestre escolhe a "estação" (playlist) e controla (tocar, pausar, pular, silenciar para todos);
 * o servidor guarda o que está tocando ("atual") e o minuto em que está. Cada pessoa que ligar o rádio no
 * próprio aparelho toca no player do YouTube (sem conta) e acompanha o mestre, no mesmo minuto.
 * Quem não ligar continua sem a música (e só ouve os efeitos). O volume é de cada aparelho.
 */
const VAZIO = { uri: null, nome: '', estado: 'parado', versao: 0, pulo: { n: 0, dir: 'proxima' }, posicao: 0, indice: 0, desde: 0 };
const CHAVE_VOLUME = 'hubrpg:musica-volume';
const CHAVE_DISCO = 'hubrpg:musica-disco';        // 1 = o rádio guardado vira o disco de vinil
const CHAVE_POS_DISCO = 'hubrpg:musica-disco-pos';   // { lado: 'esq' | 'dir', topo }
const TAM_DISCO = 56;
const FOLGA = 4;                 // segundos de diferença aceitos antes de acertar o minuto
const MARCO = 15000;             // o mestre avisa o minuto a cada 15 s
const PRESENCA = 5 * 60 * 1000;  // com a aba na tela e música tocando, avisa "estou aqui" a cada 5 min
const AUSENCIA = 15 * 60 * 1000 + 30000;   // em segundo plano por tanto tempo: pede ao servidor para conferir e pausar
export const EVENTO_PAINEL = 'hubrpg-musica-painel';     // o menu pede para abrir/fechar o painel
export const EVENTO_ESTADO = 'hubrpg-musica-estado';     // o painel avisa o menu: { noAr }

const LIMITE_FITAS = 5;
const CORES_FITA = ['#c0452e', '#d49a2a', '#3f8f6b', '#3b77b8', '#8a52a8'];
const corDaFita = (texto) => CORES_FITA[[...String(texto)].reduce((n, c) => n + c.charCodeAt(0), 0) % CORES_FITA.length];
const limitar = (v) => Math.min(1, Math.max(0, v));
const tempoTexto = (s) => {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

function Icone({ nome }) {
  const caminhos = {
    nota: <><path d="M9 18V5l11-2v13" /><circle cx="6" cy="18" r="3" /><circle cx="17" cy="16" r="3" /></>,
    tocar: <path d="M7 4v16l13-8z" />,
    pausar: <><path d="M8 4v16" /><path d="M16 4v16" /></>,
    proxima: <><path d="M5 4v16l11-8z" /><path d="M19 4v16" /></>,
    anterior: <><path d="M19 4v16L8 12z" /><path d="M5 4v16" /></>,
    mudo: <><path d="M4 9v6h4l5 4V5L8 9z" /><path d="M17 9l5 6" /><path d="M22 9l-5 6" /></>,
    fechar: <><path d="M6 6l12 12" /><path d="M18 6L6 18" /></>,
    lixo: <><path d="M4 7h16" /><path d="M10 11v6" /><path d="M14 11v6" /><path d="M6 7l1 13h10l1-13" /><path d="M9 7V4h6v3" /></>,
    disco: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="3" /></>,
    ligar: <><path d="M12 3v9" /><path d="M6.3 6.3a8 8 0 1 0 11.4 0" /></>,
  };
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {caminhos[nome]}
    </svg>
  );
}

/** Uma fita cassete: etiqueta com o nome e dois rolos que giram enquanto toca */
function Fita({ nome, cor, girando, emPe }) {
  return (
    <span className={styles.fita} data-em-pe={emPe ? true : undefined} style={{ '--cor-fita': cor }}>
      <span className={styles.etiqueta}>{nome}</span>
      <span className={styles.janela}>
        <i className={styles.rolo} data-girando={girando ? true : undefined} />
        <i className={styles.rolo} data-girando={girando ? true : undefined} />
      </span>
    </span>
  );
}

/** Botão giratório de volume: arraste para cima/baixo (ou use as setas do teclado) */
function BotaoVolume({ valor, onMudar }) {
  const arrasto = useRef(null);
  return (
    <div
      className={styles.botao}
      role="slider"
      tabIndex={0}
      aria-label="Volume deste aparelho"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={Math.round(valor * 100)}
      title="Volume deste aparelho (arraste)"
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        const r = e.currentTarget.getBoundingClientRect();
        arrasto.current = { cx: r.left + r.width / 2, cy: r.top + r.height / 2, ang: Math.atan2(e.clientY - (r.top + r.height / 2), e.clientX - (r.left + r.width / 2)), v: valor };
      }}
      onPointerMove={(e) => {
        const a = arrasto.current;
        if (!a) return;
        // Gira como um botão de verdade: sentido horário aumenta, anti-horário diminui
        const ang = Math.atan2(e.clientY - a.cy, e.clientX - a.cx);
        let d = ang - a.ang;
        if (d > Math.PI) d -= 2 * Math.PI;
        if (d < -Math.PI) d += 2 * Math.PI;
        a.ang = ang;
        a.v = limitar(a.v + d / (1.5 * Math.PI));   // 270° = do mínimo ao máximo
        onMudar(a.v);
      }}
      onPointerUp={() => { arrasto.current = null; }}
      onPointerCancel={() => { arrasto.current = null; }}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp' || e.key === 'ArrowRight') { e.preventDefault(); onMudar(limitar(valor + 0.05)); }
        if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); onMudar(limitar(valor - 0.05)); }
      }}
    >
      <span className={styles.ponteiro} style={{ transform: `rotate(${-135 + valor * 270}deg)` }} />
    </div>
  );
}

export default function MusicaAmbiente({ campanha }) {
  const mestre = campanha.papel === 'mestre';
  const ambiente = useAmbiente();   // a fita da música ambiente do site (tocada pelo motor em App)
  const [atual, setAtual] = useState(VAZIO);
  const [lista, setLista] = useState([]);
  const [aberto, setAberto] = useState(false);
  const [ouvindo, setOuvindo] = useState(false);
  const [ligando, setLigando] = useState(false);
  const [erro, setErro] = useState('');
  const [nome, setNome] = useState('');
  const [link, setLink] = useState('');
  const [disco, setDisco] = useState(() => {
    const v = localStorage.getItem(CHAVE_DISCO);
    return v === null ? window.matchMedia('(max-width: 800px)').matches : v === '1';   // no celular já nasce disco
  });
  const [posDisco, setPosDisco] = useState(() => {
    try {
      const p = JSON.parse(localStorage.getItem(CHAVE_POS_DISCO));
      if (p && (p.lado === 'esq' || p.lado === 'dir') && Number.isFinite(p.topo)) return p;
    } catch { /* sem posição guardada */ }
    return { lado: 'esq', topo: null };
  });
  const [arrastando, setArrastando] = useState(null);   // { x, y } enquanto o disco é arrastado
  const gesto = useRef(null);
  const [adicionando, setAdicionando] = useState(false);   // o cartãozinho para gravar uma fita
  const [, setRelogio] = useState(0);   // só faz o visor andar
  const [faixa, setFaixa] = useState('');
  const [desvio, setDesvio] = useState(0);   // relógio do servidor menos o deste aparelho (ms)
  const [volume, setVolume] = useState(() => {
    const v = Number(localStorage.getItem(CHAVE_VOLUME));
    return Number.isFinite(v) && v > 0 ? v : 0.6;
  });
  const player = useRef(null);
  const pai = useRef(null);        // onde o player do YouTube é criado (pequeno, na página)
  const aplicado = useRef(null);   // { uri, estado, pulo }: o que este aparelho já fez
  const carregado = useRef(null);  // a música que está carregada no player deste aparelho
  const fila = useRef(Promise.resolve());
  const atualRef = useRef(atual);
  useEffect(() => { atualRef.current = atual; });

  const aceitar = useCallback((m) => {
    if (m.agora) setDesvio(m.agora - Date.now());
    setAtual({ ...VAZIO, ...m.atual });
    if (m.lista) setLista(m.lista);
  }, []);
  const carregar = useCallback(() => { api.musica(campanha.id).then(aceitar).catch(() => {}); }, [campanha.id, aceitar]);

  useEffect(carregar, [carregar]);
  useAoMudar(campanha.id, ['musica'], carregar, { esperar: false });

  // O minuto em que a música deveria estar agora (igual para todos)
  const esperado = useCallback((a) => (
    a.estado === 'tocando' ? a.posicao + (Date.now() + desvio - a.desde) / 1000 : a.posicao
  ), [desvio]);

  // Faz este aparelho acompanhar o que o mestre quer (uma coisa de cada vez)
  const aplicar = useCallback((a) => {
    fila.current = fila.current.then(async () => {
      const p = player.current;
      if (!p) return;
      const antes = aplicado.current ?? { uri: null, estado: 'parado', pulo: a.pulo.n };
      const minuto = esperado(a);
      const tocarDoMinuto = () => { p.tocar(a.uri, { indice: a.indice, inicio: minuto }); carregado.current = a.uri; };
      try {
        if (!a.uri || a.estado === 'parado') {
          if (antes.estado !== 'parado') await p.pause();
        } else if (a.estado === 'pausado') {
          if (carregado.current !== a.uri) { tocarDoMinuto(); setTimeout(() => p.pause(), 1500); }
          else {
            await p.pause();
            if (p.indice() === a.indice) p.ir(a.posicao);
          }
        } else if (carregado.current !== a.uri || antes.estado === 'parado' || (antes.estado === 'pausado' && p.indice() !== a.indice)) {
          tocarDoMinuto();
        } else if (a.pulo.n !== antes.pulo) {
          await (a.pulo.dir === 'anterior' ? p.previousTrack() : p.nextTrack());
        } else {
          // Voltou do pause (ou o mestre mandou o minuto): acerta se estiver fora do minuto de todos
          if ((antes.estado === 'pausado' || Math.abs(p.tempo() - minuto) > FOLGA) && p.indice() === a.indice) p.ir(minuto);
          await p.resume();
        }
        setErro('');
      } catch (e) {
        setErro(e.message);
      }
      aplicado.current = { uri: a.uri, estado: a.estado, pulo: a.pulo.n };
    });
  }, [esperado]);

  useEffect(() => { if (ouvindo) aplicar(atual); }, [atual, ouvindo, aplicar]);
  useEffect(() => {
    const espera = setTimeout(() => player.current?.setVolume(volume), 300);   // não manda a cada pixel do controle
    return () => clearTimeout(espera);
  }, [volume]);
  // Saiu da campanha: desliga o player deste aparelho
  useEffect(() => () => player.current?.disconnect(), []);

  // Rádio pequeno (no canto): aparece quando o grande está fechado e há música no ar ou o rádio está ligado
  const mini = !aberto && Boolean(ouvindo || (atual.uri && atual.estado !== 'parado') || ambiente.tocando);

  // O visor anda enquanto o rádio (grande ou pequeno) está na tela
  const naTela = aberto || mini;
  useEffect(() => {
    if (!naTela) return undefined;
    const t = setInterval(() => { setRelogio((n) => n + 1); setFaixa(player.current?.titulo() ?? ''); }, 500);
    return () => clearInterval(t);
  }, [naTela]);
  // Esc fecha o rádio grande (vira o pequeno)
  useEffect(() => {
    if (!aberto) return undefined;
    const fechar = (e) => { if (e.key === 'Escape') setAberto(false); };
    window.addEventListener('keydown', fechar);
    return () => window.removeEventListener('keydown', fechar);
  }, [aberto]);

  async function ouvir() {
    setLigando(true);
    setErro('');
    try {
      player.current = await ligarPlayer({ pai: pai.current, volume, aoErro: setErro });
      aplicado.current = { uri: null, estado: 'parado', pulo: atualRef.current.pulo.n };
      carregado.current = null;
      setOuvindo(true);
    } catch (e) {
      setErro(e.message);
    }
    setLigando(false);
  }

  function pararDeOuvir() {
    player.current?.disconnect();
    player.current = null;
    carregado.current = null;
    setOuvindo(false);
  }

  /* ---------- Controles do mestre ---------- */
  async function enviar(corpo) {
    setErro('');
    try {
      aceitar(await api.salvarMusica(campanha.id, corpo));
    } catch (e) {
      setErro(e.message);
    }
  }

  // O aparelho do mestre sabe o minuto exato: avisa o servidor para os outros acertarem por ele
  const marco = useCallback(() => {
    const p = player.current;
    if (!mestre || !p || !p.tocando()) return;
    api.salvarMusica(campanha.id, { atual: { marco: true, posicao: p.tempo(), indice: p.indice() } }).catch(() => {});
  }, [campanha.id, mestre]);
  const tocandoAgora = Boolean(atual.uri && atual.estado === 'tocando');
  useEffect(() => {
    if (!ouvindo || !mestre || !tocandoAgora) return undefined;
    const t = setInterval(marco, MARCO);
    return () => clearInterval(t);
  }, [ouvindo, mestre, tocandoAgora, marco]);

  // Presença: sem ninguém com a aba na tela por 15 min, o servidor pausa a música para todos.
  // Só gasta algo com música tocando: aba na tela avisa a cada 5 min; aba que foi para segundo plano (som ainda
  // saindo) agenda um único pedido para daqui a 15 min, e o servidor confere se alguém voltou antes de pausar
  useEffect(() => {
    if (!tocandoAgora) return undefined;
    let avisar = null;
    let ausencia = null;
    const parar = () => { clearInterval(avisar); clearTimeout(ausencia); avisar = null; ausencia = null; };
    const conferir = () => {
      parar();
      if (document.visibilityState === 'visible') {
        const aqui = () => { api.musicaPresenca(campanha.id).catch(() => {}); };
        aqui();
        avisar = setInterval(aqui, PRESENCA);
      } else if (ouvindo) {
        ausencia = setTimeout(() => { api.musicaAusencia(campanha.id).catch(() => {}); }, AUSENCIA);
      }
    };
    conferir();
    document.addEventListener('visibilitychange', conferir);
    return () => { parar(); document.removeEventListener('visibilitychange', conferir); };
  }, [tocandoAgora, ouvindo, campanha.id]);

  function pausarOuRetomar() {
    const p = player.current;
    if (tocandoAgora) enviar({ atual: { estado: 'pausado', ...(p ? { posicao: p.tempo(), indice: p.indice() } : {}) } });
    else enviar({ atual: { estado: 'tocando' } });
  }
  function pular(dir) {
    enviar({ atual: { estado: 'tocando', pulo: dir } });
    setTimeout(marco, 3000);   // depois de trocar de faixa, confirma qual faixa é
  }
  async function adicionar(e) {
    e.preventDefault();
    if (!link.trim() || cheia) return;
    const novo = { id: '', nome: nome.trim(), link: link.trim() };
    // Sem nome: pega o título no próprio YouTube
    if (!novo.nome) novo.nome = (await nomeDoYoutube(novo.link)) ?? '';
    if (!novo.nome) novo.nome = `Fita ${lista.length + 1}`;
    await enviar({ lista: [...lista.map((i) => ({ id: i.id, nome: i.nome, uri: i.uri })), novo] });
    setNome('');
    setLink('');
    setAdicionando(false);
  }
  function guardarComo(comoDisco) {
    setDisco(comoDisco);
    localStorage.setItem(CHAVE_DISCO, comoDisco ? '1' : '0');
    setAberto(false);
  }
  // O disco é arrastável (como a bolha do Instagram) e gruda na borda mais próxima; um toque sem arrastar abre o rádio
  function discoApertou(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    const r = e.currentTarget.getBoundingClientRect();
    gesto.current = { dx: e.clientX - r.left, dy: e.clientY - r.top, x0: e.clientX, y0: e.clientY, moveu: false };
  }
  function discoMexeu(e) {
    const g = gesto.current;
    if (!g) return;
    if (!g.moveu && Math.hypot(e.clientX - g.x0, e.clientY - g.y0) < 6) return;
    g.moveu = true;
    setArrastando({ x: e.clientX - g.dx, y: e.clientY - g.dy });
  }
  function discoSoltou(e) {
    const g = gesto.current;
    gesto.current = null;
    if (!g) return;
    if (!g.moveu) { setAberto(true); return; }
    const x = e.clientX - g.dx;
    const y = e.clientY - g.dy;
    const p = { lado: x + TAM_DISCO / 2 < window.innerWidth / 2 ? 'esq' : 'dir', topo: Math.round(Math.min(Math.max(8, y), window.innerHeight - TAM_DISCO - 8)) };
    setPosDisco(p);
    localStorage.setItem(CHAVE_POS_DISCO, JSON.stringify(p));
    setArrastando(null);
  }
  function mudarVolume(v) {
    setVolume(v);
    localStorage.setItem(CHAVE_VOLUME, String(v));
  }

  const itemAtual = lista.find((i) => i.uri === atual.uri);
  const cheia = lista.length >= LIMITE_FITAS;
  const estacao = itemAtual?.nome || atual.nome || (atual.uri ? 'Música' : 'Sem sinal');
  const ehPlaylist = Boolean(atual.uri?.startsWith('youtube:playlist:'));   // só playlist tem faixa anterior/próxima
  const soAmbiente = ambiente.tocando && !(atual.uri && atual.estado !== 'parado');   // só a fita ambiente no ar
  const situacao = !atual.uri || atual.estado === 'parado' ? 'Desligado' : atual.estado === 'tocando' ? 'Tocando' : 'Pausado';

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

  // Botão redondo de energia (liga/desliga o rádio só neste aparelho)
  const botaoEnergia = (classe) => (
    <button
      type="button"
      className={classe}
      data-ligado={ouvindo ? true : undefined}
      onClick={ouvindo ? pararDeOuvir : ouvir}
      disabled={ligando}
      aria-pressed={ouvindo}
      aria-label={ouvindo ? 'Desligar o rádio neste aparelho' : 'Ligar o rádio neste aparelho'}
      title={ouvindo ? 'Desligar o rádio neste aparelho' : 'Ligar o rádio neste aparelho'}
    ><Icone nome="ligar" /></button>
  );

  return (
    <div className={styles.caixa}>
      {/* O player do YouTube mora aqui (minúsculo e fora da vista; o som é o que importa) */}
      <div ref={pai} className={styles.playerYoutube} aria-hidden="true" />
      {aberto && (
        <>
          <div className={styles.fundo} onClick={() => setAberto(false)} aria-hidden="true" />
          <section className={styles.painel} aria-label="Rádio da mesa">
            <div className={styles.radio}>
              <button type="button" className={styles.fechar} onClick={() => guardarComo(false)} aria-label="Guardar o rádio no canto" title="Guardar o rádio no canto"><Icone nome="fechar" /></button>
              <button type="button" className={`${styles.fechar} ${styles.virarDisco}`} onClick={() => guardarComo(true)} aria-label="Guardar como disco de vinil" title="Guardar como disco de vinil"><Icone nome="disco" /></button>

              {mestre && (
                <div className={styles.gaveta}>
                  <div className={styles.prateleira} aria-label="Fitas da campanha">
                    {Array.from({ length: Math.max(LIMITE_FITAS, lista.length) }, (_, n) => {
                      const i = lista[n];
                      if (!i) {
                        return (
                          <button key={`vaga${n}`} type="button" className={styles.vaga} onClick={() => setAdicionando(true)} aria-label="Vaga livre: gravar uma fita" title="Vaga livre: gravar uma fita">+</button>
                        );
                      }
                      const noDeck = i.uri === atual.uri && atual.estado !== 'parado';
                      return (
                        <div key={i.id} className={styles.slot} data-no-deck={noDeck ? true : undefined}>
                          <button type="button" className={styles.pegar} onClick={() => enviar({ atual: { uri: i.uri, nome: i.nome, estado: 'tocando' } })} title={`Tocar para todos: ${i.nome}`} aria-label={`Tocar ${i.nome}`}>
                            <Fita nome={i.nome} cor={corDaFita(i.id)} emPe />
                          </button>
                          <button type="button" className={styles.tirar} onClick={() => enviar({ lista: lista.filter((x) => x.id !== i.id).map((x) => ({ id: x.id, nome: x.nome, uri: x.uri })) })} aria-label={`Tirar ${i.nome}`} title="Tirar da prateleira"><Icone nome="fechar" /></button>
                        </div>
                      );
                    })}
                  </div>
                  {adicionando && !cheia && (
                    <form onSubmit={adicionar} className={styles.novo}>
                      <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link da playlist ou vídeo do YouTube" inputMode="url" />
                      <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da fita (opcional)" maxLength={60} />
                      <div className={styles.acoes}>
                        <button type="submit" disabled={!link.trim()}>Gravar fita</button>
                        <button type="button" onClick={() => { setAdicionando(false); setLink(''); setNome(''); }}>Cancelar</button>
                      </div>
                    </form>
                  )}
                </div>
              )}

              <LinhaAmbiente />

              <div className={styles.visor} data-situacao={situacao}>
                <span className={styles.situacao}><i data-ligada={noAr ? true : undefined} />{situacao}</span>
                <b className={styles.estacao}>{estacao}</b>
                <span className={styles.faixa}>{(ouvindo && atual.uri && faixa && (ehPlaylist ? `${atual.indice + 1}. ${faixa}` : faixa)) || ' '}</span>
                <span className={styles.tempo}>{atual.uri ? tempoTexto(esperado(atual)) : '--:--'}</span>
              </div>

              <div className={styles.deck} data-vazio={atual.uri ? undefined : true}>
                {atual.uri && atual.estado !== 'parado' ? (
                  <div key={atual.uri} className={styles.compartimento}>
                    <span className={styles.encaixe}>
                      <Fita nome={estacao} cor={corDaFita(itemAtual?.id ?? atual.uri)} girando={tocandoAgora} />
                    </span>
                    <span className={styles.tampa} aria-hidden="true" />
                  </div>
                ) : (
                  <span className={styles.semFita}>Sem fita</span>
                )}
              </div>

              <div className={styles.mesa}>
                <div className={styles.energia}>
                  {botaoEnergia(styles.botaoEnergia)}
                  <span>{ligando ? 'Sintonizando' : ouvindo ? 'Ligado' : 'Ligar'}</span>
                </div>
                {mestre ? (
                  <div className={styles.controles}>
                    <button type="button" onClick={() => pular('anterior')} disabled={!ehPlaylist} aria-label="Faixa anterior" title={ehPlaylist ? 'Faixa anterior da playlist' : 'Só playlist tem faixas (esta fita é um vídeo)'}><Icone nome="anterior" /></button>
                    <button
                      type="button"
                      className={styles.principal}
                      onClick={pausarOuRetomar}
                      disabled={!atual.uri}
                      aria-label={tocandoAgora ? 'Pausar para todos' : 'Retomar para todos'}
                      title={tocandoAgora ? 'Pausar para todos' : 'Retomar para todos'}
                    ><Icone nome={tocandoAgora ? 'pausar' : 'tocar'} /></button>
                    <button type="button" onClick={() => pular('proxima')} disabled={!ehPlaylist} aria-label="Próxima faixa" title={ehPlaylist ? 'Próxima faixa da playlist' : 'Só playlist tem faixas (esta fita é um vídeo)'}><Icone nome="proxima" /></button>
                    <button type="button" onClick={() => enviar({ atual: { uri: null, estado: 'parado' } })} disabled={!atual.uri} aria-label="Silenciar para todos" title="Para a música em todos os aparelhos"><Icone nome="mudo" /></button>
                  </div>
                ) : (
                  <div className={styles.alto} aria-hidden="true" />
                )}
                <div className={styles.volume}>
                  <BotaoVolume valor={volume} onMudar={mudarVolume} />
                  <span>Volume</span>
                </div>
              </div>

              {mestre && atual.uri && !ehPlaylist && (
                <p className={styles.aviso}>Esta fita é de um vídeo só, então não tem faixa seguinte. Para passar de música, grave um link de playlist ou de Mix (com <b>list=</b> no endereço).</p>
              )}
              {!ouvindo && <p className={styles.aviso}>Toca pelo YouTube, sem conta. Pode aparecer um anúncio de vez em quando.</p>}
              {erro && <p className={styles.erroRadio} role="alert">{erro}</p>}
            </div>
          </section>
        </>
      )}

      {/* Rádio pequeno no canto: mostra o que toca; clicar no visor abre o grande */}
      {mini && !disco && (
        <div className={styles.mini}>
          <button type="button" className={styles.miniVisor} data-situacao={situacao} onClick={() => setAberto(true)} title="Abrir o rádio" aria-label={`Abrir o rádio. ${situacao}: ${estacao}`}>
            <span className={styles.situacao}><i data-ligada={noAr ? true : undefined} />{soAmbiente ? 'Ambiente' : situacao}</span>
            <b className={styles.estacao}>{soAmbiente ? ambiente.fita?.nome : estacao}</b>
            <span className={styles.tempo}>{atual.uri ? tempoTexto(esperado(atual)) : '--:--'}</span>
          </button>
          {mestre && (
            <button type="button" className={styles.miniBotao} onClick={pausarOuRetomar} disabled={!atual.uri} aria-label={tocandoAgora ? 'Pausar para todos' : 'Retomar para todos'} title={tocandoAgora ? 'Pausar para todos' : 'Retomar para todos'}>
              <Icone nome={tocandoAgora ? 'pausar' : 'tocar'} />
            </button>
          )}
          <button type="button" className={styles.miniBotao} onClick={() => guardarComo(true)} aria-label="Encolher em disco de vinil" title="Encolher em disco de vinil"><Icone nome="disco" /></button>
          {botaoEnergia(styles.miniBotao)}
        </div>
      )}

      {/* Disco de vinil: gira enquanto toca. Arraste para mudar de lugar; toque para abrir o rádio */}
      {mini && disco && (
        <button
          type="button"
          className={styles.disco}
          data-arrastando={arrastando ? true : undefined}
          style={arrastando
            ? { left: arrastando.x, top: arrastando.y }
            : { left: posDisco.lado === 'esq' ? 12 : `calc(100vw - ${TAM_DISCO + 12}px)`, top: posDisco.topo == null ? `calc(100dvh - ${TAM_DISCO + 16}px)` : `min(${posDisco.topo}px, calc(100dvh - ${TAM_DISCO + 8}px))` }}
          onPointerDown={discoApertou}
          onPointerMove={discoMexeu}
          onPointerUp={discoSoltou}
          onPointerCancel={() => { gesto.current = null; setArrastando(null); }}
          onClick={(e) => { if (e.detail === 0) setAberto(true); }}
          title={`${situacao}: ${estacao}. Toque para abrir, arraste para mover`}
          aria-label={`Abrir o rádio. ${situacao}: ${estacao}`}
        >
          <span className={styles.vinil} data-girando={noAr || ambiente.tocando ? true : undefined}>
            <i className={styles.rotulo} style={{ background: corDaFita(itemAtual?.id ?? atual.uri ?? 'rádio') }} />
          </span>
          {!ouvindo && <span className={styles.selo}><Icone nome="ligar" /></span>}
        </button>
      )}
      {mini && erro && <p className={styles.erroSolto} role="alert">{erro}</p>}
    </div>
  );
}
