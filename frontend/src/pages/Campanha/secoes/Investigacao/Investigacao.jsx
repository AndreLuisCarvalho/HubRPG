import { useCallback, useEffect, useState } from 'react';
import Seletor from '../../../../components/Seletor/Seletor';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import styles from './Investigacao.module.scss';

// Um giro de leve em cada papel (sempre o mesmo para a mesma pista)
const giro = (id) => {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 997;
  return ((h % 7) - 3) * 0.7;
};

/**
 * Investigação (todos da campanha): o mural de cortiça, agrupado por missão, com
 *  - as pistas que o mestre marcou como encontradas no modo mesa (papel branco, tachinha vermelha;
 *    só o texto e a cena — perícia, DT e revelação ficam com o mestre);
 *  - as pistas do grupo: notas que qualquer um prende (papel amarelo, com o nome do agente).
 * Atualiza na hora quando o mestre marca uma pista ou alguém prende uma nota.
 */
export default function Investigacao({ campanha }) {
  const [quadro, setQuadro] = useState(null);
  const [doGrupo, setDoGrupo] = useState([]);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const [missaoId, setMissaoId] = useState(null);
  const [enviando, setEnviando] = useState(false);

  const carregar = useCallback(() => {
    api.investigacao(campanha.id).then(setQuadro).catch((e) => setErro(e.message));
    api.pistasDoGrupo(campanha.id).then(setDoGrupo).catch(() => {});
  }, [campanha.id]);

  useEffect(() => { carregar(); }, [carregar]);
  useAoMudar(campanha.id, ['missoes', 'pistas-do-grupo'], carregar, { esperar: false });

  if (erro && !quadro) return <p className="erro">{erro}</p>;
  if (!quadro) return <p className={styles.carregando}>Carregando…</p>;

  async function prender(e) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    setEnviando(true);
    try {
      await api.criarPistaDoGrupo(campanha.id, { texto: t, missaoId });
      setTexto('');
      carregar();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando(false);
    }
  }

  async function apagar(p) {
    if (!window.confirm('Tirar esta nota do mural?')) return;
    try {
      await api.apagarPistaDoGrupo(campanha.id, p.id);
      setDoGrupo((l) => l.filter((x) => x.id !== p.id));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  // As missões do mural (as do mestre) + "Anotações do grupo" (nota sem missão, ou de missão que saiu do mural)
  const nomes = Object.fromEntries(quadro.map((m) => [m.missaoId, m.nome]));
  const grupos = quadro.map((m) => ({ ...m, notas: doGrupo.filter((p) => p.missaoId === m.missaoId) }));
  const soltas = doGrupo.filter((p) => !nomes[p.missaoId]);
  if (soltas.length) grupos.push({ missaoId: 'grupo', nome: 'Anotações do grupo', pistas: [], notas: soltas });

  const doMestre = quadro.reduce((s, m) => s + m.pistas.length, 0);

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Investigação</h1>
        <p>
          {doMestre
            ? `${doMestre} pista${doMestre > 1 ? 's' : ''} encontrada${doMestre > 1 ? 's' : ''} até agora. Ligue os pontos.`
            : 'As pistas que os agentes encontrarem nas missões aparecem aqui.'}
        </p>
      </header>

      {/* Prender uma nota no mural (todos veem) */}
      <form className={styles.prender} onSubmit={prender}>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder="Anote uma pista ou suspeita para o grupo…"
          aria-label="Nova pista do grupo"
          maxLength={300}
        />
        {quadro.length > 0 && (
          <div className={styles.onde}>
            <Seletor
              rotulo="Missão da nota"
              valor={missaoId}
              opcoes={[{ valor: null, rotulo: 'Anotações do grupo' }, ...quadro.map((m) => ({ valor: m.missaoId, rotulo: m.nome }))]}
              onMudar={setMissaoId}
            />
          </div>
        )}
        <button type="submit" disabled={!texto.trim() || enviando}>📌 Prender</button>
      </form>
      {erro && <p className="erro">{erro}</p>}

      {grupos.length === 0 ? (
        <div className={styles.vazio}>
          <span aria-hidden="true">📌</span>
          <p>Nenhuma pista ainda.</p>
        </div>
      ) : (
        <div className={styles.mural}>
          {grupos.map((m) => (
            <section key={m.missaoId} className={styles.missao} aria-label={m.nome}>
              <h2>{m.nome}</h2>
              <ul>
                {m.pistas.map((p) => (
                  <li key={p.id} style={{ '--giro': `${giro(p.id)}deg` }}>
                    <i className={styles.tacha} aria-hidden="true" />
                    <p>{p.texto}</p>
                    {p.cena && <small>{p.cena}</small>}
                  </li>
                ))}
                {m.notas.map((p) => (
                  <li key={`g${p.id}`} className={styles.notaGrupo} data-mestre={p.doMestre || undefined} style={{ '--giro': `${giro(`g${p.id}`)}deg` }}>
                    <i className={styles.tacha} aria-hidden="true" />
                    <p>{p.texto}</p>
                    <small>✎ {p.autor}</small>
                    {p.podeApagar && (
                      <button type="button" className={styles.tirar} onClick={() => apagar(p)} aria-label="Tirar do mural" title="Tirar do mural">✕</button>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      )}
    </section>
  );
}
