import { CLASSES, LIVROS } from '../../../modelo';
import { dadosDaTrilha, ehSobrevivente, habilidadesDaTrilha, rotuloDoNivel } from '../../../regras';
import { trilhasDaClasse } from '../../../trilhas';
import InventoParanormal from './InventoParanormal';
import Poderes from './Poderes';
import { HabilidadesDoSobrevivente, PassadoDeSobrevivente } from './Sobrevivente';
import styles from './Habilidades.module.scss';

// Etiqueta do livro extra (ex.: "SaH" = Sobrevivendo ao Horror)
const Selo = ({ livro }) => <small className={styles.selo} title={LIVROS[livro].nome}>{LIVROS[livro].sigla}</small>;

// Aba Habilidades: a trilha escolhida e as 4 habilidades dela por NEX, e embaixo os poderes.
// As já liberadas aparecem acesas; as próximas, apagadas com o NEX em que chegam.
// Sobrevivente: as habilidades de classe por estágio vêm antes, e não tem poderes.
export default function Habilidades({ dados, onAlterarDados, mestre = false }) {
  const trilha = dadosDaTrilha(dados);
  const classe = CLASSES[dados.classe]?.nome ?? 'sua classe';
  const sobrevivente = ehSobrevivente(dados);

  return (
    <div className={styles.habilidades}>
      {sobrevivente && <HabilidadesDoSobrevivente dados={dados} onAlterarDados={onAlterarDados} mestre={mestre} />}
      {dados.exSobrevivente && !sobrevivente && <PassadoDeSobrevivente ex={dados.exSobrevivente} />}
      {dados.origem === 'inventorParanormal' && <InventoParanormal dados={dados} onAlterarDados={onAlterarDados} />}

      {trilha ? (
        <>
          <header className={styles.cabecalho}>
            <span className={styles.sobre}>Trilha de {classe}</span>
            <h3>{trilha.nome}{LIVROS[trilha.livro] && <Selo livro={trilha.livro} />}</h3>
            <p>{trilha.descricao}</p>
          </header>

          <ol className={styles.lista}>
            {habilidadesDaTrilha(dados).map((hab) => (
              <li key={hab.nome} className={hab.liberada ? styles.liberada : styles.bloqueada}>
                <span className={styles.nex}>{rotuloDoNivel(trilha, hab.nex)}</span>
                <div>
                  <b>{hab.nome}</b>
                  {hab.efeitos && hab.liberada && <small className={styles.automatico}>já aplicado na ficha</small>}
                  <p>{hab.texto}</p>
                </div>
              </li>
            ))}
          </ol>
        </>
      ) : (
        // Sem trilha (fichas antigas): mostra as opções da classe para escolher uma única vez
        <>
          <p className={styles.dica}>Escolha a trilha de {classe}. Depois de escolhida, ela não muda.</p>
          <ul className={styles.opcoes}>
            {trilhasDaClasse(dados.classe).map((t) => (
              <li key={t.id}>
                <button type="button" onClick={() => onAlterarDados({ trilha: t.id })}>
                  <b>{t.nome}{LIVROS[t.livro] && <Selo livro={t.livro} />}</b>
                  <span>{t.descricao}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      {!sobrevivente && <Poderes dados={dados} onAlterarDados={onAlterarDados} />}
    </div>
  );
}
