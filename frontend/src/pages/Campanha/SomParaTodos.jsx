import { useEffect, useRef, useState } from 'react';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import styles from './SomParaTodos.module.scss';

/*
 * Som para todos: quando o mestre aperta "Tocar para todos" num arquivo de áudio, toca na tela de cada
 * um da campanha, esteja na aba que estiver. Um selo no canto mostra o que está tocando, com o
 * botão de silenciar só para si. Se o navegador barrar o som (ninguém clicou na página ainda), o selo
 * vira "Ouvir" e toca no toque.
 * Na aba do próprio mestre o aviso não volta (é a origem): VerArquivo chama tocarAqui direto.
 */
const EVENTO = 'hubrpg-som';

/** Toca nesta aba ({ arquivoId, titulo, conteudo }) ou para (null) */
export function tocarAqui(som) {
  window.dispatchEvent(new CustomEvent(EVENTO, { detail: som }));
}

export default function SomParaTodos({ campanha }) {
  const [som, setSom] = useState(null);       // { arquivoId, titulo }
  const [barrado, setBarrado] = useState(false);
  const [tocando, setTocando] = useState(false);
  const audio = useRef(null);

  function parar() {
    audio.current?.pause();
    audio.current = null;
    setSom(null);
    setBarrado(false);
    setTocando(false);
  }

  function tocar({ arquivoId, titulo, conteudo, loop = false }) {
    audio.current?.pause();
    const a = new Audio(conteudo);
    a.loop = loop;   // em loop, repete até o mestre parar (ou a pessoa silenciar)
    audio.current = a;
    a.onended = () => { if (audio.current === a) parar(); };
    a.onplay = () => setTocando(true);
    setSom({ arquivoId, titulo, loop });
    a.play().then(() => setBarrado(false)).catch(() => setBarrado(true));
  }

  // Na própria aba (o mestre)
  useEffect(() => {
    const ouvir = (e) => (e.detail ? tocar(e.detail) : parar());
    window.addEventListener(EVENTO, ouvir);
    return () => window.removeEventListener(EVENTO, ouvir);
  }, []);

  // Saiu da campanha: o som para
  useEffect(() => () => audio.current?.pause(), []);

  // O aviso do tempo real (os outros)
  useAoMudar(campanha.id, ['som'], (eventos) => {
    const ultimo = eventos[eventos.length - 1];
    if (!ultimo || ultimo.acao === 'parar') return parar();
    if (ultimo.acao !== 'tocar') return undefined;
    api.somTocando(campanha.id)
      .then((s) => (s.arquivoId ? tocar(s) : parar()))
      .catch(() => {});
    return undefined;
  }, { esperar: false });

  if (!som) return null;
  return (
    <div className={styles.selo} role="status" data-tocando={tocando && !barrado ? true : undefined}>
      <span className={styles.ondas} aria-hidden="true"><i /><i /><i /></span>
      <span className={styles.texto}>
        <small>{campanha.papel === 'mestre' ? 'Tocando para todos' : 'O mestre está tocando'}</small>
        <b>{som.loop && <span title="Em loop">🔁 </span>}{som.titulo || 'um som'}</b>
      </span>
      {barrado ? (
        <button type="button" className={styles.ouvir} onClick={() => audio.current?.play().then(() => setBarrado(false)).catch(() => {})}>▶ Ouvir</button>
      ) : (
        <button type="button" onClick={parar} aria-label="Silenciar para mim" title="Silenciar para mim">✕</button>
      )}
    </div>
  );
}
