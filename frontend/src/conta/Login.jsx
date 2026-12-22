import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useConta } from './conta';
import FundoRPG from './FundoRPG';
import { carregarGoogle } from './google';
import styles from './Login.module.scss';

/**
 * Entrar com nome + código de 6 números (o dono do site gera). Para quem não consegue usar o Google
 * (ex.: navegador de videogame): não depende de nada de fora.
 */
function ComCodigo({ onVoltar }) {
  const { entrarComCodigo } = useConta();
  const [nome, setNome] = useState('');
  const [codigo, setCodigo] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const pronto = nome.trim() && codigo.length === 6;

  async function enviar(e) {
    e.preventDefault();
    if (!pronto) return;
    setEnviando(true);
    setErro('');
    try {
      await entrarComCodigo({ nome: nome.trim(), codigo });
    } catch (falha) {
      setErro(falha.message);
      setEnviando(false);
    }
  }

  return (
    <form className={styles.email} onSubmit={enviar}>
      <label>
        <span>Nome</span>
        <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} autoComplete="nickname" autoFocus />
      </label>
      <label>
        <span>Código</span>
        {/* Um campo só (parecendo 6 casas): pular entre 6 campos falha em teclado de videogame */}
        <input
          className={styles.codigo}
          value={codigo}
          onChange={(e) => setCodigo(e.target.value.replace(/\D/g, '').slice(0, 6))}
          inputMode="numeric"
          autoComplete="one-time-code"
          placeholder="······"
        />
      </label>
      <small className={styles.ajuda}>Os 6 números que o dono do site te passou (não é o código da campanha).</small>
      {erro && <p className="erro">{erro}</p>}
      <button type="submit" className={styles.enviar} disabled={!pronto || enviando}>
        {enviando ? 'Aguarde…' : 'Entrar'}
      </button>
      <button type="button" className={styles.linkEsqueci} onClick={onVoltar}>← Outras formas de entrar</button>
    </form>
  );
}

/** Tela de entrada: Google ou código de acesso. */
export default function Login() {
  const { entrarComGoogle } = useConta();
  const [config, setConfig] = useState(null);
  const [erro, setErro] = useState('');
  const [comCodigo, setComCodigo] = useState(false);
  const botao = useRef(null);

  useEffect(() => {
    api.configDoLogin().then(setConfig).catch((e) => setErro(e.message));
  }, []);

  // Botão oficial do Google (desenhado por eles dentro da div)
  useEffect(() => {
    if (!config?.googleClientId || comCodigo) return;
    const efeito = { vivo: true };
    carregarGoogle().then(() => {
      if (!efeito.vivo || !botao.current) return;
      // Limpa antes de desenhar: no modo de desenvolvimento o efeito roda duas vezes (dois botões)
      botao.current.replaceChildren();
      window.google.accounts.id.initialize({
        client_id: config.googleClientId,
        callback: (r) => entrarComGoogle(r.credential).catch((e) => setErro(e.message)),
      });
      window.google.accounts.id.renderButton(botao.current, {
        theme: 'filled_black', size: 'large', shape: 'pill', text: 'signin_with', locale: 'pt-BR', width: 280,
      });
    }).catch((e) => { if (efeito.vivo) setErro(e.message); });
    return () => { efeito.vivo = false; };
  }, [config, entrarComGoogle, comCodigo]);

  return (
    <main className={styles.pagina}>
      <FundoRPG />
      <section className={styles.cartao}>
        <p className={styles.rotulo}>Mesa de RPG</p>
        <h1>HubRPG</h1>
        <p className={styles.texto}>Entre com a sua conta para abrir as suas campanhas ou entrar na mesa de alguém com o código.</p>

        {comCodigo ? <ComCodigo onVoltar={() => setComCodigo(false)} /> : (
          <>
            {config?.googleClientId && <div ref={botao} className={styles.google} />}
            {config && !config.googleClientId && (
              <p className={styles.aviso}>Login do Google ainda não configurado (falta o GOOGLE_CLIENT_ID no servidor).</p>
            )}

            <button type="button" className={styles.enviar} onClick={() => { setErro(''); setComCodigo(true); }}>Tenho um código</button>
          </>
        )}

        {erro && <p className="erro">{erro}</p>}
      </section>
    </main>
  );
}
