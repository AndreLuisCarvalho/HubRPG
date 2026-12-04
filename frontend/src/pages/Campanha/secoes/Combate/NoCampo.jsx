import Dado3D from '../../../../components/Dados/Dado3D';
import { aparencia } from '../../../../components/Dados/skins';
import styles from './NoCampo.module.scss';

const CARIMBO = { acerto: 'Acerto', falha: 'Falha', critico: 'Crítico' };

/*
 * O ataque resolvido em cima da carta do alvo, sem janela cobrindo o campo:
 *  - os dados pequenos caem sobre a carta e param nos valores; o total aparece com o carimbo;
 *  - no acerto, os dados do dano caem em seguida (o número do golpe sobe pela própria carta);
 *  - nos dados físicos, o mesmo lugar pede cada dado ("d20 que saiu?"), em sequência.
 * r: { chave, teste, carimbo, dano, pedido, estilo } (pedido = dados físicos esperando os valores)
 */
export default function NoCampo({ r }) {
  // Dados físicos: o teclado fica embaixo do campo; aqui, só o aviso de que espera os dados
  if (r.pedido) {
    return (
      <div className={styles.campo} data-tipo="esperando" role="status">
        {r.pedido.tipo === 'dano' && r.carimbo && <em className={`${styles.carimbo} ${styles.fixo}`} data-tom={r.carimbo}>{CARIMBO[r.carimbo]}</em>}
        <span className={styles.esperando}>✋ {r.pedido.tipo === 'dano' ? 'dano…' : 'd20…'}</span>
      </div>
    );
  }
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
