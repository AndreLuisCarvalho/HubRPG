import { useCallback, useEffect, useState } from 'react';
import Seletor from '../../../../components/Seletor/Seletor';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import CenasDoMestre from './CenasDoMestre';
import styles from './Investigacao.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

// Um giro de leve em cada papel (sempre o mesmo para a mesma pista)
const giro = (id) => {
  let h = 0;
  for (const c of String(id)) h = (h * 31 + c.charCodeAt(0)) % 997;
  return ((h % 7) - 3) * 0.7;
};

/**
 * Investigação (todos da campanha):
 *  - o mural de cortiça, agrupado por missão, com as pistas que o mestre marcou como encontradas no
 *    modo mesa (papel branco, tachinha vermelha) e as notas que alguém mostrou para a equipe
 *    (papel amarelo, com o nome do agente);
 *  - o painel "Só eu": as notas privadas de quem está vendo (ninguém mais vê, nem o mestre). Cada
 *    uma pode ir para o mural, e a sua do mural pode voltar a ser só sua.
 * Atualiza na hora quando o mestre marca uma pista ou alguém mostra uma nota.
 */
export default function Investigacao({ campanha, onAtualizar }) {
  const [quadro, setQuadro] = useState(null);
  const [notas, setNotas] = useState([]);
  const [erro, setErro] = useState('');
  const [texto, setTexto] = useState('');
  const [missaoId, setMissaoId] = useState(null);
  const [paraEquipe, setParaEquipe] = useState(false);
  const [enviando, setEnviando] = useState(false);
  // Mestre: a coluna da direita tem duas abas, o caderno "Só eu" e as tabelas de cena
  const mestre = campanha.papel === 'mestre';
  const [lateral, setLateral] = useState('cenas');
  const [agentes, setAgentes] = useState([]);

  useEffect(() => {
    if (!mestre) return;
    api.listarFichas(campanha.id, 'jogador').then(setAgentes).catch(() => {});
  }, [mestre, campanha.id]);

  const carregar = useCallback(() => {
    api.investigacao(campanha.id).then(setQuadro).catch((e) => setErro(e.message));
    api.pistasDoGrupo(campanha.id).then(setNotas).catch(() => {});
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
      await api.criarPistaDoGrupo(campanha.id, { texto: t, missaoId, privada: !paraEquipe });
      setTexto('');
      carregar();
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando(false);
    }
  }

  async function trocarVisibilidade(p) {
    setNotas((l) => l.map((x) => (x.id === p.id ? { ...x, privada: !p.privada } : x)));
    try {
      await api.mudarPistaDoGrupo(campanha.id, p.id, { privada: !p.privada });
    } catch (falha) {
      setErro(falha.message);
      carregar();
    }
  }

  async function apagar(p) {
    if (!(await confirmar(p.privada
      ? { titulo: 'Apagar esta nota?', confirmar: 'Apagar', perigo: true }
      : { titulo: 'Tirar do mural?', texto: 'A nota sai do mural da equipe.', confirmar: 'Tirar', perigo: true }))) return;
    try {
      await api.apagarPistaDoGrupo(campanha.id, p.id);
      setNotas((l) => l.filter((x) => x.id !== p.id));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const doMural = notas.filter((p) => !p.privada);
  const minhas = notas.filter((p) => p.privada);

  // As missões do mural (as do mestre) + "Anotações do grupo" (nota sem missão, ou de missão que saiu do mural)
  const nomes = Object.fromEntries(quadro.map((m) => [m.missaoId, m.nome]));
  const grupos = quadro.map((m) => ({ ...m, notas: doMural.filter((p) => p.missaoId === m.missaoId) }));
  const soltas = doMural.filter((p) => !nomes[p.missaoId]);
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

      {/* Anotar: privada por padrão; "Equipe" já prende no mural */}
      <form className={styles.prender} onSubmit={prender}>
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={paraEquipe ? 'Anote uma pista ou suspeita para a equipe…' : 'Anote uma pista ou suspeita só para você…'}
          aria-label="Nova nota"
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
        <div className={styles.quem} role="radiogroup" aria-label="Quem vê a nota">
          <button type="button" role="radio" aria-checked={!paraEquipe} onClick={() => setParaEquipe(false)}>🔒 Só eu</button>
          <button type="button" role="radio" aria-checked={paraEquipe} onClick={() => setParaEquipe(true)}>👥 Equipe</button>
        </div>
        <button type="submit" disabled={!texto.trim() || enviando}>{paraEquipe ? '📌 Prender' : '✎ Guardar'}</button>
      </form>
      {erro && <p className="erro">{erro}</p>}

      <div className={styles.corpo}>
        {grupos.length === 0 ? (
          <div className={styles.vazio}>
            <span aria-hidden="true">📌</span>
            <p>Nenhuma pista no mural ainda.</p>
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
                      {p.minha && (
                        <button type="button" className={styles.guardar} onClick={() => trocarVisibilidade(p)} title="Tirar do mural e guardar só para você">
                          🔒 Guardar só para mim
                        </button>
                      )}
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

        <div className={styles.lateral}>
        {mestre && (
          <div className={styles.abasLateral} role="tablist" aria-label="Painel">
            <button type="button" role="tab" aria-selected={lateral === 'cenas'} onClick={() => setLateral('cenas')}>🎲 Cenas</button>
            <button type="button" role="tab" aria-selected={lateral === 'notas'} onClick={() => setLateral('notas')}>🔒 Só eu <small>{minhas.length}</small></button>
          </div>
        )}
        {mestre && lateral === 'cenas' ? (
          <CenasDoMestre campanha={campanha} onAtualizar={onAtualizar} agentes={agentes} />
        ) : (
        /* Painel "Só eu": o caderno de quem está vendo */
        <aside className={styles.caderno} aria-label="Minhas notas">
          <h2>🔒 Só eu <small>{minhas.length}</small></h2>
          <p className={styles.dicaCaderno}>Ninguém mais vê estas notas, nem o mestre.</p>
          {minhas.length === 0 ? (
            <p className={styles.semNotas}>Nenhuma nota guardada. Escolha “Só eu” ao anotar.</p>
          ) : (
            <ul>
              {minhas.map((p) => (
                <li key={p.id}>
                  <p>{p.texto}</p>
                  <small>{nomes[p.missaoId] ?? 'Anotações do grupo'}</small>
                  <div className={styles.acoesNota}>
                    <button type="button" onClick={() => trocarVisibilidade(p)}>👥 Mostrar para a equipe</button>
                    <button type="button" className={styles.apagarNota} onClick={() => apagar(p)} aria-label="Apagar a nota" title="Apagar">✕</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
        )}
        </div>
      </div>
    </section>
  );
}
