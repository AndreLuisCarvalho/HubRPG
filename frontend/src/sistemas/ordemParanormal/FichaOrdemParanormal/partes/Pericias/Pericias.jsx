import { useState } from 'react';
import { useRolagem } from '../../../../../components/Dados/rolagem';
import { ATRIBUTOS, GRAUS, PERICIAS } from '../../../modelo';
import { pedidoPericia } from '../../../rolagens';
import {
  bonusPericia, dadosDoAtributo, dadosDoTeste, grauDaPericia, PENALIDADE_SEM_KIT, penalidadeDeCarga, temKit,
} from '../../../regras';
import Painel from '../Painel/Painel';
import styles from './Pericias.module.scss';

// ['destreinado', 'treinado', 'veterano', 'expert']: a posição é o nível (0 a 3)
const NIVEIS = Object.keys(GRAUS);

const siglaDoAtributo = (id) => ATRIBUTOS.find((a) => a.id === id)?.sigla;

const IconeD20 = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2 21 7v10l-9 5-9-5V7Z M12 2 7 10h10Z M7 10l5 12 5-12" />
  </svg>
);

// Maleta: perícia que precisa de kit
const IconeKit = () => (
  <svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M4 8h16v11H4z M9 8V5h6v3 M4 13h16" />
  </svg>
);

export default function Pericias({ dados, onAlterarDados, className = '' }) {
  const [soTreinadas, setSoTreinadas] = useState(false);
  const { rolar } = useRolagem();
  const pericias = dados.pericias ?? {};

  const lista = soTreinadas
    ? PERICIAS.filter((p) => grauDaPericia(dados, p.id) !== 'destreinado')
    : PERICIAS;

  // Clicar num losango define o nível; clicar no último aceso apaga ele
  function alterarNivel(id, nivelClicado) {
    const atual = NIVEIS.indexOf(grauDaPericia(dados, id));
    const novo = atual === nivelClicado ? nivelClicado - 1 : nivelClicado;
    const grau = NIVEIS[novo];

    const novas = { ...pericias };
    if (grau === 'destreinado') delete novas[id];
    else novas[id] = grau;
    onAlterarDados({ pericias: novas });
  }

  // Liga/desliga "tem o kit" daquela perícia
  function alternarKit(id) {
    const kits = { ...(dados.kits ?? {}) };
    if (kits[id]) delete kits[id];
    else kits[id] = true;
    onAlterarDados({ kits });
  }

  const filtro = (
    <div className={styles.filtro} role="group" aria-label="Filtrar perícias">
      <button aria-pressed={!soTreinadas} onClick={() => setSoTreinadas(false)}>Todas</button>
      <button aria-pressed={soTreinadas} onClick={() => setSoTreinadas(true)}>Treinadas</button>
    </div>
  );

  return (
    <Painel rotulo="Perícias" acoes={filtro} className={`${styles.painel} ${className}`}>
      <ul className={styles.lista}>
        {lista.map((p) => {
          const nivel = NIVEIS.indexOf(grauDaPericia(dados, p.id));
          // Proteção pesada: −5 nas perícias de carga (Acrobacia, Crime, Furtividade)
          const carga = p.carga ? penalidadeDeCarga(dados) : 0;
          const bonus = bonusPericia(dados, p.id) - carga;
          const comKit = temKit(dados, p.id);

          return (
            <li
              key={p.id}
              className={`${styles.pericia} ${nivel > 0 ? styles.treinada : ''}`}
              title={`Rolar ${p.nome}: ${dadosDoTeste(dados, p.id)}`}
              // Tocar em qualquer lugar da linha rola; os losangos (e o vão entre eles) e a maleta não
              onClick={(e) => { if (!e.target.closest(`button, .${styles.losangos}`)) rolar(pedidoPericia(dados, p.id)); }}
            >
              {/* O dado continua como botão para quem usa teclado */}
              <button
                className={styles.rolar}
                aria-label={`Rolar ${p.nome}`}
                onClick={() => rolar(pedidoPericia(dados, p.id))}
              >
                <IconeD20 />
              </button>

              <span className={styles.nome} title={p.nome}>
                {p.nome}
                {p.somenteTreinada && <sup title="Somente treinada">*</sup>}
                {p.carga && <sup title="Penalidade de carga">+</sup>}
                {p.kit && (
                  <button
                    className={`${styles.kit} ${comKit ? styles.comKit : ''}`}
                    onClick={() => alternarKit(p.id)}
                    title={comKit ? 'Tem o kit' : `Sem kit: −${PENALIDADE_SEM_KIT} no teste (clique se tiver o kit)`}
                    aria-label={`Kit de ${p.nome}`}
                    aria-pressed={comKit}
                  >
                    <IconeKit />
                  </button>
                )}
              </span>

              <span className={styles.dados}>
                {dadosDoAtributo(dados, p.atributo)}
                <small>{siglaDoAtributo(p.atributo)}</small>
              </span>

              <span className={styles.losangos} role="group" aria-label={`Treino em ${p.nome}`}>
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    className={`${styles.losango} ${n <= nivel ? styles.aceso : ''}`}
                    onClick={() => alterarNivel(p.id, n)}
                    title={GRAUS[NIVEIS[n]].nome}
                    aria-label={`${p.nome}: ${GRAUS[NIVEIS[n]].nome}`}
                    aria-pressed={n <= nivel}
                  />
                ))}
              </span>

              <span
                className={`${styles.bonus} ${carga ? styles.penalizado : ''}`}
                title={carga ? `Inclui −${carga} da proteção pesada` : undefined}
              >
                {bonus > 0 ? `+${bonus}` : bonus}
              </span>
            </li>
          );
        })}

        {lista.length === 0 && <li className={styles.vazio}>Nenhuma perícia treinada ainda.</li>}
      </ul>
    </Painel>
  );
}