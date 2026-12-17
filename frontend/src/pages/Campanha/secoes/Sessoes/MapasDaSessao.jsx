import { useEffect, useState } from 'react';
import Modal from '../../../../components/Modal/Modal';
import Seletor from '../../../../components/Seletor/Seletor';
import { api } from '../../../../services/api';
import { TIPOS_PINO } from '../Mapas/regrasMapa';
import EncerrarMapas, { mapasDaSessao } from './EncerrarMapas';
import styles from './MapasDaSessao.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

/**
 * Bloco "Mapas" no cartão de uma sessão:
 *  - mestre: os mapas ligados à sessão (ligar/desligar) e "Encerrar mapas";
 *  - todos: os relatórios de mapa guardados nesta sessão (miniatura; tocar abre o relatório).
 */
export default function MapasDaSessao({ campanhaId, sessao, mestre, mapas, relatorios, agentes, onSessao, onRelatorios, onAbrirMapa, onEditarMapa }) {
  const [encerrando, setEncerrando] = useState(false);
  const [aberto, setAberto] = useState(null);   // relatório aberto
  const ligados = mapasDaSessao(sessao);
  const mapasLigados = ligados.map((id) => mapas.find((m) => m.id === id)).filter(Boolean);
  const livres = mapas.filter((m) => !ligados.includes(m.id));
  const daSessao = relatorios.filter((r) => r.sessao_id === sessao.id);

  if (!mestre && !daSessao.length) return null;

  const salvarLigados = (ids) => api.atualizarSessao(sessao.id, { mapas: JSON.stringify(ids) }).then(onSessao).catch(() => {});

  async function apagarRelatorio(r) {
    if (!(await confirmar({ titulo: 'Apagar o relatório?', texto: `O relatório do mapa “${r.nome}” será apagado.`, confirmar: 'Apagar', perigo: true }))) return;
    await api.apagarRelatorioMapa(campanhaId, r.id).catch(() => {});
    setAberto(null);
    onRelatorios?.();
  }

  return (
    <div className={styles.bloco}>
      <span className={styles.titulo}>Mapas</span>

      {mestre && (
        <div className={styles.ligados}>
          {mapasLigados.map((m) => (
            <span key={m.id} className={styles.chip}>
              {/* Nos Mapas, o nome abre só este mapa (sem passar pelo grupo da sessão) */}
              {onAbrirMapa
                ? <button type="button" className={styles.abrirMapa} onClick={() => onAbrirMapa(m.id)} title={`Abrir só o mapa ${m.nome}`}>{m.nome}</button>
                : m.nome}
              {onEditarMapa && (
                <button type="button" className={styles.editarMapa} onClick={() => onEditarMapa(m.id)} aria-label={`Editar o mapa ${m.nome}`} title="Editar mapa">
                  <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 20h9" /><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4z" /></svg>
                </button>
              )}
              <button type="button" onClick={() => salvarLigados(ligados.filter((id) => id !== m.id))} aria-label={`Tirar ${m.nome} da sessão`} title="Tirar da sessão">✕</button>
            </span>
          ))}
          {livres.length > 0 && (
            <span className={styles.ligar}>
              <Seletor
                rotulo="Ligar um mapa a esta sessão"
                valor={null}
                placeholder="+ Ligar mapa"
                opcoes={livres.map((m) => ({ valor: m.id, rotulo: m.nome }))}
                onMudar={(id) => id && salvarLigados([...ligados, id])}
              />
            </span>
          )}
          {mapasLigados.length > 0 && (
            <button type="button" className={styles.encerrarBotao} onClick={() => setEncerrando(true)}>Encerrar mapas</button>
          )}
          {!mapasLigados.length && !livres.length && <small className={styles.vazio}>Nenhum mapa na campanha.</small>}
        </div>
      )}

      {daSessao.length > 0 && (
        <ul className={styles.relatorios}>
          {daSessao.map((r) => (
            <li key={r.id}>
              <button type="button" onClick={() => setAberto(r)}>
                <Miniatura campanhaId={campanhaId} relatorio={r} />
                <b>{r.nome}</b>
                <small>{resumo(r.dados)}</small>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Modal aberto={encerrando} onFechar={() => setEncerrando(false)} sobretitulo={`Sessão ${sessao.numero}`} titulo="Encerrar mapas" largura="620px">
        {encerrando && (
          <EncerrarMapas
            campanhaId={campanhaId}
            sessao={sessao}
            mapas={mapas}
            agentes={agentes}
            onCancelar={() => setEncerrando(false)}
            onFeito={(salva) => { setEncerrando(false); onSessao?.(salva); onRelatorios?.(); }}
          />
        )}
      </Modal>

      <Modal aberto={Boolean(aberto)} onFechar={() => setAberto(null)} sobretitulo={`Sessão ${sessao.numero} · mapa`} titulo={aberto?.nome} largura="900px">
        {aberto && <RelatorioDoMapa campanhaId={campanhaId} relatorio={aberto} mestre={mestre} onApagar={() => apagarRelatorio(aberto)} />}
      </Modal>
    </div>
  );
}

// "4 pinos · 2 post-its · 3 agentes"
function resumo(d = {}) {
  const partes = [
    [d.pinos?.length, 'pino', 'pinos'],
    [d.notas?.length, 'post-it', 'post-its'],
    [d.agentes?.length, 'agente', 'agentes'],
  ].filter(([n]) => n).map(([n, um, varios]) => `${n} ${n === 1 ? um : varios}`);
  return partes.join(' · ') || 'Sem marcações';
}

// A miniatura vem à parte (a lista é leve): carrega quando aparece
const cacheMiniaturas = new Map();
function Miniatura({ campanhaId, relatorio, grande = false }) {
  const [src, setSrc] = useState(() => cacheMiniaturas.get(relatorio.id) ?? null);
  useEffect(() => {
    if (src) return undefined;
    const vivo = { ok: true };
    api.miniaturaRelatorioMapa(campanhaId, relatorio.id)
      .then((r) => { cacheMiniaturas.set(relatorio.id, r.miniatura); if (vivo.ok) setSrc(r.miniatura); })
      .catch(() => {});
    return () => { vivo.ok = false; };
  }, [campanhaId, relatorio.id, src]);
  return (
    <span className={grande ? styles.miniaturaGrande : styles.miniatura}>
      {src ? <img src={src} alt={`Como o mapa ${relatorio.nome} terminou`} /> : <i>Carregando…</i>}
    </span>
  );
}

function RelatorioDoMapa({ campanhaId, relatorio, mestre, onApagar }) {
  const d = relatorio.dados ?? {};
  return (
    <div className={styles.relatorio}>
      <Miniatura campanhaId={campanhaId} relatorio={relatorio} grande />
      <div className={styles.legenda}>
        {d.pinos?.length > 0 && (
          <section>
            <h4>Pinos</h4>
            <ol>
              {d.pinos.map((p) => (
                <li key={p.n} style={{ '--cor-pino': (TIPOS_PINO[p.tipo] ?? TIPOS_PINO.lugar).cor }}>
                  <i>{p.n}</i>
                  <span>
                    <b>{p.nome || 'Sem nome'}</b>{p.oculto && <em> (oculto)</em>}
                    {p.descricao && <small>{p.descricao}</small>}
                  </span>
                </li>
              ))}
            </ol>
          </section>
        )}
        {d.notas?.length > 0 && (
          <section>
            <h4>Post-its</h4>
            <ul>{d.notas.map((n, i) => <li key={i}>{n.texto || '—'}{n.oculta && <em> (oculto)</em>}</li>)}</ul>
          </section>
        )}
        {(d.regioes?.length > 0 || d.rotas?.length > 0) && (
          <section>
            <h4>Cômodos e rotas</h4>
            <ul>
              {(d.regioes ?? []).map((r, i) => <li key={`c${i}`}>Cômodo: {r.nome || 'sem nome'}{r.oculta && <em> (oculto)</em>}</li>)}
              {(d.rotas ?? []).map((r, i) => <li key={`r${i}`}>Rota: {r.nome || 'sem nome'}{r.oculta && <em> (oculta)</em>}</li>)}
            </ul>
          </section>
        )}
        {d.agentes?.length > 0 && (
          <section>
            <h4>Agentes no mapa</h4>
            <p>{d.agentes.join(', ')}</p>
          </section>
        )}
        {mestre && <button type="button" className={styles.apagar} onClick={onApagar}>Apagar este relatório</button>}
      </div>
    </div>
  );
}
