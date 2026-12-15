import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import { avisar } from '../../pwa/pwa';
import styles from './SessaoComecou.module.scss';

/**
 * Jogadores: quando o mestre inicia uma sessão, aparece a faixa "A Sessão N começou" no topo da campanha
 * (e, com o app em segundo plano, o aviso do sistema). Não aparece para a que já estava ao vivo quando a
 * página abriu; some ao tocar ou quando o mestre encerra.
 */
export default function SessaoComecou({ campanha, endereco }) {
  const [sessao, setSessao] = useState(null);   // { id, numero, titulo }
  const vivas = useRef(null);                    // ids ao vivo da última vez que olhamos

  async function olhar() {
    const lista = await api.listarSessoes(campanha.id);
    const agora = lista.filter((s) => s.ao_vivo);
    const antes = vivas.current;
    vivas.current = agora.map((s) => s.id);
    if (!antes) return;   // primeira olhada: só anota
    const nova = agora.find((s) => !antes.includes(s.id));
    if (nova) {
      setSessao({ id: nova.id, numero: nova.numero, titulo: nova.titulo });
      navigator.vibrate?.([200, 100, 200]);
      avisar(`A Sessão ${nova.numero} começou`, nova.titulo || campanha.nome, `/campanha/${endereco}/sessoes`, `sessao-${nova.id}`);
    }
    // Encerrada: a faixa não faz mais sentido
    setSessao((atual) => (atual && agora.some((s) => s.id === atual.id) ? atual : null));
  }

  useEffect(() => { olhar().catch(() => {}); }, [campanha.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useAoMudar(campanha.id, ['sessoes'], () => { olhar().catch(() => {}); }, { esperar: false });

  if (!sessao) return null;
  return (
    <div className={styles.faixa} role="status">
      <span className={styles.ponto} aria-hidden="true" />
      <span>
        <b>A Sessão {sessao.numero} começou</b>
        {sessao.titulo && <small> · {sessao.titulo}</small>}
      </span>
      <Link to={`/campanha/${endereco}/sessoes`} onClick={() => setSessao(null)}>Ver sessão</Link>
      <button type="button" onClick={() => setSessao(null)} aria-label="Fechar o aviso">✕</button>
    </div>
  );
}
