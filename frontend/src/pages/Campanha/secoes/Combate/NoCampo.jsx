import { useState } from 'react';
import Dado3D from '../../../../components/Dados/Dado3D';
import { aparencia } from '../../../../components/Dados/skins';
import { comValores } from '../../../../components/Dados/formula';
import styles from './NoCampo.module.scss';

const CARIMBO = { acerto: 'Acerto', falha: 'Falha', critico: 'Crítico' };

/*
 * O ataque resolvido em cima da carta do alvo, sem janela cobrindo o campo:
 *  - os dados pequenos caem sobre a carta e param nos valores; o total aparece com o carimbo;
 *  - no acerto, os dados do dano caem em seguida (o número do golpe sobe pela própria carta);
 *  - nos dados físicos, o mesmo lugar pede cada dado ("d20 que saiu?"), em sequência.
 * r: { chave, teste, carimbo, dano, pedido, estilo } (pedido = dados físicos esperando os valores)
 */
export default function NoCampo({ r, onResponder }) {
  if (r.pedido) return <Pedir key={r.pedido.chave} pedido={r.pedido} carimbo={r.carimbo} onResponder={onResponder} />;
  const rolagem = r.dano ?? r.teste;
  if (!rolagem) return null;
  const ehDano = Boolean(r.dano);
  return (
    <div className={styles.campo} data-tipo={ehDano ? 'dano' : 'teste'} role="status" aria-live="polite">
      <Dados key={`${r.chave}-${ehDano ? 'dano' : 'teste'}`} rolagem={rolagem} estilo={r.estilo} ehDano={ehDano} />
      <b key={`t-${r.chave}-${ehDano}`} className={styles.total}>{rolagem.total}</b>
      {!ehDano && r.carimbo && (
        <em key={`c-${r.chave}`} className={styles.carimbo} data-tom={r.carimbo}>{CARIMBO[r.carimbo]}</em>
      )}
      {ehDano && <small className={styles.legenda}>dano</small>}
    </div>
  );
}

// Os dados da rolagem, pequenos, caindo sobre a carta (no teste, o d20 que vale fica aceso)
function Dados({ rolagem, estilo, ehDano }) {
  const lista = rolagem.dados.slice(0, 6);
  return (
    <span className={styles.dados} aria-hidden="true">
      {lista.map((d, i) => {
        const ap = aparencia(estilo, d.lados, d.skin);
        return (
          <Dado3D
            key={i}
            rapido
            lados={d.numeracao ? 10 : d.lados}
            numeracao={d.numeracao}
            valor={d.valor}
            tamanho={lista.length > 3 ? 24 : 30}
            cor={ap.base}
            corNumero={ap.numero}
            lancamento={{ ...d, dx: 0, atraso: i * 90 }}
            usado={ehDano || d.usado !== false}
            destaque={!ehDano && d.usado && d.lados === 20 && lista.length > 1}
          />
        );
      })}
      {rolagem.dados.length > lista.length && <small>+{rolagem.dados.length - lista.length}</small>}
    </span>
  );
}

// Dados físicos: um campo por dado, em cima da carta. ✓ confirma, 🎲 rola no app, ✕ desiste
function Pedir({ pedido, carimbo, onResponder }) {
  const [valores, setValores] = useState(() => pedido.dados.map(() => ''));
  const valido = (v, i) => v !== '' && Number(v) >= 1 && Number(v) <= pedido.dados[i].lados;
  const prontos = valores.every(valido);
  const podeCancelar = pedido.podeCancelar !== false;
  const mudar = (i, v) => setValores((l) => l.map((x, k) => (k === i ? v.replace(/\D/g, '').slice(0, 3) : x)));

  function confirmar(e) {
    e.preventDefault();
    if (prontos) onResponder(comValores(valores, pedido.rolar));
  }

  return (
    <form className={styles.pedir} onSubmit={confirmar} aria-label={pedido.titulo}>
      {/* Pedindo o dano: o carimbo do teste continua à vista */}
      {pedido.tipo === 'dano' && carimbo && <em className={`${styles.carimbo} ${styles.fixo}`} data-tom={carimbo}>{CARIMBO[carimbo]}</em>}
      <span className={styles.pergunta}>
        {pedido.tipo === 'dano' ? `Dano${pedido.mult > 1 ? ` ×${pedido.mult}` : ''} que saiu?` : `${pedido.dados.filter((d) => d.rotulo === 'd20').length > 1 ? 'd20s' : 'd20'} que saiu?`}
        {pedido.tipo === 'teste' && pedido.dados.length > 1 && <small>{pedido.pior ? 'vale o menor' : 'vale o maior'}</small>}
      </span>
      <span className={styles.entradas}>
        {pedido.dados.map((d, i) => (
          <input
            key={i}
            value={valores[i]}
            onChange={(e) => mudar(i, e.target.value)}
            inputMode="numeric"
            autoFocus={i === 0}
            placeholder={d.rotulo}
            aria-label={`${d.parte || d.rotulo} nº ${i + 1} (1 a ${d.lados})`}
            data-erro={(valores[i] !== '' && !valido(valores[i], i)) || undefined}
          />
        ))}
      </span>
      <span className={styles.botoes}>
        <button type="submit" className={styles.ok} disabled={!prontos} aria-label="Confirmar os dados">✓</button>
        <button type="button" onClick={() => onResponder(pedido.rolar())} title="Rolar no app desta vez" aria-label="Rolar no app desta vez">🎲</button>
        {podeCancelar && <button type="button" onClick={() => onResponder(null)} aria-label="Desistir">✕</button>}
      </span>
    </form>
  );
}
