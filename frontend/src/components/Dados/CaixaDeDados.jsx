import { useState } from 'react';
import Modal from '../Modal/Modal';
import { comValores, lerFormula, qtdDeD20, quaisDados, rolarDanos, rolarTeste } from './formula';
import styles from './CaixaDeDados.module.scss';

/*
 * Dados físicos: a pessoa rola na mesa de verdade e digita cada dado; o app faz as contas.
 * "pedido" diz quais dados digitar e como rolar com eles (pedidoDeTeste / pedidoDeDano).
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

/* A caixa: um campo por dado, com a conta ao vivo (onPronto: o resultado, ou null = desistiu) */
export function CaixaDeDados({ pedido, onPronto }) {
  const [valores, setValores] = useState(() => pedido.dados.map(() => ''));
  const validos = valores.every((v, i) => {
    const n = Number(v);
    return v !== '' && Number.isInteger(n) && n >= 1 && n <= pedido.dados[i].lados;
  });
  const previa = validos ? comValores(valores, pedido.rolar) : null;
  const podeCancelar = pedido.podeCancelar !== false;

  const mudar = (i, v) => setValores((l) => l.map((x, k) => (k === i ? v.replace(/\D/g, '').slice(0, 3) : x)));

  // Agrupa por parte do dano (ou "d20" / "outros" no teste) para a caixa ficar legível
  const grupos = [];
  pedido.dados.forEach((d, i) => {
    const nome = pedido.tipo === 'dano' ? (d.parte || 'Dano') : d.rotulo === 'd20' ? 'd20' : 'Outros dados';
    const g = grupos.find((x) => x.nome === nome) ?? (grupos.push({ nome, itens: [] }), grupos[grupos.length - 1]);
    g.itens.push(i);
  });

  function confirmar(e) {
    e.preventDefault();
    if (validos) onPronto(comValores(valores, pedido.rolar));
  }

  return (
    <Modal
      aberto
      // Fechar (Esc/✕) desiste; quando não dá para desistir (o alvo já reagiu), rola no virtual
      onFechar={() => onPronto(podeCancelar ? null : pedido.rolar())}
      sobretitulo={pedido.sobretitulo ? `Dados físicos · ${pedido.sobretitulo}` : 'Dados físicos'}
      titulo={pedido.titulo ?? 'Rolagem'}
      largura="460px"
    >
      <form className={styles.caixa} onSubmit={confirmar}>
        <p className={styles.dica}>
          {pedido.tipo === 'teste'
            ? `Role ${pedido.formula} na mesa e digite cada dado. ${pedido.pior ? 'Vale o MENOR d20.' : 'Vale o maior d20.'}`
            : `Role o dano${pedido.mult > 1 ? ` (crítico ×${pedido.mult}: os dados já estão multiplicados)` : ''} e digite cada dado.`}
        </p>

        {grupos.map((g) => (
          <fieldset key={g.nome} className={styles.grupo}>
            <legend>{g.nome}</legend>
            <div className={styles.dados}>
              {g.itens.map((i, n) => (
                <label key={i} className={styles.dado}>
                  <small>{pedido.dados[i].rotulo}</small>
                  <input
                    value={valores[i]}
                    onChange={(e) => mudar(i, e.target.value)}
                    inputMode="numeric"
                    autoFocus={i === 0}
                    aria-label={`${g.nome}: ${pedido.dados[i].rotulo} nº ${n + 1} (1 a ${pedido.dados[i].lados})`}
                    data-erro={valores[i] !== '' && (Number(valores[i]) < 1 || Number(valores[i]) > pedido.dados[i].lados) || undefined}
                  />
                </label>
              ))}
            </div>
          </fieldset>
        ))}

        <div className={styles.conta} aria-live="polite">
          {previa ? (
            pedido.tipo === 'teste'
              ? <>d20 <b>{previa.natural}</b>{previa.bonus ? ` ${previa.bonus > 0 ? '+' : '−'} ${Math.abs(previa.bonus)}` : ''} = <strong>{previa.total}</strong></>
              : <>Total <strong>{previa.total}</strong>{previa.partes.length > 1 ? ` (${previa.partes.map((p) => `${p.total} ${p.rotulo}`).join(' + ')})` : ''}</>
          ) : <span>Preencha todos os dados</span>}
        </div>

        <div className={styles.botoes}>
          <button type="button" onClick={() => onPronto(pedido.rolar())} title="Rolar estes dados no app">Rolar no virtual</button>
          {podeCancelar && <button type="button" onClick={() => onPronto(null)}>Cancelar</button>}
          <button type="submit" className={styles.confirmar} disabled={!validos}>Confirmar</button>
        </div>
      </form>
    </Modal>
  );
}

/* Chave "Virtual / Físico" (rótulo: do que se trata, ex.: "Meus dados" ou "Iniciativa") */
export function ChaveDosDados({ fisico, onMudar, grande = false, rotulo = 'Dados', titulo }) {
  return (
    <div className={`${styles.chave} ${grande ? styles.chaveGrande : ''}`} role="radiogroup" aria-label={rotulo} title={titulo}>
      <button type="button" role="radio" aria-checked={!fisico} onClick={() => onMudar(false)} aria-label={`${rotulo}: virtual`}>🎲<span className={styles.textoChave}> Virtual</span></button>
      <button type="button" role="radio" aria-checked={Boolean(fisico)} onClick={() => onMudar(true)} aria-label={`${rotulo}: físico`}>✋<span className={styles.textoChave}> Físico</span></button>
    </div>
  );
}
