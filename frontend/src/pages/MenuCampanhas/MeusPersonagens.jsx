import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useConta } from '../../conta/conta';
import { obterSistema } from '../../sistemas';
import { confirmar } from '../../components/Confirmar/Confirmar';
import NovaFicha from '../Campanha/secoes/ListaFichas/NovaFicha/NovaFicha';
import styles from './MeusPersonagens.module.scss';

const LIMITE = 3;   // o servidor confere o mesmo

/** Os agentes que a conta guarda fora de campanha: criar, abrir a ficha e apagar */
export default function MeusPersonagens({ criando, onCriando }) {
  const [lista, setLista] = useState(null);
  const [erro, setErro] = useState('');
  const navigate = useNavigate();
  const { usuario } = useConta();
  const sistema = obterSistema('ordem-paranormal');

  useEffect(() => {
    api.meusPersonagens().then(setLista).catch((e) => setErro(e.message));
  }, []);

  async function criar({ nome, imagem, opcoes }) {
    try {
      const novo = await api.criarPersonagem({ nome, imagem, dados: sistema.fichaInicial(opcoes) });
      navigate(`/personagem/${novo.id}`);
    } catch (e) {
      onCriando(false);
      setErro(e.message);
    }
  }

  async function apagar(p) {
    const sim = await confirmar({ titulo: `Apagar ${p.nome}?`, texto: 'A ficha some de vez.', confirmar: 'Apagar', perigo: true });
    if (!sim) return;
    try {
      await api.excluirPersonagem(p.id);
      setLista((atual) => atual.filter((x) => x.id !== p.id));
      setErro('');
    } catch (e) {
      setErro(e.message);
    }
  }

  // Só os livres contam no limite (quem está numa campanha abre a ficha de lá)
  const livres = lista?.filter((p) => !p.campanha).length;
  const abrir = ({ id, campanha: c }) => navigate(c ? `/campanha/${c.endereco}/fichas/${c.fichaId}` : `/personagem/${id}`);

  return (
    <section className={styles.bloco} data-personagens>
      <header className={styles.topo}>
        <h2>Meus personagens</h2>
        {lista && <span>{livres} de {LIMITE}</span>}
      </header>

      {erro && <p className="erro">{erro}</p>}

      {lista?.map((p) => (
        <div key={p.id} className={styles.linha}>
          <button type="button" className={`${styles.abrir} ${p.campanha ? styles.emCampanha : ''}`}
            style={p.campanha && { '--cor': p.campanha.cor }} onClick={() => abrir(p)}>
            <span className={styles.retrato}>{p.imagem ? <img src={p.imagem} alt="" /> : p.nome.charAt(0)}</span>
            <span className={styles.nome}>
              <b>{p.nome}</b>
              <small>{[sistema.classes.find((c) => c.id === p.dados.classe)?.nome, p.campanha?.nome].filter(Boolean).join(' · ')}</small>
            </span>
          </button>
          {!p.campanha && (
            <button type="button" className={styles.apagar} onClick={() => apagar(p)} title={`Apagar ${p.nome}`} aria-label={`Apagar ${p.nome}`}>✕</button>
          )}
        </div>
      ))}

      {lista && livres < LIMITE && (
        <button type="button" className={styles.novo} onClick={() => onCriando(true)}>+ Novo personagem</button>
      )}

      {criando && (
        <NovaFicha aberto onFechar={() => onCriando(false)} onCriar={criar} sistema={sistema} tipo="jogador" jogadorInicial={usuario.nome} />
      )}
    </section>
  );
}
