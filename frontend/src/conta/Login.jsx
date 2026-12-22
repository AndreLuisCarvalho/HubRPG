import { useEffect, useRef, useState } from 'react';
import { api } from '../services/api';
import { useConta } from './conta';
import NaoSouRobo from './NaoSouRobo';
import Recaptcha from './Recaptcha';
import FundoRPG from './FundoRPG';
import { carregarGoogle } from './google';
import styles from './Login.module.scss';

/**
 * Entrar ou criar conta com e-mail e senha (com o "não sou robô").
 * modo: 'entrar' | 'criar' | 'esqueci' (pedir uma senha nova ao dono do site).
 */
function ComEmail({ senhaMinima, recaptcha }) {
  const { entrarComSenha, cadastrar } = useConta();
  const [modo, setModo] = useState('entrar');
  const [campos, setCampos] = useState({ nome: '', email: '', senha: '', repetir: '' });
  const [robo, setRobo] = useState(null);
  const [renovar, setRenovar] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState('');
  const [pedido, setPedido] = useState(false);   // esqueci: o pedido foi enviado
  const mudar = (campo) => (e) => setCampos((c) => ({ ...c, [campo]: e.target.value }));
  const criar = modo === 'criar';
  const esqueci = modo === 'esqueci';
  const irPara = (novo) => { setModo(novo); setErro(''); setPedido(false); };

  const pronto = campos.email.trim() && robo && (esqueci || (campos.senha
    && (!criar || (campos.nome.trim() && campos.senha.length >= senhaMinima && campos.senha === campos.repetir))));

  async function enviar(e) {
    e.preventDefault();
    if (!pronto) return;
    setEnviando(true);
    setErro('');
    try {
      if (esqueci) {
        await api.pedirSenhaNova({ email: campos.email.trim(), ...robo });
        setPedido(true);
        setEnviando(false);
        setRenovar((n) => n + 1);
        return;
      }
      const base = { email: campos.email.trim(), senha: campos.senha, ...robo };
      if (criar) await cadastrar({ ...base, nome: campos.nome.trim() });
      else await entrarComSenha(base);
    } catch (falha) {
      setErro(falha.message);
      setEnviando(false);
      // Cada verificação vale uma tentativa: vem outra
      setRenovar((n) => n + 1);
    }
  }

  // Esqueci a senha: o pedido foi para o dono
  if (esqueci && pedido) {
    return (
      <div className={styles.email}>
        <div className={styles.pedidoEnviado} role="status">
          <b>Pedido enviado</b>
          <p>
            Se <b>{campos.email.trim()}</b> tiver conta, o dono do site vai ver o seu pedido e gerar uma senha
            provisória. Peça para ele te passar; depois de entrar, troque em Minha conta.
          </p>
        </div>
        <button type="button" className={styles.enviar} onClick={() => irPara('entrar')}>Voltar para entrar</button>
      </div>
    );
  }

  return (
    <form className={styles.email} onSubmit={enviar}>
      {esqueci ? (
        <div className={styles.cabecaEsqueci}>
          <b>Esqueci a senha</b>
          <small className={styles.ajuda}>Digite o e-mail da conta: o dono do site recebe o pedido e gera uma senha provisória.</small>
        </div>
      ) : (
        <div className={styles.modos} role="tablist" aria-label="Entrar ou criar conta">
          <button type="button" role="tab" aria-selected={!criar} onClick={() => irPara('entrar')}>Entrar</button>
          <button type="button" role="tab" aria-selected={criar} onClick={() => irPara('criar')}>Criar conta</button>
        </div>
      )}
      {criar && (
        <label>
          <span>Nome</span>
          <input value={campos.nome} onChange={mudar('nome')} maxLength={40} autoComplete="nickname" />
        </label>
      )}
      <label>
        <span>E-mail</span>
        <input type="email" value={campos.email} onChange={mudar('email')} autoComplete="email" inputMode="email" />
      </label>
      {!esqueci && (
        <label>
          <span>Senha{criar && ` (mínimo ${senhaMinima})`}</span>
          <input type="password" value={campos.senha} onChange={mudar('senha')} autoComplete={criar ? 'new-password' : 'current-password'} />
        </label>
      )}
      {criar && (
        <label>
          <span>Repita a senha</span>
          <input type="password" value={campos.repetir} onChange={mudar('repetir')} autoComplete="new-password" />
          {campos.repetir && campos.senha !== campos.repetir && <small className={styles.ajuda}>As senhas não são iguais.</small>}
        </label>
      )}
      {/* A caixinha do Google; sem as chaves no servidor, a conta simples */}
      {recaptcha
        ? <Recaptcha chave={recaptcha} onMudar={setRobo} renovar={renovar} />
        : <NaoSouRobo onMudar={setRobo} renovar={renovar} />}
      {erro && <p className="erro">{erro}</p>}
      <button type="submit" className={styles.enviar} disabled={!pronto || enviando}>
        {enviando ? 'Aguarde…' : esqueci ? 'Pedir senha nova' : criar ? 'Criar conta' : 'Entrar'}
      </button>
      {modo === 'entrar' && (
        <button type="button" className={styles.linkEsqueci} onClick={() => irPara('esqueci')}>Esqueceu a senha?</button>
      )}
      {esqueci && (
        <button type="button" className={styles.linkEsqueci} onClick={() => irPara('entrar')}>← Voltar para entrar</button>
      )}
    </form>
  );
}

/**
 * Entrar com nome + código de 6 números (o dono do site gera). Para quem não consegue usar o Google
 * (ex.: navegador de videogame): não depende de nada de fora, nem do "não sou robô".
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

/** Tela de entrada: Google, código de acesso ou e-mail e senha. */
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

            {config?.loginComSenha && (
              <>
                <p className={styles.ou}><span>ou com e-mail e senha</span></p>
                <ComEmail senhaMinima={config.senhaMinima ?? 8} recaptcha={config.recaptcha} />
              </>
            )}
          </>
        )}

        {erro && <p className="erro">{erro}</p>}
      </section>
    </main>
  );
}
