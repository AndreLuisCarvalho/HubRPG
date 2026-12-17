import MapasDaSessao from '../Sessoes/MapasDaSessao';
import { mapasDaSessao } from '../Sessoes/EncerrarMapas';
import { formatarData } from '../Sessoes/agenda';
import styles from './HallSessoes.module.scss';

/**
 * Hall dos Mapas (só o mestre): ao abrir a aba, um cartão por sessão com os mapas ligados a ela
 * (ligar/tirar, encerrar e os relatórios) e "Abrir mapas"; e os atalhos "Todos os mapas" e
 * "Sem sessão". Escolher abre os mapas filtrados por aquela sessão; o nome de um mapa abre só ele.
 */
export default function HallSessoes({ campanhaId, sessoes, mapas, relatorios, agentes, onAbrir, onAbrirMapa, onEditarMapa, onSessao, onRelatorios }) {
  const raizes = mapas.filter((m) => !m.dados.paiId);
  const ligados = new Set(sessoes.flatMap(mapasDaSessao));
  const semSessao = raizes.filter((m) => !ligados.has(m.id));
  // Mais recente primeiro
  const ordenadas = [...sessoes].sort((a, b) => (b.numero ?? 0) - (a.numero ?? 0));

  return (
    <div className={styles.hall}>
      <div className={styles.atalhos}>
        <button type="button" className={styles.atalho} onClick={() => onAbrir('todos')}>
          <b>Todos os mapas</b>
          <small>{raizes.length} {raizes.length === 1 ? 'mapa' : 'mapas'}</small>
        </button>
        <button type="button" className={styles.atalho} onClick={() => onAbrir('sem')} disabled={!semSessao.length}>
          <b>Sem sessão</b>
          <small>{semSessao.length ? `${semSessao.length} ${semSessao.length === 1 ? 'mapa' : 'mapas'}` : 'Todos os mapas estão em alguma sessão'}</small>
        </button>
      </div>

      {ordenadas.length === 0 ? (
        <p className={styles.vazio}>Nenhuma sessão ainda. Crie a primeira na aba Sessões para separar os mapas por sessão.</p>
      ) : (
        <ul className={styles.sessoes}>
          {ordenadas.map((s) => {
            const qtd = mapasDaSessao(s).filter((id) => mapas.some((m) => m.id === id)).length;
            return (
              <li key={s.id} className={styles.cartao}>
                <header>
                  <div>
                    <span className={styles.numero}>Sessão {s.numero}</span>
                    <b>{s.titulo || 'Sem título'}</b>
                    {s.data && <small>{formatarData(s.data)}</small>}
                  </div>
                  <button type="button" className={styles.abrir} onClick={() => onAbrir(String(s.id))} disabled={!qtd} title={qtd ? 'Abrir os mapas desta sessão' : 'Ligue um mapa primeiro'}>
                    Abrir mapas {qtd > 0 && <em>{qtd}</em>}
                  </button>
                </header>
                <MapasDaSessao
                  campanhaId={campanhaId}
                  sessao={s}
                  mestre
                  mapas={raizes}
                  relatorios={relatorios}
                  agentes={agentes}
                  onSessao={onSessao}
                  onRelatorios={onRelatorios}
                  onAbrirMapa={(id) => onAbrirMapa(String(s.id), id)}
                  onEditarMapa={onEditarMapa}
                />
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
