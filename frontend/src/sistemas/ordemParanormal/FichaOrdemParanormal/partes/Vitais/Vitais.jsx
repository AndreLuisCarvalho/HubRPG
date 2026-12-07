import { useState } from 'react';
import {
  contagemDoRecurso, definirAtual, definirContagem, definirTemporario, perderRecurso, recursos,
} from '../../../regras';
import Contagem from '../Contagem/Contagem';
import Medo from '../Medo/Medo';
import Orbe from '../Orbe/Orbe';
import Painel from '../Painel/Painel';
import BotaoRecolher from '../Recolher/BotaoRecolher';
import useRecolhido from '../Recolher/useRecolhido';
import { gravarPreferencia, lerPreferencia } from '../../../../../services/preferencias';
import styles from './Vitais.module.scss';

const PASSOS = [1, 5, 10];
const CHAVE_PASSO = 'hubrpg:passo-vitais';

// O passo escolhido fica salvo na conta (qualquer aparelho); sem nada salvo, começa em 1
function lerPasso() {
  const salvo = Number(lerPreferencia(CHAVE_PASSO));
  return PASSOS.includes(salvo) ? salvo : 1;
}

export default function Vitais({ dados, onAlterarDados, regrasMedo = false, className = '' }) {
  const [passo, setPasso] = useState(lerPasso);
  // No celular o painel pode ficar recolhido numa linha só
  const [recolhido, alternar] = useRecolhido('hubrpg:vitais-recolhido');
  const lista = recursos(dados);
  const san = lista.find((r) => r.id === 'san');

  // Recuperou SAN: os efeitos de medo acabam
  function alterarRecurso(mudanca) {
    const voltou = mudanca.atuais?.san > 0 && (dados.efeitosMedo ?? []).length > 0;
    onAlterarDados(voltou ? { ...mudanca, efeitosMedo: [] } : mudanca);
  }

  function escolherPasso(novo) {
    setPasso(novo);
    gravarPreferencia(CHAVE_PASSO, novo);
  }

  // Com PV/SAN em 0 (ou já marcando), o nome da orbe vira a contagem de morrendo/enlouquecendo
  function rodapeDe(recurso) {
    // Regras de medo: SAN 0 não conta "enlouquecendo" (o medo entra no lugar)
    if (regrasMedo && recurso.id === 'san') return null;
    const contagem = contagemDoRecurso(dados, recurso.id);
    if (!contagem || (recurso.atual > 0 && contagem.valor === 0)) return null;
    return (
      <Contagem
        {...contagem}
        onAlterar={(valor) => onAlterarDados(definirContagem(dados, contagem.id, valor))}
      />
    );
  }

  // Resumo de uma linha (só aparece no celular com o painel recolhido): toque para abrir
  const resumo = (
    <button
      type="button"
      className={styles.resumo}
      onClick={alternar}
      aria-expanded="false"
      aria-controls="orbes-vitais"
      title="Mostrar Vida, Sanidade e Esforço"
    >
      {lista.map((r) => (
        <span key={r.id} className={styles.item} style={{ '--cor-recurso': r.cor }}>
          <span className={styles.linha}>
            <b>{r.sigla}</b>
            <span className={styles.valor}>
              {r.atual + r.temporario}<small>/{r.maximo}</small>
            </span>
          </span>
          <span className={styles.barra}>
            <span style={{ width: `${r.maximo ? Math.min(100, (r.atual / r.maximo) * 100) : 0}%` }} />
          </span>
        </span>
      ))}
    </button>
  );

  const seletor = (
    <div className={styles.passo} role="group" aria-label="Quanto cada clique tira ou soma">
      <span>Passo</span>
      <div className={styles.opcoes}>
        {PASSOS.map((p) => (
          <button key={p} aria-pressed={passo === p} onClick={() => escolherPasso(p)}>
            {p}
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <Painel
      acoes={(
        <>
          {resumo}
          {seletor}
          <BotaoRecolher recolhido={recolhido} onClick={alternar} nome="Vida, Sanidade e Esforço" controla="orbes-vitais" />
        </>
      )}
      className={`${className} ${recolhido ? styles.recolhido : ''}`}
    >
      <div id="orbes-vitais" className={styles.orbes}>
        {lista.map((r) => (
          <Orbe
            key={r.id}
            recurso={r}
            passo={passo}
            onMenos={(qtd) => alterarRecurso(perderRecurso(dados, r.id, qtd))}
            onMais={(qtd) => alterarRecurso(definirAtual(dados, r.id, r.atual + qtd))}
            onDigitar={(valor) => alterarRecurso(definirAtual(dados, r.id, valor))}
            onTemporario={(valor) => onAlterarDados(definirTemporario(dados, r.id, valor))}
            rodape={rodapeDe(r)}
          />
        ))}
      </div>
      <Medo dados={dados} san={san?.atual} regrasMedo={regrasMedo} onAlterarDados={onAlterarDados} />
    </Painel>
  );
}