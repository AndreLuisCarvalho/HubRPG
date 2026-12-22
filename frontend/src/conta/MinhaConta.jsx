import { useState } from 'react';
import { api } from '../services/api';
import { reduzirImagem } from '../services/imagem';
import { useConta } from './conta';
import { confirmar } from '../components/Confirmar/Confirmar';
import { alternarAvisos, avisosLigados, avisosSuportados, useInstalar } from '../pwa/pwa';
import styles from './MinhaConta.module.scss';

/**
 * Minha conta: apelido e foto (os do site, que o Google não troca mais), como a conta entra, a
 * senha (trocar, ou criar uma numa conta do Google) e o aviso das preferências salvas na conta.
 */
export default function MinhaConta() {
  const { usuario, atualizarUsuario } = useConta();
  const [nome, setNome] = useState(usuario.nome);
  const [ocupado, setOcupado] = useState('');     // qual parte está salvando
  const [aviso, setAviso] = useState({ parte: '', texto: '', erro: false });
  const app = useInstalar();
  const [avisosOn, setAvisosOn] = useState(avisosLigados());
  const [negado, setNegado] = useState(false);

  async function executar(parte, acao, ok) {
    setOcupado(parte);
    setAviso({ parte: '', texto: '', erro: false });
    try {
      const { usuario: novo } = await acao();
      atualizarUsuario(novo);
      setAviso({ parte, texto: ok, erro: false });
      return novo;
    } catch (e) {
      setAviso({ parte, texto: e.message, erro: true });
      return null;
    } finally {
      setOcupado('');
    }
  }

  async function escolherFoto(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      const foto = await reduzirImagem(arquivo, 256, 0.85);
      await executar('foto', () => api.salvarPerfil({ foto }), 'Foto trocada.');
    } catch (falha) {
      setAviso({ parte: 'foto', texto: falha.message, erro: true });
    }
  }

  async function salvarNome(e) {
    e.preventDefault();
    const novo = await executar('nome', () => api.salvarPerfil({ nome }), 'Nome salvo.');
    if (novo) setNome(novo.nome);
  }

  async function sairDeTodos() {
    const sim = await confirmar({
      titulo: 'Sair de todos os outros aparelhos?',
      texto: 'Celulares e computadores onde a sua conta está aberta voltam para a tela de login. Este aparelho continua conectado.',
      confirmar: 'Sair dos outros',
    });
    if (!sim) return;
    setOcupado('aparelhos');
    setAviso({ parte: '', texto: '', erro: false });
    try {
      await api.sairDeTodos();
      setAviso({ parte: 'aparelhos', texto: 'Pronto: os outros aparelhos foram desconectados.', erro: false });
    } catch (e) {
      setAviso({ parte: 'aparelhos', texto: e.message, erro: true });
    } finally {
      setOcupado('');
    }
  }

  const avisoDe = (parte) => aviso.parte === parte && aviso.texto && (
    <p className={aviso.erro ? 'erro' : styles.ok} role="status">{aviso.texto}</p>
  );
  const entra = [usuario.comGoogle && 'Google', usuario.porCodigo !== undefined && 'código de acesso'].filter(Boolean).join(' ou ');

  return (
    <div className={styles.conta}>
      {/* Foto e apelido */}
      <section className={styles.perfil}>
        <span className={styles.foto}>
          {usuario.foto ? <img src={usuario.foto} alt="" referrerPolicy="no-referrer" /> : usuario.nome.charAt(0)}
        </span>
        <div className={styles.acoesFoto}>
          <label className={styles.botao}>
            {ocupado === 'foto' ? 'Enviando…' : 'Trocar foto'}
            <input type="file" accept="image/png,image/jpeg,image/webp" onChange={escolherFoto} hidden disabled={Boolean(ocupado)} />
          </label>
          {usuario.fotoPropria && (
            <button
              type="button"
              className={styles.link}
              disabled={Boolean(ocupado)}
              onClick={() => executar('foto', () => api.salvarPerfil({ foto: '' }), usuario.comGoogle ? 'Voltou à foto do Google.' : 'Foto tirada.')}
            >
              {usuario.comGoogle ? 'Usar a foto do Google' : 'Tirar a foto'}
            </button>
          )}
          {avisoDe('foto')}
        </div>
      </section>

      <form className={styles.bloco} onSubmit={salvarNome}>
        <label>
          <span>Nome no site</span>
          <div className={styles.linha}>
            <input value={nome} onChange={(e) => setNome(e.target.value)} maxLength={40} placeholder={usuario.comGoogle ? 'Vazio: o nome do Google' : ''} />
            <button type="submit" className={styles.botao} disabled={Boolean(ocupado) || nome.trim() === usuario.nome}>Salvar</button>
          </div>
        </label>
        <small className={styles.ajuda}>
          É o nome que o mestre e os jogadores veem.{usuario.comGoogle && ' Deixe vazio para voltar ao nome do Google.'}
        </small>
        {avisoDe('nome')}
      </form>

      {/* Como entra */}
      <section className={styles.bloco}>
        <span className={styles.rotulo}>Conta</span>
        <p className={styles.email}>{usuario.email || (usuario.teste ? 'sem e-mail (conta de teste)' : 'sem e-mail (entra com código)')}</p>
        {entra && <small className={styles.ajuda}>Entra com {entra}.</small>}
      </section>

      {/* App: instalar na tela inicial e avisos (neste aparelho) */}
      <section className={styles.bloco}>
        <span className={styles.rotulo}>Aplicativo</span>
        {app.instalado ? (
          <small className={styles.ajuda}>O HubRPG já está instalado neste aparelho.</small>
        ) : app.podeInstalar ? (
          <>
            <small className={styles.ajuda}>Coloque o HubRPG na tela inicial: abre em tela cheia, como um app.</small>
            <button type="button" className={styles.botao} onClick={app.instalar}>Instalar na tela inicial</button>
          </>
        ) : (
          <small className={styles.ajuda}>Para instalar, use o menu do navegador e escolha “Instalar app” ou “Adicionar à tela inicial”.</small>
        )}
        {avisosSuportados() && (
          <>
            <small className={styles.ajuda}>
              Avisos neste aparelho: quando for a sua vez no combate, o combate começar ou o mestre liberar algo. Só chegam com o site aberto
              em segundo plano (não com o app fechado).
            </small>
            <button
              type="button"
              className={styles.botao}
              onClick={async () => {
                const ligou = await alternarAvisos(!avisosOn);
                setAvisosOn(ligou);
                setNegado(!avisosOn && !ligou);
              }}
            >
              {avisosOn ? 'Desligar os avisos' : 'Ligar os avisos'}
            </button>
            {negado && <small className={styles.ajuda}>O navegador bloqueou os avisos. Libere nas configurações do site e tente de novo.</small>}
          </>
        )}
      </section>

      {/* Aparelhos: derrubar a conta em todos os outros (celular perdido, computador emprestado…) */}
      <section className={styles.bloco}>
        <span className={styles.rotulo}>Aparelhos</span>
        <small className={styles.ajuda}>
          {usuario.porCodigo !== undefined
            ? 'O login vale enquanto o seu código valer (30 dias; o dono do site renova).'
            : 'O login vale 7 dias e se renova sozinho enquanto você usa o site.'}
        </small>
        <button type="button" className={styles.botao} disabled={Boolean(ocupado)} onClick={sairDeTodos}>
          {ocupado === 'aparelhos' ? 'Saindo…' : 'Sair de todos os outros aparelhos'}
        </button>
        {avisoDe('aparelhos')}
      </section>

      <section className={styles.bloco}>
        <span className={styles.rotulo}>Preferências</span>
        <small className={styles.ajuda}>
          A visão (mestre ou jogadores) de cada campanha, as partes da ficha que você recolhe e o passo dos
          botões de PV/SAN/PE ficam salvos na sua conta: valem em qualquer celular ou computador.
        </small>
      </section>
    </div>
  );
}
