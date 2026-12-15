import { useCallback, useEffect, useState } from 'react';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import CenasDoMestre from './CenasDoMestre';
import Lousa from './Lousa';
import styles from './Investigacao.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

/**
 * Investigação (todos da campanha):
 *  - a lousa de cortiça (um quadro só): as pistas que o mestre marcou como encontradas (papel branco)
 *    e as notas da equipe (papel amarelo, com o nome do agente). Clicar no quadro escreve uma nota
 *    ali; dá para arrastar os papéis e ligar dois com um fio (ver Lousa.jsx);
 *  - o painel "Só eu": as notas privadas de quem está vendo (ninguém mais vê, nem o mestre). Cada
 *    uma pode ir para a lousa, e a sua da lousa pode voltar a ser só sua.
 * Atualiza na hora quando o mestre marca uma pista ou alguém mostra uma nota.
 */
export default function Investigacao({ campanha, onAtualizar }) {
  const [quadro, setQuadro] = useState(null);
  const [notas, setNotas] = useState([]);
  const [erro, setErro] = useState('');
  const [mural, setMural] = useState({ posicoes: {}, fios: [] });
  const [texto, setTexto] = useState('');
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
    api.muralDaCampanha(campanha.id).then(setMural).catch(() => {});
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
      await api.criarPistaDoGrupo(campanha.id, { texto: t, privada: true });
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

  /* ---------- Lousa (otimista: a tela muda na hora, o servidor confirma) ---------- */
  const avisar = (falha) => { setErro(falha.message); carregar(); };

  async function criarNaLousa(x, y, texto) {
    try {
      await api.criarPistaDoGrupo(campanha.id, { texto, privada: false, x, y });
      carregar();
    } catch (falha) { avisar(falha); }
  }

  function moverNaLousa(chave, x, y) {
    setMural((m) => ({ ...m, posicoes: { ...m.posicoes, [chave]: { x, y } } }));
    api.moverNoMural(campanha.id, chave, x, y).catch(avisar);
  }

  async function ligar(de, para) {
    try {
      await api.ligarNoMural(campanha.id, de, para);
      carregar();
    } catch (falha) { avisar(falha); }
  }

  async function soltarFio(fio) {
    if (!(await confirmar({ titulo: 'Soltar este fio?', confirmar: 'Soltar', perigo: true }))) return;
    setMural((m) => ({ ...m, fios: m.fios.filter((f) => f.id !== fio.id) }));
    api.soltarFio(campanha.id, fio.id).catch(avisar);
  }

  function editarNota(item, novoTexto) {
    setNotas((l) => l.map((x) => (x.id === item.nota.id ? { ...x, texto: novoTexto } : x)));
    api.mudarPistaDoGrupo(campanha.id, item.nota.id, { texto: novoTexto }).catch(avisar);
  }

  const doMural = notas.filter((p) => !p.privada);
  const minhas = notas.filter((p) => p.privada);

  // Tudo o que está na lousa: as pistas do mestre (por missão) e as notas da equipe
  const nomes = Object.fromEntries(quadro.map((m) => [m.missaoId, m.nome]));
  const itens = [
    ...quadro.flatMap((m) => m.pistas.map((p) => ({
      chave: `p${p.id}`, tipo: 'pista', texto: p.texto, selo: m.nome, rodape: p.cena || null,
    }))),
    ...doMural.map((p) => ({
      chave: `n${p.id}`, tipo: 'nota', texto: p.texto, selo: nomes[p.missaoId] ?? null, rodape: `✎ ${p.autor}`,
      doMestre: p.doMestre, minha: p.minha, podeApagar: p.podeApagar, nota: p,
    })),
  ];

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

      {erro && <p className="erro">{erro}</p>}

      <div className={styles.corpo}>
        <Lousa
          itens={itens}
          mural={mural}
          onCriar={criarNaLousa}
          onMover={moverNaLousa}
          onLigar={ligar}
          onSoltarFio={soltarFio}
          onEditar={editarNota}
          onGuardar={(item) => trocarVisibilidade(item.nota)}
          onApagar={(item) => apagar(item.nota)}
        />

        <div className={styles.lateral}>
        {mestre && (
          <div className={styles.abasLateral} role="tablist" aria-label="Painel">
            <button type="button" role="tab" aria-selected={lateral === 'cenas'} onClick={() => setLateral('cenas')}>Cenas</button>
            <button type="button" role="tab" aria-selected={lateral === 'notas'} onClick={() => setLateral('notas')}>Só eu <small>{minhas.length}</small></button>
          </div>
        )}
        {mestre && lateral === 'cenas' ? (
          <CenasDoMestre campanha={campanha} onAtualizar={onAtualizar} agentes={agentes} />
        ) : (
        /* Painel "Só eu": o caderno de quem está vendo */
        <aside className={styles.caderno} aria-label="Minhas notas">
          <h2>Só eu <small>{minhas.length}</small></h2>
          <p className={styles.dicaCaderno}>Ninguém mais vê estas notas, nem o mestre.</p>
          <form className={styles.novaNota} onSubmit={prender}>
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Escreva uma suspeita só para você…"
              aria-label="Nova nota só para mim"
              maxLength={300}
              rows={3}
            />
            <button type="submit" disabled={!texto.trim() || enviando}>Guardar</button>
          </form>
          {minhas.length === 0 ? (
            <p className={styles.semNotas}>Nenhuma nota guardada. Escreva acima.</p>
          ) : (
            <ul>
              {minhas.map((p) => (
                <li key={p.id}>
                  <p>{p.texto}</p>
                  
                  <div className={styles.acoesNota}>
                    <button type="button" onClick={() => trocarVisibilidade(p)}>Mostrar na lousa</button>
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
