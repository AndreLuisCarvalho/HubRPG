import { useState } from 'react';
import { useRolagem } from '../../../../components/Dados/rolagem';
import { lerFormula } from '../../../../components/Dados/formula';
import { DadosDoAtor, useDadosDoAtor } from './DadosFisicos';
import { baseDe, formulaDeResistencia } from './acoesCombate';
import { nomeDaPericia } from './resistenciaDoMestre';
import styles from './PedidoDeResistencia.module.scss';

/**
 * Tela do mestre: um jogador usou um ritual (ou item) que pede resistência de ameaças. Para cada
 * ameaça, o mestre clica Rolar (a fórmula dela no livro/ficha) ou digita o resultado da mesa.
 * O jogador recebe só Resistiu/Falhou e segue para o dano.
 * pedido: { id, autor, nome, fonte, pericia, dt, efeito, alvos, respostas }
 */
export default function PedidoDeResistencia({ fisico = false, noCampo = null, ...props }) {
  // O "Rolar" resolve no campo: os dados caem na carta da ameaça (no físico, o teclado embaixo do campo)
  return <DadosDoAtor fisico={fisico} noCampo={noCampo}><Pedido {...props} noCampo={noCampo} /></DadosDoAtor>;
}

function Pedido({ pedido, participantes, fichas, livro, onResponder, onDescartar, noCampo }) {
  const autor = participantes.find((p) => p.id === pedido.autor);
  const faltam = pedido.alvos
    .map((id) => participantes.find((p) => p.id === id))
    .filter((p) => p && !pedido.respostas?.[p.id]);
  if (!faltam.length) return null;

  return (
    <div className={styles.caixa} role="dialog" aria-label="Teste de resistência pedido pelo jogador">
      <header className={styles.topo}>
        <span className={styles.icone} aria-hidden="true">{pedido.fonte === 'item' ? '✸' : '✦'}</span>
        <div>
          <small>{autor?.ver.nome ?? 'Um agente'} usou {pedido.fonte === 'item' ? 'o item' : 'o ritual'}</small>
          <b>{pedido.nome}</b>
        </div>
        <span className={styles.dt}>DT <b>{pedido.dt}</b></span>
        <button type="button" className={styles.fechar} onClick={onDescartar} title="Descartar o pedido (o jogador pode pedir de novo)" aria-label="Descartar pedido">✕</button>
      </header>
      <p className={styles.ajuda}>
        {nomeDaPericia(pedido.pericia)}{pedido.efeito ? ` · ${pedido.efeito}` : ''}. Role ou digite o resultado de cada ameaça.
      </p>
      <ul className={styles.lista}>
        {faltam.map((p) => (
          <LinhaDoAlvo
            key={p.id}
            p={p}
            pedido={pedido}
            formula={formulaDeResistencia(baseDe(p, fichas, livro), pedido.pericia)}
            noCampo={noCampo}
            onResponder={(total) => onResponder(p, total)}
          />
        ))}
      </ul>
    </div>
  );
}

function LinhaDoAlvo({ p, pedido, formula, noCampo, onResponder }) {
  const { rolar } = useRolagem();
  const dadosDoAtor = useDadosDoAtor();
  const [valor, setValor] = useState('');
  const pericia = nomeDaPericia(pedido.pericia);

  async function rolarAgora() {
    const teste = await dadosDoAtor.teste(lerFormula(formula) ? formula : '1d20', {
      titulo: `Resistência de ${p.ver.nome} (DT ${pedido.dt})`, alvoId: noCampo ? p.id : undefined,
    });
    if (!teste) { noCampo?.marcar(p.id, null); return; }
    const passou = teste.total >= pedido.dt;
    if (noCampo) {
      noCampo.marcar(p.id, { teste, estilo: p.ver.estilo, legenda: pericia, carimbo: passou ? 'resistiu' : 'falhou' });
    } else {
      rolar({
        titulo: `Resistência de ${p.ver.nome}`,
        subtitulo: `${pericia} · DT ${pedido.dt}`,
        formula,
        tipo: 'teste',
        resultado: teste,
        carimbos: [{ texto: passou ? 'Resistiu' : 'Falhou', tom: passou ? 'acerto' : 'falha' }],
        estilo: p.ver.estilo,
      });
    }
    onResponder(teste.total);
  }

  // Digitou o total da mesa: a carta só carimba
  function digitado(e) {
    e.preventDefault();
    const n = parseInt(valor, 10);
    if (Number.isNaN(n)) return;
    noCampo?.marcar(p.id, { carimbo: n >= pedido.dt ? 'resistiu' : 'falhou', texto: `${pericia} ${n}` });
    onResponder(n);
  }

  return (
    <li className={styles.linha}>
      <div className={styles.nome}>
        <b>{p.ver.nome}</b>
        <small>{nomeDaPericia(pedido.pericia)} {formula}</small>
      </div>
      <button type="button" className={styles.rolar} onClick={rolarAgora}>Rolar</button>
      <form className={styles.digitar} onSubmit={digitado}>
        <input
          type="number"
          inputMode="numeric"
          value={valor}
          onChange={(e) => setValor(e.target.value)}
          placeholder="ou"
          aria-label={`Resultado de ${p.ver.nome} (rolado na mesa)`}
        />
        <button type="submit" disabled={valor === ''}>OK</button>
      </form>
    </li>
  );
}
