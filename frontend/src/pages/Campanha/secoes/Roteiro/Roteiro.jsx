import { useEffect, useRef, useState } from 'react';
import { Navigate, useSearchParams } from 'react-router-dom';
import { api } from '../../../../services/api';
import { dadosCompletos } from './missao';
import ModoMesa from './ModoMesa';
import TextoDaMissao from './TextoDaMissao';
import QuadroDaMissao from './QuadroDaMissao';
import { sortear } from './ideias';
import styles from './Roteiro.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

/**
 * Roteiro (só o mestre): as missões da campanha montadas passo a passo — gancho, cenas, pistas,
 * NPCs, confronto e clímax —, com o que ainda falta para estarem prontas para jogar.
 * Uma missão pode durar várias sessões.
 */
export default function Roteiro({ campanha }) {
  const mestre = campanha.papel === 'mestre';
  const [missoes, setMissoes] = useState(null);
  const [apoio, setApoio] = useState({ fichas: [], mapas: [], sessoes: [], itens: [], puzzles: [] });
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useSearchParams();
  const [nova, setNova] = useState('');

  useEffect(() => {
    if (!mestre) return undefined;
    const efeito = { ativo: true };
    Promise.all([
      api.listarMissoes(campanha.id),
      api.listarFichas(campanha.id),
      api.listarMapas(campanha.id).catch(() => []),
      api.listarSessoes(campanha.id).catch(() => []),
      api.listarItens(campanha.id).catch(() => []),
      api.listarPuzzles(campanha.id).catch(() => []),
    ])
      .then(([m, fichas, mapas, sessoes, itens, puzzles]) => {
        if (!efeito.ativo) return;
        setMissoes(m);
        setApoio({ fichas, mapas, sessoes, itens, puzzles });
      })
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [campanha.id, mestre]);

  if (!mestre) return <Navigate to=".." replace />;
  if (erro && !missoes) return <p className="erro">{erro}</p>;
  if (!missoes) return <p className={styles.carregando}>Carregando…</p>;

  // Sem missão escolhida na URL, abre a primeira (as missões ficam em abas no topo)
  const aberta = missoes.find((m) => m.id === Number(busca.get('missao'))) ?? missoes[0] ?? null;
  const abrir = (id) => setBusca(id ? { missao: String(id) } : {}, { replace: true });

  async function criar(e) {
    e.preventDefault();
    const nome = nova.trim();
    if (!nome) return;
    try {
      const m = await api.criarMissao(campanha.id, { nome, dados: dadosCompletos() });
      setMissoes((l) => [...l, m]);
      setNova('');
      abrir(m.id);
    } catch (falha) {
      setErro(falha.message);
    }
  }

  async function excluir(m) {
    if (!(await confirmar({ titulo: 'Apagar a missão?', texto: `O roteiro de “${m.nome}” some. Os combates montados continuam na tela Combate.`, confirmar: 'Apagar', perigo: true }))) return;
    await api.excluirMissao(m.id);
    setMissoes((l) => l.filter((x) => x.id !== m.id));
    if (aberta?.id === m.id) abrir(null);
  }

  const trocar = (atualizada) => setMissoes((l) => l.map((m) => (m.id === atualizada.id ? atualizada : m)));

  // Modo mesa: a missão em tela cheia para jogar (sem a lista)
  if (aberta && busca.get('mesa') !== null) {
    return (
      <section className={styles.paginaMesa}>
        {erro && <p className="erro">{erro}</p>}
        <ModoMesa
          key={aberta.id}
          campanhaId={campanha.id}
          missao={aberta}
          fichas={apoio.fichas}
          onSessaoCriada={(s) => setApoio((a) => ({ ...a, sessoes: [...a.sessoes, s] }))}
          onSalva={trocar}
          onSair={() => setBusca({ missao: String(aberta.id) }, { replace: true })}
          onErro={setErro}
        />
      </section>
    );
  }

  return (
    <section className={styles.pagina}>
      {/* Barra do topo: título, as missões em abas e o campo para criar uma nova */}
      <header className={styles.topo}>
        <h1 title="Só você (o mestre) vê esta página">Roteiro</h1>
        <div className={styles.lista}>
          {missoes.length > 0 && (
            <div className={styles.abas} role="tablist" aria-label="Missões">
              {missoes.map((m) => (
                <button key={m.id} type="button" role="tab" aria-selected={aberta?.id === m.id} title={m.nome} onClick={() => abrir(m.id)}>
                  {m.nome}
                </button>
              ))}
            </div>
          )}
          <form className={styles.nova} onSubmit={criar}>
            <input value={nova} onChange={(e) => setNova(e.target.value)} placeholder={missoes.length ? 'Nova missão' : 'Nome da primeira missão'} maxLength={80} aria-label="Nome da nova missão" />
            <button type="submit" disabled={!nova.trim()}>+ Missão</button>
          </form>
        </div>
      </header>

      {erro && <p className="erro">{erro}</p>}

      <div className={styles.grade} data-aberta={aberta ? true : undefined}>
        {/* ---------- A missão aberta ---------- */}
        {aberta ? (
          <EditorDaMissao
            key={aberta.id}
            campanha={campanha}
            missao={aberta}
            apoio={apoio}
            onSalva={trocar}
            onJogar={() => setBusca({ missao: String(aberta.id), mesa: '1' }, { replace: true })}
            onExcluir={() => excluir(aberta)}
            onErro={setErro}
          />
        ) : (
          <div className={styles.semMissao}>
            <p>Nenhuma missão ainda. Dê um nome ali em cima para começar.</p>
          </div>
        )}
      </div>
    </section>
  );
}

/* ====================================================================== */

function EditorDaMissao({ campanha, missao, apoio, onSalva, onJogar, onExcluir, onErro }) {
  const [nome, setNome] = useState(missao.nome);
  const [d, setD] = useState(() => dadosCompletos(missao.dados));
  const temporizador = useRef(null);
  const pendente = useRef(null);

  // Salva 600ms depois da última mudança (e ao sair da missão)
  function agendar(novoNome, novosDados) {
    pendente.current = { nome: novoNome, dados: novosDados };
    clearTimeout(temporizador.current);
    temporizador.current = setTimeout(gravar, 600);
  }
  function gravar() {
    const p = pendente.current;
    if (!p) return;
    pendente.current = null;
    api.atualizarMissao(missao.id, { nome: p.nome.trim() || missao.nome, dados: p.dados })
      .then(onSalva)
      .catch((e) => onErro(`Não foi possível salvar: ${e.message}`));
  }
  useEffect(() => () => { clearTimeout(temporizador.current); gravar(); }, []);   // eslint-disable-line react-hooks/exhaustive-deps

  const mudar = (fn) => setD((atual) => {
    const novo = fn(atual);
    agendar(nome, novo);
    return novo;
  });
  const renomear = (valor) => { setNome(valor); agendar(valor, d); };

  const [modo, setModo] = useState('texto');
  const [slotMencao, setSlotMencao] = useState(null);   // onde o botão @ Mencionar entra, na barra de cima

  return (
    <div className={styles.editor}>
      <header className={styles.editorTopo}>
        <div className={styles.nomes}>
          <input className={styles.nome} value={nome} onChange={(e) => renomear(e.target.value)} aria-label="Nome da missão" maxLength={80} />
          <div className={styles.resumoLinha}>
            <input
              className={styles.resumo}
              value={d.resumo}
              onChange={(e) => mudar((x) => ({ ...x, resumo: e.target.value }))}
              placeholder="Em uma frase: do que se trata a missão"
              aria-label="Resumo da missão"
              maxLength={160}
            />
            <Sortear tabela="resumo" atual={d.resumo} onSortear={(v) => mudar((x) => ({ ...x, resumo: v }))} />
          </div>
        </div>
        {apoio.sessoes.length > 0 && (
          <div className={styles.sessoes} role="group" aria-label="Jogada nas sessões">
            <span>Sessões</span>
            {apoio.sessoes.map((s) => (
              <button
                key={s.id}
                type="button"
                aria-pressed={d.sessoes.includes(s.id)}
                onClick={() => mudar((x) => ({ ...x, sessoes: x.sessoes.includes(s.id) ? x.sessoes.filter((y) => y !== s.id) : [...x.sessoes, s.id] }))}
              >
                {s.numero}{s.titulo ? ` · ${s.titulo}` : ''}
              </button>
            ))}
          </div>
        )}
        <span ref={setSlotMencao} className={styles.slotMencao} />
        <div className={styles.modos} role="radiogroup" aria-label="Como editar a missão">
          <button type="button" role="radio" aria-checked={modo === 'texto'} onClick={() => setModo('texto')}>Texto</button>
          <button type="button" role="radio" aria-checked={modo === 'quadro'} onClick={() => setModo('quadro')}>Quadro</button>
        </div>
        <button type="button" className={styles.jogar} onClick={() => { gravar(); onSalva({ ...missao, nome: nome.trim() || missao.nome, dados: d }); onJogar(); }} title="Abrir o modo mesa para jogar esta missão">▶ Jogar</button>
        <button type="button" className={styles.apagar} onClick={onExcluir}>Apagar</button>
      </header>

      {modo === 'texto' && (
        <TextoDaMissao slotBotao={slotMencao} endereco={campanha.endereco} valor={d.texto} onMudar={(texto) => mudar((x) => ({ ...x, texto }))} apoio={apoio} />
      )}

      {modo === 'quadro' && <QuadroDaMissao d={d} mudar={mudar} apoio={apoio} campanha={campanha} />}
    </div>
  );
}

/* ---------- ⚄ Sortear uma ideia para o campo ---------- */
function Sortear({ tabela, atual, onSortear, titulo = 'Sortear uma ideia' }) {
  return (
    <button
      type="button"
      className={styles.sortear}
      title={titulo}
      aria-label={titulo}
      onClick={(e) => { e.preventDefault(); onSortear(sortear(tabela, atual)); }}
    >
      ⚄
    </button>
  );
}
