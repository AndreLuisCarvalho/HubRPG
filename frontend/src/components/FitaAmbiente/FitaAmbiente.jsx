import { useCallback, useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { api } from '../../services/api';
import { ligarPlayer } from '../../musica/youtube';
import { estadoAmbiente, mudarAmbiente, useAmbiente } from '../../musica/ambiente';

/*
 * Motor da música ambiente do site: toca a fita que o dono escolheu desde a tela de escolher campanha.
 * Não tem tela própria (a fita aparece na aba Música). Quem não quiser ouvir para a música a qualquer momento
 * (o aparelho lembra). O navegador só libera o som depois de um toque na página, então ela começa no primeiro
 * toque. Quando o rádio da mesa entra no ar, a fita se cala e volta quando o rádio sai.
 */
const EVENTO_RADIO = 'hubrpg-musica-estado';       // o rádio da mesa avisa: { noAr } (MusicaAmbiente.jsx)

export default function FitaAmbiente() {
  const { fita, parada, radio, liberado, volume, tocando } = useAmbiente();
  const pai = useRef(null);
  const player = useRef(null);
  const ligando = useRef(false);
  const carregada = useRef(null);   // a fita que está carregada no player

  useEffect(() => { api.ambiente().then((f) => mudarAmbiente({ fita: f })).catch(() => {}); }, []);

  // O som só é liberado depois de um toque do usuário
  useEffect(() => {
    if (liberado) return undefined;
    // Tocar nos botões da fita não conta: eles decidem sozinhos (senão o primeiro toque ligaria e já desligaria)
    const liberar = (e) => { if (!e.target.closest?.('[data-fita]')) mudarAmbiente({ liberado: true }); };
    window.addEventListener('pointerdown', liberar, { once: true });
    window.addEventListener('keydown', liberar, { once: true });
    return () => { window.removeEventListener('pointerdown', liberar); window.removeEventListener('keydown', liberar); };
  }, [liberado]);

  useEffect(() => {
    const aoMudar = (e) => mudarAmbiente({ radio: Boolean(e.detail?.noAr) });
    window.addEventListener(EVENTO_RADIO, aoMudar);
    return () => window.removeEventListener(EVENTO_RADIO, aoMudar);
  }, []);

  // No menu quem toca é a música do menu (MusicaDoMenu): a fita fica para as campanhas
  const noMenu = useLocation().pathname === '/';
  const querTocar = Boolean(fita?.uri) && !parada && !radio && liberado && !noMenu;

  const sincronizar = useCallback(async () => {
    if (ligando.current) return;
    const { fita: f, volume: v } = estadoAmbiente();
    try {
      if (!querTocar) {
        if (player.current && estadoAmbiente().tocando) { await player.current.pause(); mudarAmbiente({ tocando: false }); }
        return;
      }
      if (!player.current) {
        ligando.current = true;
        player.current = await ligarPlayer({ pai: pai.current, volume: v, aoErro: (erro) => mudarAmbiente({ erro }) });
        ligando.current = false;
        carregada.current = null;
      }
      if (carregada.current !== f.uri) {
        player.current.tocar(f.uri);
        carregada.current = f.uri;
      } else {
        await player.current.resume();
      }
      mudarAmbiente({ erro: '', tocando: true });
    } catch (e) {
      ligando.current = false;
      mudarAmbiente({ erro: e.message });
    }
  }, [querTocar]);

  useEffect(() => { sincronizar(); }, [querTocar, fita?.uri, sincronizar]);

  // O dono tirou a fita: o player larga a antiga
  useEffect(() => {
    if (fita?.uri) return;
    player.current?.disconnect();
    player.current = null;
    carregada.current = null;
    if (tocando) mudarAmbiente({ tocando: false });
  }, [fita?.uri, tocando]);

  useEffect(() => {
    const espera = setTimeout(() => player.current?.setVolume(volume), 250);
    return () => clearTimeout(espera);
  }, [volume]);
  useEffect(() => () => player.current?.disconnect(), []);

  return <div ref={pai} style={{ position: 'fixed', left: -9999, bottom: 0, width: 200, height: 200, overflow: 'hidden', pointerEvents: 'none' }} aria-hidden="true" />;
}
