import { useEffect, useRef, useState } from 'react';
import arquivo from '../../musica/menu.mp3';
import styles from './MusicaDoMenu.module.scss';

const CHAVE = 'hubrpg:musica-menu';   // 'desligada' quando a pessoa desligou (o aparelho lembra)

/*
 * Música do login, da tela de código e do menu, em loop, com um botão de ligar e desligar.
 * "ativa" é falso dentro de uma campanha ou ficha: a música para e o botão some.
 * O navegador só libera o som depois de um toque na página.
 */
export default function MusicaDoMenu({ ativa }) {
  const audio = useRef(null);
  const [ligada, setLigada] = useState(() => {
    try { return localStorage.getItem(CHAVE) !== 'desligada'; } catch { return true; }
  });
  const [tocando, setTocando] = useState(false);

  useEffect(() => {
    const som = audio.current;
    if (!ativa || !ligada) { som.pause(); return undefined; }
    som.volume = 0.4;
    const tocar = (e) => {
      // Tocar no próprio botão não conta: ele decide sozinho
      if (e?.target?.closest?.('[data-musica]')) return;
      som.play().catch(() => {});
    };
    tocar();
    window.addEventListener('pointerdown', tocar);
    window.addEventListener('keydown', tocar);
    return () => { window.removeEventListener('pointerdown', tocar); window.removeEventListener('keydown', tocar); };
  }, [ativa, ligada]);

  function alternar() {
    const ligar = !tocando;
    setLigada(ligar);
    try { localStorage.setItem(CHAVE, ligar ? 'ligada' : 'desligada'); } catch { /* sem armazenamento */ }
    if (ligar) audio.current.play().catch(() => {});
    else audio.current.pause();
  }

  return (
    <>
      <audio ref={audio} src={arquivo} loop preload="none" onPlay={() => setTocando(true)} onPause={() => setTocando(false)} />
      {ativa && (
        <button type="button" data-musica className={`${styles.botao} ${tocando ? styles.tocando : ''}`}
          onClick={alternar} aria-pressed={tocando}
          aria-label={tocando ? 'Desligar a música' : 'Ligar a música'} title={tocando ? 'Desligar a música' : 'Ligar a música'}>
          <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
            <path d="M9 4v11.3a3.5 3.5 0 1 0 2 3.2V8.5l7-1.6v6.4a3.5 3.5 0 1 0 2 3.2V1.5z" />
            {!tocando && <path d="M3 3l18 18" stroke="currentColor" strokeWidth="2.2" fill="none" />}
          </svg>
        </button>
      )}
    </>
  );
}
