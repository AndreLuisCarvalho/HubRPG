import { useState } from 'react';
import { LIVROS, PERICIAS } from '../../../modelo';
import { poderesDaClasse, TIPOS_DE_PODER } from '../../../poderes';
import { adicionarPoder, cumprePreRequisito, poderesEscolhidos, removerPoder } from '../../../regras';
import styles from './Habilidades.module.scss';

const nomeDaPericia = (id) => PERICIAS.find((p) => p.id === id)?.nome ?? id;

// O que o poder já fez sozinho na ficha (aparece embaixo do nome)
function automatico(poder) {
  if (poder.treinou) return `treinou ${nomeDaPericia(poder.treina)}`;
  if (poder.bonus) return `+2 em ${nomeDaPericia(poder.treina)}`;
  return poder.efeitos ? 'já aplicado na ficha' : '';
}

// Pré-requisito com ✓ (cumpre), ! (não cumpre) ou nada (a ficha não sabe conferir)
function PreRequisito({ dados, poder }) {
  if (!poder.pre) return null;
  const cumpre = cumprePreRequisito(dados, poder);
  const classe = cumpre === true ? styles.cumpre : cumpre === false ? styles.naoCumpre : '';
  return (
    <small className={`${styles.pre} ${classe}`} title={cumpre === false ? 'A ficha ainda não cumpre este pré-requisito' : undefined}>
      {cumpre === true ? '✓ ' : cumpre === false ? '! ' : ''}{poder.pre}
    </small>
  );
}

const Selo = ({ livro }) => (LIVROS[livro]
  ? <small className={styles.selo} title={LIVROS[livro].nome}>{LIVROS[livro].sigla}</small>
  : null);

/*
 * Poderes da ficha: os escolhidos (com botão de tirar) e o catálogo para escolher mais,
 * filtrado pela classe (os dela + os gerais). O pré-requisito só avisa, não trava: o mestre decide.
 */
export default function Poderes({ dados, onAlterarDados }) {
  const [abrindo, setAbrindo] = useState(false);
  const [filtro, setFiltro] = useState('todos');
  const escolhidos = poderesEscolhidos(dados);
  const jaTem = new Set(escolhidos.map((p) => p.id));
  // Foco em Perícia pode ser escolhido mais de uma vez; os outros, uma só
  const catalogo = poderesDaClasse(dados.classe)
    .filter((p) => p.id === 'focoEmPericia' || !jaTem.has(p.id))
    .filter((p) => filtro === 'todos' || (filtro === 'geral' ? p.tipo === 'geral' : p.tipo !== 'geral'));

  const escolher = (id) => {
    onAlterarDados(adicionarPoder(dados, id));
    setAbrindo(false);
  };

  return (
    <section className={styles.poderes}>
      <header className={styles.tituloPoderes}>
        <h3>Poderes</h3>
        <button type="button" onClick={() => setAbrindo((a) => !a)} aria-expanded={abrindo}>
          {abrindo ? 'Fechar' : '+ Poder'}
        </button>
      </header>

      {abrindo && (
        <div className={styles.catalogo}>
          <div className={styles.filtros} role="group" aria-label="Filtrar poderes">
            {[['todos', 'Todos'], ['classe', TIPOS_DE_PODER[dados.classe] ?? 'Classe'], ['geral', 'Gerais']].map(([id, rotulo]) => (
              <button key={id} type="button" className={filtro === id ? styles.ativo : ''} onClick={() => setFiltro(id)}>
                {rotulo}
              </button>
            ))}
          </div>
          <ul className={styles.listaPoderes}>
            {catalogo.map((poder) => (
              <li key={poder.id}>
                <button type="button" className={styles.opcaoPoder} onClick={() => escolher(poder.id)}>
                  <span className={styles.nomePoder}>
                    <b>{poder.nome}</b>
                    <small className={styles.tipo}>{TIPOS_DE_PODER[poder.tipo]}</small>
                    <Selo livro={poder.livro} />
                  </span>
                  <PreRequisito dados={dados} poder={poder} />
                  <p>{poder.texto}</p>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {escolhidos.length === 0 && !abrindo ? (
        <p className={styles.vazio}>Nenhum poder ainda. Toque em "+ Poder" para escolher.</p>
      ) : (
        <ul className={styles.listaPoderes}>
          {escolhidos.map((poder, i) => (
            <li key={`${poder.id}-${i}`} className={styles.poderEscolhido}>
              <div>
                <span className={styles.nomePoder}>
                  <b>{poder.nome}</b>
                  <small className={styles.tipo}>{TIPOS_DE_PODER[poder.tipo]}</small>
                  <Selo livro={poder.livro} />
                  {automatico(poder) && <small className={styles.automatico}>{automatico(poder)}</small>}
                </span>
                <PreRequisito dados={dados} poder={poder} />
                <p>{poder.texto}</p>
              </div>
              <button
                type="button"
                className={styles.tirar}
                aria-label={`Tirar o poder ${poder.nome}`}
                onClick={() => onAlterarDados(removerPoder(dados, i))}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
