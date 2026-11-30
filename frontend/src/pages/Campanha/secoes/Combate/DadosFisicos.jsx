import { createContext, useContext, useMemo, useRef, useState } from 'react';
import Modal from '../../../../components/Modal/Modal';
import { comValores, lerFormula, qtdDeD20, quaisDados, rolarDanos, rolarTeste } from '../../../../components/Dados/formula';
import styles from './DadosFisicos.module.scss';

/*
 * Dados físicos: o jogador escolhe na ficha (dados.dadosFisicos) se rola na mesa de verdade.
 * Quem age no combate pede as rolagens por aqui:
 *   const dados = useDadosDoAtor();
 *   const teste = await dados.teste('3d20+5', { titulo: 'Machete' });     // null = desistiu
 *   const dano = await dados.danos(partes, mult, { titulo: 'Machete' });
 * No virtual, sorteia na hora (como sempre). No físico, abre a caixa para digitar cada dado e devolve
 * o mesmo resultado (maior d20, bônus, crítico e dano calculados pelo app).
 */
const Contexto = createContext(null);

export const ehFisico = (ator, fichas) => Boolean(ator?.fichaId && fichas?.[ator.fichaId]?.dados?.dadosFisicos);

export function useDadosDoAtor() {
  return useContext(Contexto);
}

export function DadosDoAtor({ ator, fichas, children }) {
  const fisico = ehFisico(ator, fichas);
  const [pedido, setPedido] = useState(null);
  const resolver = useRef(null);

  const valor = useMemo(() => {
    // Abre a caixa e espera o jogador; "rolar" é a mesma rolagem, feita com os valores dele
    const perguntar = (info, dadosPedidos, rolar) => new Promise((resolve) => {
      resolver.current = resolve;
      setPedido({ ...info, dados: dadosPedidos, rolar });
    });
    return {
      fisico,
      teste(formula, info = {}) {
        const lida = lerFormula(formula) ?? lerFormula('1d20');
        const rolar = () => rolarTeste(lida);
        if (!fisico) return Promise.resolve(rolar());
        const lista = quaisDados(rolar);
        const d20 = qtdDeD20(lida);
        // Atributo zero (0d20) ou "↓": vale o menor
        const pior = lida.pior || lida.grupos.find((g) => g.lados === 20 && !g.negativo)?.qtd === 0;
        return perguntar(
          { ...info, formula, tipo: 'teste', pior },
          lista.map((lados, i) => ({ lados, rotulo: i < d20 ? 'd20' : `d${lados}` })),
          rolar,
        );
      },
      danos(partes, mult = 1, info = {}) {
        const rolar = () => rolarDanos(partes, mult);
        if (!fisico) return Promise.resolve(rolar());
        // Os dados de cada parte, para mostrar de onde vem cada um ("corte", "Morte"…)
        const lista = partes.flatMap((parte) => quaisDados(() => rolarDanos([parte], mult))
          .map((lados) => ({ lados, rotulo: `d${lados}`, parte: parte.rotulo || '' })));
        if (!lista.length) return Promise.resolve(rolar());   // só bônus fixo: nada a rolar
        return perguntar({ ...info, tipo: 'dano', mult }, lista, rolar);
      },
    };
  }, [fisico]);

  function fechar(resultado) {
    resolver.current?.(resultado);
    resolver.current = null;
    setPedido(null);
  }

  return (
    <Contexto.Provider value={valor}>
      {children}
      {pedido && <CaixaDeDados pedido={pedido} onPronto={fechar} />}
    </Contexto.Provider>
  );
}

/* A caixa: um campo por dado, com a conta ao vivo */
function CaixaDeDados({ pedido, onPronto }) {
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
      sobretitulo="Dados físicos"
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

/* Chave "Dados: Virtual / Físico" de um agente (fica salva na ficha) */
export function ChaveDosDados({ ator, fichas, onMudarFicha }) {
  if (!ator?.fichaId || ator.lado !== 'agentes' || !fichas?.[ator.fichaId]) return null;
  const fisico = ehFisico(ator, fichas);
  const trocar = (v) => onMudarFicha(ator.fichaId, { dadosFisicos: v });
  return (
    <div className={styles.chave} role="radiogroup" aria-label={`Dados de ${ator.ver.nome}`} title="Como este agente rola os dados">
      <button type="button" role="radio" aria-checked={!fisico} onClick={() => trocar(false)}>🎲 Virtual</button>
      <button type="button" role="radio" aria-checked={fisico} onClick={() => trocar(true)}>✋ Físico</button>
    </div>
  );
}
