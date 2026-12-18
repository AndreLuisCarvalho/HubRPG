import { useCallback, useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../services/api';
import { useConta } from '../../conta/conta';
import { ligarPlayer, nomeDoYoutube } from '../../musica/youtube';
import styles from './FitaAmbiente.module.scss';

/*
 * Fita fixa da música ambiente: fica na lateral do site inteiro (da tela de escolher campanha até dentro
 * das campanhas) e toca a fita que o dono escolheu. Quem não quiser ouvir para a música a qualquer momento
 * (o aparelho lembra). O navegador só libera o som depois de um toque na página, então ela começa no
 * primeiro toque. Quando o rádio da mesa entra no ar, a fita se cala e volta quando o rádio sai.
 */
const CHAVE_PARADA = 'hubrpg:ambiente-parada';   // 1 = a pessoa parou a fita neste aparelho
const CHAVE_FECHADA = 'hubrpg:ambiente-fechada';   // 1 = a fita está fechada (só a abinha)
const CHAVE_VOLUME = 'hubrpg:ambiente-volume';
const EVENTO_RADIO = 'hubrpg-musica-estado';       // o rádio da mesa avisa: { noAr } (MusicaAmbiente.jsx)

export default function FitaAmbiente() {
  const { usuario } = useConta();
  const dentroDaCampanha = useLocation().pathname.startsWith('/campanha/');   // lá ela fica ao lado do rádio
  const [fita, setFita] = useState(null);   // { uri, nome } ou null
  const [parada, setParada] = useState(() => localStorage.getItem(CHAVE_PARADA) === '1');
  const [fechada, setFechada] = useState(() => localStorage.getItem(CHAVE_FECHADA) === '1');
  const [tocando, setTocando] = useState(false);
  const [radio, setRadio] = useState(false);   // o rádio da mesa está no ar
  const [erro, setErro] = useState('');
  const [editando, setEditando] = useState(false);
  const [link, setLink] = useState('');
  const [nome, setNome] = useState('');
  const [volume, setVolume] = useState(() => {
    const v = Number(localStorage.getItem(CHAVE_VOLUME));
    return Number.isFinite(v) && v > 0 ? Math.min(v, 1) : 0.4;
  });
  const [liberado, setLiberado] = useState(false);   // já houve um toque na página
  const pai = useRef(null);
  const player = useRef(null);
  const ligando = useRef(false);
  const carregada = useRef(null);   // a fita que está carregada no player

  useEffect(() => { api.ambiente().then(setFita).catch(() => {}); }, []);

  // O som só é liberado depois de um toque do usuário
  useEffect(() => {
    if (liberado) return undefined;
    // Tocar no próprio botão da fita não conta: ele decide sozinho (senão o primeiro toque ligaria e já desligaria)
    const liberar = (e) => { if (!e.target.closest?.('[data-fita]')) setLiberado(true); };
    window.addEventListener('pointerdown', liberar, { once: true });
    window.addEventListener('keydown', liberar, { once: true });
    return () => { window.removeEventListener('pointerdown', liberar); window.removeEventListener('keydown', liberar); };
  }, [liberado]);

  useEffect(() => {
    const aoMudar = (e) => setRadio(Boolean(e.detail?.noAr));
    window.addEventListener(EVENTO_RADIO, aoMudar);
    return () => window.removeEventListener(EVENTO_RADIO, aoMudar);
  }, []);

  const querTocar = Boolean(fita?.uri) && !parada && !radio && liberado;

  const sincronizar = useCallback(async () => {
    if (ligando.current) return;
    try {
      if (!querTocar) {
        if (player.current && tocando) { await player.current.pause(); setTocando(false); }
        return;
      }
      if (!player.current) {
        ligando.current = true;
        player.current = await ligarPlayer({ pai: pai.current, volume, aoErro: setErro });
        ligando.current = false;
        carregada.current = null;
      }
      if (carregada.current !== fita.uri) {
        player.current.tocar(fita.uri);
        carregada.current = fita.uri;
      } else {
        await player.current.resume();
      }
      setErro('');
      setTocando(true);
    } catch (e) {
      ligando.current = false;
      setErro(e.message);
    }
  }, [querTocar, fita, volume, tocando]);

  useEffect(() => { sincronizar(); }, [querTocar, fita?.uri]); // eslint-disable-line react-hooks/exhaustive-deps

  // Trocou a fita (pelo dono) ou a tirou: o player larga a antiga
  useEffect(() => {
    if (fita?.uri) return;
    player.current?.disconnect();
    player.current = null;
    carregada.current = null;
    setTocando(false);
  }, [fita?.uri]);

  useEffect(() => {
    const espera = setTimeout(() => player.current?.setVolume(volume), 250);
    return () => clearTimeout(espera);
  }, [volume]);
  useEffect(() => () => player.current?.disconnect(), []);

  function alternar() {
    // Ainda não tocou (esperando o primeiro toque) ou está parada: toca. Senão: para
    const paradaAgora = liberado && !parada;
    setParada(paradaAgora);
    localStorage.setItem(CHAVE_PARADA, paradaAgora ? '1' : '0');
    setLiberado(true);   // o próprio clique libera o som
  }
  // Fechar esconde a fita e para a música neste aparelho; a abinha toca de novo ao abrir
  function fechar() {
    setFechada(true);
    setParada(true);
    setEditando(false);
    localStorage.setItem(CHAVE_FECHADA, '1');
    localStorage.setItem(CHAVE_PARADA, '1');
  }
  function abrir() {
    setFechada(false);
    setParada(false);
    setLiberado(true);
    localStorage.setItem(CHAVE_FECHADA, '0');
    localStorage.setItem(CHAVE_PARADA, '0');
  }
  function mudarVolume(v) {
    setVolume(v);
    localStorage.setItem(CHAVE_VOLUME, String(v));
  }
  async function gravar(e) {
    e.preventDefault();
    setErro('');
    try {
      const titulo = nome.trim() || (link.trim() ? await nomeDoYoutube(link.trim()) : '') || '';
      setFita(await api.salvarAmbiente({ link: link.trim(), nome: titulo }));
      setEditando(false);
      setLink('');
      setNome('');
    } catch (err) {
      setErro(err.message);
    }
  }

  const dono = Boolean(usuario?.dono);
  if (!fita?.uri && !dono) return null;

  return (
    <>
    <div ref={pai} className={styles.playerYoutube} aria-hidden="true" />
    {fechada && fita?.uri ? (
      <button type="button" className={styles.abinha} data-fita data-campanha={dentroDaCampanha || undefined} onClick={abrir} title="Abrir a música ambiente" aria-label="Abrir a música ambiente">
        <span className={styles.cassete} aria-hidden="true"><i className={styles.rolo} /><i className={styles.rolo} /></span>
      </button>
    ) : (
    <aside className={styles.fita} data-fita data-campanha={dentroDaCampanha || undefined} data-tocando={tocando ? true : undefined} aria-label="Música ambiente do site">
      {fita?.uri ? (
        <>
          <span className={styles.cassete} aria-hidden="true">
            <i className={styles.rolo} />
            <i className={styles.rolo} />
          </span>
          <span className={styles.nome} title={fita.nome}>{fita.nome}</span>
          <button
            type="button"
            className={styles.tocar}
            onClick={alternar}
            aria-pressed={tocando}
            aria-label={tocando ? 'Parar a música ambiente' : 'Tocar a música ambiente'}
            title={!tocando ? 'Tocar a música ambiente' : radio ? 'Parar (o rádio da mesa está tocando por cima)' : 'Parar a música ambiente'}
          >
            {!tocando ? <svg viewBox="0 0 24 24" width="16" height="16" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z" /></svg>
              : <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M8 4v16" /><path d="M16 4v16" /></svg>}
          </button>
          <input
            type="range"
            className={styles.volume}
            min="0"
            max="1"
            step="0.05"
            value={volume}
            onChange={(e) => mudarVolume(Number(e.target.value))}
            aria-label="Volume da música ambiente (só neste aparelho)"
            title="Volume neste aparelho"
          />
        </>
      ) : (
        <span className={styles.nome}>Sem fita ambiente</span>
      )}
      {fita?.uri && (
        <button type="button" className={styles.fechar} onClick={fechar} title="Fechar (para a música neste aparelho)" aria-label="Fechar a música ambiente">
          <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12" /><path d="M18 6L6 18" /></svg>
        </button>
      )}
      {dono && (
        <button type="button" className={styles.trocar} onClick={() => setEditando((v) => !v)} aria-expanded={editando} title="Escolher a música ambiente do site">
          {fita?.uri ? 'Trocar' : 'Escolher'}
        </button>
      )}
      {dono && editando && (
        <form className={styles.form} onSubmit={gravar}>
          <input autoFocus value={link} onChange={(e) => setLink(e.target.value)} placeholder="Link do YouTube (vazio tira a fita)" inputMode="url" />
          <input value={nome} onChange={(e) => setNome(e.target.value)} placeholder="Nome da fita (opcional)" maxLength={60} />
          <div className={styles.acoes}>
            <button type="submit">Gravar</button>
            <button type="button" onClick={() => setEditando(false)}>Cancelar</button>
          </div>
        </form>
      )}
      {erro && <small className={styles.erro} role="alert">{erro}</small>}
    </aside>
    )}
    </>
  );
}
