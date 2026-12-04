import { useEffect, useRef } from 'react';
import { lerFormula, qtdDeD20, quaisDados, rolarDanos, rolarTeste } from './formula';
import TecladoDosDados from './TecladoDosDados';
import { IconeFisico, IconeVirtual } from './IconesDosDados';
import styles from './CaixaDeDados.module.scss';

/*
 * Dados físicos: a pessoa rola na mesa de verdade e toca cada dado; o app faz as contas.
 * "pedido" diz quais dados pedir e como rolar com eles (pedidoDeTeste / pedidoDeDano).
 */

/** O pedido de um teste para a caixa: os dados a digitar (d20 primeiro) e a rolagem que usa os valores */
export function pedidoDeTeste(formula, info = {}) {
  const lida = lerFormula(formula) ?? lerFormula('1d20');
  const rolar = () => rolarTeste(lida);
  const d20 = qtdDeD20(lida);
  // Atributo zero (0d20) ou "↓": vale o menor
  const pior = lida.pior || lida.grupos.find((g) => g.lados === 20 && !g.negativo)?.qtd === 0;
  return {
    ...info,
    formula,
    tipo: 'teste',
    pior,
    dados: quaisDados(rolar).map((lados, i) => ({ lados, rotulo: i < d20 ? 'd20' : `d${lados}` })),
    rolar,
  };
}

/** O pedido de um dano (em partes: "1d8 corte + 1d4 Morte"); null se não há dado a rolar (só bônus fixo) */
export function pedidoDeDano(partes, mult = 1, info = {}) {
  const rolar = () => rolarDanos(partes, mult);
  // Os dados de cada parte, para mostrar de onde vem cada um ("corte", "Morte"…)
  const dados = partes.flatMap((parte) => quaisDados(() => rolarDanos([parte], mult))
    .map((lados) => ({ lados, rotulo: `d${lados}`, parte: parte.rotulo || '' })));
  return dados.length ? { ...info, tipo: 'dano', mult, dados, rolar } : null;
}

/*
 * A caixa: o teclado dos dados (um toque por dado) solto embaixo da tela, por cima de tudo
 * (<dialog> nativo: fica acima de outras janelas abertas). onPronto: o resultado, ou null = desistiu.
 * Esc desiste; quando não dá para desistir (o alvo já reagiu), rola no virtual.
 */
export function CaixaDeDados({ pedido, onPronto }) {
  const ref = useRef(null);
  useEffect(() => {
    const janela = ref.current;
    if (!janela.open) janela.showModal();
    return () => { if (janela.open) janela.close(); };
  }, []);

  return (
    <dialog
      ref={ref}
      className={styles.janela}
      aria-label={pedido.titulo ?? 'Dados físicos'}
      onCancel={(e) => {
        e.preventDefault();
        onPronto(pedido.podeCancelar !== false ? null : pedido.rolar());
      }}
    >
      <TecladoDosDados pedido={pedido} onResponder={onPronto} solto />
    </dialog>
  );
}

/* Chave "Virtual / Físico" (rótulo: do que se trata, ex.: "Meus dados" ou "Iniciativa") */
export function ChaveDosDados({ fisico, onMudar, grande = false, rotulo = 'Dados', titulo }) {
  return (
    <div className={`${styles.chave} ${grande ? styles.chaveGrande : ''}`} role="radiogroup" aria-label={rotulo} title={titulo}>
      <button type="button" role="radio" aria-checked={!fisico} onClick={() => onMudar(false)} aria-label={`${rotulo}: virtual`}>
        <IconeVirtual className={styles.iconeChave} /><span className={styles.textoChave}>Virtual</span>
      </button>
      <button type="button" role="radio" aria-checked={Boolean(fisico)} onClick={() => onMudar(true)} aria-label={`${rotulo}: físico`}>
        <IconeFisico className={styles.iconeChave} /><span className={styles.textoChave}>Físico</span>
      </button>
    </div>
  );
}
