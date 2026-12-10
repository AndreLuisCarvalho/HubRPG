import { useState } from 'react';
import { CLASSES, TREINAMENTO_ESPECIAL } from '../../../modelo';
import { estagioDe, habilidadesDoSobrevivente, treinamentoEspecial } from '../../../regras';
import { TRILHAS } from '../../../trilhas';
import styles from './Habilidades.module.scss';
import { confirmar } from '../../../../../components/Confirmar/Confirmar';

// Lista de habilidades por estágio (as liberadas acesas, as próximas apagadas)
function ListaPorEstagio({ itens }) {
  return (
    <ol className={styles.lista}>
      {itens.map((hab) => (
        <li key={`${hab.estagio}-${hab.nome}`} className={hab.liberada ? styles.liberada : styles.bloqueada}>
          <span className={styles.nex}>Estágio {hab.estagio}</span>
          <div>
            <b>{hab.nome}</b>
            <p>{hab.texto}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/*
 * Habilidades de classe do sobrevivente (Sobrevivendo ao Horror, p. 30–32) e, para o mestre,
 * o Treinamento Especial: vira combatente, especialista ou ocultista com NEX 5%.
 */
export function HabilidadesDoSobrevivente({ dados, onAlterarDados, mestre }) {
  const estagio = estagioDe(dados);
  const [escolhendo, setEscolhendo] = useState(false);

  async function treinar(classe) {
    const nome = CLASSES[classe].nome;
    if (!(await confirmar({ titulo: 'Treinamento Especial', texto: `O sobrevivente vira ${nome} com NEX 5%, mantendo o que já tem. Não dá para desfazer.`, confirmar: `Virar ${nome}` }))) return;
    onAlterarDados(treinamentoEspecial(dados, classe));
    setEscolhendo(false);
  }

  return (
    <section className={styles.sobrevivente}>
      <header className={styles.cabecalho}>
        <span className={styles.sobre}>Classe · pessoa comum</span>
        <h3>Sobrevivente <small className={styles.selo} title="Sobrevivendo ao Horror">SaH</small></h3>
        <p>Sobe um estágio no fim de cada missão (toque no centro do círculo). Limite de PE: sempre 1.</p>
      </header>

      {estagio === 1 && (
        <p className={styles.dica}>
          Na criação: atributos começam em 1, com só 3 pontos para distribuir (pode baixar um para 0 e ganhar
          mais 1). Treina 1 + Intelecto perícias, usa armas simples e começa com 1 item de categoria I.
        </p>
      )}

      <ListaPorEstagio itens={habilidadesDoSobrevivente(estagio)} />

      {mestre && (
        <div className={styles.treinamento}>
          <button type="button" onClick={() => setEscolhendo((e) => !e)} aria-expanded={escolhendo}>
            {escolhendo ? 'Cancelar' : 'Treinamento Especial…'}
          </button>
          {escolhendo && (
            <>
              <p className={styles.dica}>Só o mestre vê. O sobrevivente foi acolhido pela Ordem e vira:</p>
              <ul className={styles.opcoes}>
                {Object.entries(TREINAMENTO_ESPECIAL).map(([id, bonus]) => (
                  <li key={id}>
                    <button type="button" onClick={() => treinar(id)}>
                      <b>{CLASSES[id].nome}</b>
                      <span>
                        {[bonus.pv && `+${bonus.pv} PV`, bonus.pe && `+${bonus.pe} PE`, bonus.san && `+${bonus.san} SAN`].filter(Boolean).join(', ')}
                        . {bonus.texto}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </section>
  );
}

// Depois do Treinamento Especial: o que ficou de quando era sobrevivente (recolhido)
export function PassadoDeSobrevivente({ ex }) {
  const trilha = TRILHAS[ex.trilha];
  const daClasse = habilidadesDoSobrevivente(ex.estagio).filter((h) => h.liberada && h.nome !== 'Trilha');
  const daTrilha = (trilha?.habilidades ?? []).filter((h) => ex.estagio >= h.nex)
    .map((h) => ({ estagio: h.nex, nome: h.nome, texto: h.texto, liberada: true }));
  return (
    <details className={styles.passado}>
      <summary>Ex-sobrevivente · estágio {ex.estagio}{trilha ? ` · ${trilha.nome}` : ''}</summary>
      <ListaPorEstagio itens={[...daClasse, ...daTrilha]} />
    </details>
  );
}
