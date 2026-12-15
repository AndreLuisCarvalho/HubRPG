import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import { avisar } from '../../pwa/pwa';
import styles from './ConvocacaoDeCombate.module.scss';

/**
 * Alerta dos jogadores: quando o mestre começa um combate, aparece "VOCÊ ESTÁ SENDO CONVOCADO" com o
 * botão "Entrar na arena", em qualquer aba da campanha. Não aparece para quem já está na arena, nem
 * para combates que já estavam em andamento quando a página abriu.
 */
export default function ConvocacaoDeCombate({ campanha, endereco, naArena }) {
  const navigate = useNavigate();
  const [convocacao, setConvocacao] = useState(null);   // { id, nome }
  const estados = useRef(null);                          // id do combate → estado, da última vez que olhamos
  const naArenaRef = useRef(naArena);
  naArenaRef.current = naArena;

  async function olhar() {
    const lista = await api.listarCombates(campanha.id);
    const antes = estados.current;
    estados.current = Object.fromEntries(lista.map((c) => [c.id, c.dados.estado]));
    if (!antes) return;   // primeira olhada: só anota como as coisas estão
    const comecou = lista.find((c) => c.dados.estado === 'andamento' && antes[c.id] !== 'andamento');
    if (comecou && !naArenaRef.current) {
      setConvocacao({ id: comecou.id, nome: comecou.nome });
      navigator.vibrate?.([250, 120, 250]);
      avisar('Você está sendo convocado', comecou.nome || 'O combate começou', `/campanha/${endereco}/combate`, `combate-${comecou.id}`);
    }
    // O combate que convocou acabou (ou foi apagado): o alerta não faz mais sentido
    setConvocacao((atual) => (atual && lista.find((c) => c.id === atual.id)?.dados.estado === 'andamento' ? atual : null));
  }

  useEffect(() => { olhar().catch(() => {}); }, [campanha.id]);   // eslint-disable-line react-hooks/exhaustive-deps
  useAoMudar(campanha.id, ['combates'], () => { olhar().catch(() => {}); }, { esperar: false });

  // Entrou na arena por conta própria: some
  useEffect(() => { if (naArena) setConvocacao(null); }, [naArena]);

  if (!convocacao) return null;

  function entrar() {
    setConvocacao(null);
    navigate(`/campanha/${endereco}/combate`);
  }

  return (
    <div className={styles.fundo} role="alertdialog" aria-modal="true" aria-labelledby="convocacao-titulo">
      <div className={styles.caixa}>
        <svg className={styles.sirene} viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 3v2M4.5 6.5 6 8M19.5 6.5 18 8M7 18v-5a5 5 0 0 1 10 0v5M5 18h14v3H5z" />
        </svg>
        <span className={styles.sobre}>Combate iniciado</span>
        <h2 id="convocacao-titulo">VOCÊ ESTÁ SENDO CONVOCADO</h2>
        {convocacao.nome && <p>{convocacao.nome}</p>}
        <button type="button" className={styles.entrar} onClick={entrar} autoFocus>Entrar na arena</button>
        <button type="button" className={styles.depois} onClick={() => setConvocacao(null)}>Agora não</button>
      </div>
    </div>
  );
}
