import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import { avisar } from '../../pwa/pwa';
import styles from './ConviteDeAgente.module.scss';

/**
 * Na tela do jogador: o mestre quer entregar um agente a ele. Fica na tela até aceitar ou recusar
 * (ao aceitar, a ficha passa a ser dele de vez e abre).
 */
export default function ConviteDeAgente({ campanha }) {
  const [convites, setConvites] = useState([]);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const navigate = useNavigate();
  const jogador = campanha.papel === 'jogador';

  const carregar = useCallback(() => {
    if (!jogador) return;
    api.convitesDeAgente(campanha.id)
      .then((novos) => {
        setConvites((antes) => {
          for (const c of novos) {
            if (!antes.some((a) => a.id === c.id)) avisar('O mestre quer te entregar um agente', c.nome, `/campanha/${campanha.endereco}`, `convite-${c.id}`);
          }
          return novos;
        });
      })
      .catch(() => {});
  }, [campanha.id, campanha.endereco, jogador]);

  useEffect(carregar, [carregar]);
  useAoMudar(campanha.id, ['fichas'], carregar, { esperar: false });

  async function decidir(convite, aceitar) {
    setOcupado(true);
    setErro('');
    try {
      if (aceitar) {
        await api.aceitarConvite(convite.id);
        setConvites((lista) => lista.filter((c) => c.id !== convite.id));
        navigate(`/campanha/${campanha.endereco}/fichas/${convite.id}`);
      } else {
        await api.recusarConvite(convite.id);
        setConvites((lista) => lista.filter((c) => c.id !== convite.id));
      }
    } catch (e) {
      setErro(e.message);
      carregar();
    }
    setOcupado(false);
  }

  if (!convites.length) return null;
  const convite = convites[0];
  return (
    <div className={styles.fundo} role="dialog" aria-modal="true" aria-label="Convite para ficar com um agente">
      <div className={styles.caixa}>
        <span className={styles.selo}>Convite do mestre</span>
        {convite.imagem ? <img className={styles.retrato} src={convite.imagem} alt="" /> : <span className={styles.retrato}>{convite.nome.charAt(0)}</span>}
        <h2>{convite.nome}</h2>
        <p>O mestre quer te entregar este agente. Se aceitar, a ficha passa a ser sua de vez.</p>
        {erro && <p className="erro">{erro}</p>}
        <div className={styles.botoes}>
          <button type="button" className={styles.aceitar} disabled={ocupado} onClick={() => decidir(convite, true)}>Aceitar agente</button>
          <button type="button" disabled={ocupado} onClick={() => decidir(convite, false)}>Agora não</button>
        </div>
        {convites.length > 1 && <small>Mais {convites.length - 1} convite(s) depois deste.</small>}
      </div>
    </div>
  );
}
