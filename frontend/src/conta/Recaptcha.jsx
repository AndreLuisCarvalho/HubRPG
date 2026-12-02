import { useEffect, useRef, useState } from 'react';
import styles from './Login.module.scss';

const SCRIPT = 'https://www.google.com/recaptcha/api.js?render=explicit&hl=pt-BR';

// O script do Google, uma vez só
let carregando = null;
function carregar() {
  if (window.grecaptcha?.render) return Promise.resolve();   // já carregado (outra tela ou recarga do código)
  carregando ??= new Promise((ok, falha) => {
    window.aoCarregarRecaptcha = ok;
    const s = document.createElement('script');
    s.src = `${SCRIPT}&onload=aoCarregarRecaptcha`;
    s.async = true;
    s.defer = true;
    s.onerror = () => { carregando = null; falha(new Error('Não foi possível carregar o "não sou um robô" do Google')); };
    document.head.appendChild(s);
  });
  return carregando;
}

/**
 * A caixinha "Não sou um robô" do Google (reCAPTCHA v2): às vezes pede para escolher imagens.
 * onMudar recebe { recaptcha: token } quando a pessoa passa, ou null (expirou ou ainda não marcou).
 * "renovar" muda quando o servidor recusou (o token só vale uma vez): a caixinha volta ao começo.
 */
export default function Recaptcha({ chave, onMudar, renovar = 0 }) {
  const caixa = useRef(null);
  const widget = useRef(null);
  const [erro, setErro] = useState('');
  // Antes: só o texto "Autenticação"; tocando nele, a caixinha aparece (e só então o Google carrega)
  const [aberto, setAberto] = useState(false);
  const [carregada, setCarregada] = useState(false);

  useEffect(() => {
    if (!aberto) return undefined;
    const efeito = { vivo: true };
    carregar().then(() => {
      // Desenha se o quadro ainda está vazio (o quadro pode ter sido trocado: aí desenha de novo)
      if (!efeito.vivo || !caixa.current || caixa.current.childElementCount > 0) return;
      widget.current = window.grecaptcha.render(caixa.current, {
        sitekey: chave,
        theme: 'dark',
        // Celular (tela estreita): a caixinha compacta, mais estreita e alta
        size: window.matchMedia('(max-width: 480px)').matches ? 'compact' : 'normal',
        callback: (token) => onMudar({ recaptcha: token }),
        'expired-callback': () => onMudar(null),
        'error-callback': () => onMudar(null),
      });
      // O Google desenha dentro de um iframe que demora um pouco: o "Carregando" some quando ele carrega
      const quadro = caixa.current.querySelector('iframe');
      if (quadro) quadro.addEventListener('load', () => efeito.vivo && setCarregada(true), { once: true });
      else setCarregada(true);
    }).catch((e) => setErro(e.message));
    return () => { efeito.vivo = false; };
  }, [chave, aberto]);

  useEffect(() => {
    if (!renovar || widget.current === null) return;
    window.grecaptcha?.reset(widget.current);
    onMudar(null);
  }, [renovar]);

  return (
    <div className={styles.recaptcha}>
      {aberto ? (
        <>
          {!carregada && !erro && <small className={styles.carregandoRecaptcha}>Carregando…</small>}
          <div ref={caixa} />
        </>
      ) : (
        <button type="button" className={styles.autenticacao} onClick={() => setAberto(true)}>
          Autenticação
        </button>
      )}
      {erro && <small className="erro">{erro}</small>}
    </div>
  );
}
