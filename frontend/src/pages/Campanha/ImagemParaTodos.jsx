import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import FotoComClipe from '../../components/EscolherFoto/FotoComClipe';
import { VitrineContexto } from '../../components/EscolherFoto/vitrine';
import { api } from '../../services/api';
import { useAoMudar } from '../../services/tempoReal';
import styles from './ImagemParaTodos.module.scss';

/*
 * Imagem para todos: o mestre amplia a foto de uma ficha e aperta "Mostrar para todos". Ela abre
 * em tela cheia, presa com clipe, na tela de cada um da campanha, até o mestre fechar. O jogador
 * pode fechar só a dele. Quem entra depois (ou recarrega) também vê, enquanto estiver aberta.
 * Na aba do próprio mestre o aviso não volta (é a origem): "mostrar" já abre aqui direto.
 */
export default function ImagemParaTodos({ campanha, children }) {
  const mestre = campanha.papel === 'mestre';
  const [vitrine, setVitrine] = useState(null);   // { fichaId, nome, imagem }
  const dialogo = useRef(null);

  const buscar = useCallback(() => {
    api.vitrine(campanha.id)
      .then((v) => setVitrine(v.imagem ? v : null))
      .catch(() => {});
  }, [campanha.id]);

  useEffect(buscar, [buscar]);

  useAoMudar(campanha.id, ['vitrine'], (eventos) => {
    const ultimo = eventos[eventos.length - 1];
    if (ultimo?.acao === 'fechar') setVitrine(null);
    else buscar();
  }, { esperar: false });

  // <dialog> no topo de tudo (até de outra janela aberta, como a da foto ampliada)
  useEffect(() => {
    const d = dialogo.current;
    if (!d) return;
    if (vitrine && !d.open) d.showModal();
    if (!vitrine && d.open) d.close();
  }, [vitrine]);

  const valor = useMemo(() => ({
    mestre,
    mostrar: ({ id, nome, imagem }) => {
      setVitrine({ fichaId: id, nome, imagem });
      api.mostrarParaTodos(campanha.id, id).catch(() => {});
    },
    // A imagem de um pino do mapa (já guardada no servidor): o servidor devolve o link na busca
    mostrarPino: async (mapaId, pinoId) => {
      await api.mostrarPinoParaTodos(campanha.id, mapaId, pinoId);
      buscar();
    },
  }), [mestre, campanha.id, buscar]);

  function fechar() {
    if (mestre && vitrine) api.mostrarParaTodos(campanha.id, null).catch(() => {});
    setVitrine(null);
  }

  return (
    <VitrineContexto.Provider value={valor}>
      {children}
      <dialog
        ref={dialogo}
        className={styles.vitrine}
        onCancel={(e) => { e.preventDefault(); fechar(); }}
        onClick={(e) => { if (e.target === dialogo.current) fechar(); }}
        aria-label={vitrine ? `Foto de ${vitrine.nome}` : undefined}
      >
        {vitrine && (
          <div className={styles.palco}>
            <small className={styles.quem}>{mestre ? 'Mostrando para todos' : 'O mestre está mostrando'}</small>
            <FotoComClipe imagem={vitrine.imagem} nome={vitrine.nome} paisagem={Boolean(vitrine.pino)} />
            <button type="button" className={styles.fechar} onClick={fechar}>
              {mestre ? 'Fechar para todos' : 'Fechar'}
            </button>
          </div>
        )}
      </dialog>
    </VitrineContexto.Provider>
  );
}
