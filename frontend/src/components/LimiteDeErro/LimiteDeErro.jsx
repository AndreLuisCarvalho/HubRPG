import { Component } from 'react';
import styles from './LimiteDeErro.module.scss';

// Arquivo de uma tela que não baixou (site recém-atualizado, rede caiu): o React guarda a falha,
// então "tentar de novo" não resolve, só recarregar
const FALHA_AO_BAIXAR = /dynamically imported module|module script failed|preload CSS/i;

/**
 * Se o que está dentro quebrar ao desenhar, só esse pedaço vira o aviso; o resto do site continua.
 * silencioso: some sem avisar (janelas e avisos que ficam por cima de tudo)
 * reiniciarEm: quando muda (ex.: o endereço), tenta desenhar de novo
 */
export default class LimiteDeErro extends Component {
  state = { erro: null };

  static getDerivedStateFromError(erro) {
    return { erro };
  }

  componentDidCatch(erro, info) {
    console.error(erro, info.componentStack);
  }

  componentDidUpdate(antes) {
    if (this.state.erro && antes.reiniciarEm !== this.props.reiniciarEm) this.setState({ erro: null });
  }

  render() {
    const { erro } = this.state;
    if (!erro) return this.props.children;
    if (this.props.silencioso) return null;
    const recarregar = FALHA_AO_BAIXAR.test(String(erro?.message));
    return (
      <div className={styles.aviso} role="alert">
        <p>Esta parte do site deu erro. O resto continua funcionando.</p>
        <button type="button" onClick={() => (recarregar ? window.location.reload() : this.setState({ erro: null }))}>
          {recarregar ? 'Recarregar a página' : 'Tentar de novo'}
        </button>
      </div>
    );
  }
}
