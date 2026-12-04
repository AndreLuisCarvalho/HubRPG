import Dado3D from '../../../../components/Dados/Dado3D';
import { aparencia } from '../../../../components/Dados/skins';
import { IconeFisico, IconeVirtual } from '../../../../components/Dados/IconesDosDados';
import styles from './NoCampo.module.scss';

// O texto e a cor de cada carimbo (verde = deu certo, vermelho = não, dourado = crítico)
const CARIMBO = {
  acerto: ['Acerto', 'acerto'],
  falha: ['Falha', 'falha'],
  critico: ['Crítico', 'critico'],
  sucesso: ['Sucesso', 'acerto'],
  fracasso: ['Fracasso', 'falha'],
  resistiu: ['Resistiu', 'acerto'],
  falhou: ['Falhou', 'falha'],
};

function Carimbo({ tipo, fixo = false, sozinho = false }) {
  const [texto, tom] = CARIMBO[tipo] ?? [tipo, 'acerto'];
  return (
    <em className={`${styles.carimbo} ${fixo ? styles.fixo : ''}`} data-tom={tom} data-sozinho={sozinho || undefined}>{texto}</em>
  );
}

/*
 * Uma rolagem resolvida em cima de uma carta, sem janela cobrindo o campo:
 *  - os dados pequenos caem sobre a carta e param nos valores; o total aparece com o carimbo;
 *  - no ataque, os dados do dano caem em seguida (o número do golpe sobe pela própria carta);
 *  - nos dados físicos, a carta só avisa que espera ("✋ d20…"); o teclado fica embaixo do campo.
 * r: { chave, teste, dano, carimbo, legenda, texto, segredo, pedido, estilo }
 *  - carimbo: acerto | falha | critico | sucesso | fracasso | resistiu | falhou
 *  - segredo: só o carimbo e o texto (o teste de uma ameaça visto por um jogador: sem dados nem total)
 *  - texto: uma linha a mais embaixo (ex.: "−8 PV" no alvo de um ritual)
 */
export default function NoCampo({ r }) {
  // Outra pessoa tocando os dados físicos (presença): a carta pede para esperar
  if (r.aguardando && !r.pedido) {
    return (
      <div className={styles.campo} data-tipo="esperando" role="status">
        {r.carimbo && <Carimbo tipo={r.carimbo} fixo />}
        <span className={styles.aguarde}>Aguarde {r.aguardando} fazendo o teste <IconeVirtual tamanho={12} className={styles.iconeLinha} /></span>
      </div>
    );
  }
  if (r.pedido) {
    return (
      <div className={styles.campo} data-tipo="esperando" role="status">
        {r.pedido.tipo === 'dano' && r.carimbo && <Carimbo tipo={r.carimbo} fixo />}
        <span className={styles.esperando}><IconeFisico tamanho={13} className={styles.iconeLinha} /> {r.pedido.tipo === 'dano' ? 'dano…' : 'd20…'}</span>
      </div>
    );
  }
  const rolagem = r.segredo ? null : (r.dano ?? r.teste);
  // Sem dados à vista: só o carimbo e/ou o texto
  if (!rolagem) {
    if (!r.carimbo && !r.texto) return null;
    return (
      <div className={styles.campo} data-tipo="so" role="status" aria-live="polite">
        {r.carimbo && <Carimbo key={`c-${r.chave}`} tipo={r.carimbo} sozinho />}
        {r.texto && <small className={styles.texto} data-sozinho>{r.texto}</small>}
      </div>
    );
  }
  const ehDano = Boolean(r.dano);
  const legenda = r.legenda ?? (ehDano ? 'dano' : null);
  return (
    <div className={styles.campo} data-tipo={ehDano ? 'dano' : 'teste'} role="status" aria-live="polite">
      <Dados key={`${r.chave}-${ehDano ? 'dano' : 'teste'}`} rolagem={rolagem} estilo={r.estilo} ehDano={ehDano} />
      <b key={`t-${r.chave}-${ehDano}`} className={styles.total}>{rolagem.total}</b>
      {!ehDano && r.carimbo && <Carimbo key={`c-${r.chave}`} tipo={r.carimbo} />}
      {legenda && <small className={styles.legenda} data-tipo={ehDano ? 'dano' : 'teste'}>{legenda}</small>}
      {r.texto && <small className={styles.texto}>{r.texto}</small>}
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
