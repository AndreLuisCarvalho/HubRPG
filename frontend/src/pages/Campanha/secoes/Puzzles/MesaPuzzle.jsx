import { useEffect, useRef, useState } from 'react';
import { api } from '../../../../services/api';
import { confirmar } from '../../../../components/Confirmar/Confirmar';
import { EVENTO_TENTOU } from '../../PenalidadesDePuzzle';
import { ouvirCampanha } from '../../../../services/tempoReal';
import { MODOS, nomeDoTipo, posicaoInicial, posicaoParaTexto, respostaLegivel, resumoNegativo, resumoTempo, TIPOS_RECOMPENSA } from './puzzle';
import { Link } from 'react-router-dom';
import Cadeado from './Cadeado';
import Relogio from './Relogio';
import { TabelaCifra, TextoCifrado } from './MesaCifra';
import Cronometro from './Cronometro';
import MesaDicas from './MesaDicas';
import { IconeAberto, IconeCadeado, IconeCerto, IconeErrado, IconeGrupo, IconeOlho, IconePessoa, IconeRaio } from './Icones';
import styles from './Puzzles.module.scss';

const hora = (iso) => (iso ? new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : '');

/**
 * A mesa de um puzzle: o enunciado, o campo de resposta e as tentativas, ao vivo para o grupo.
 * Mestre: vê a resposta, testa sem contar (nada fica salvo), libera, destrava, recomeça.
 */
export default function MesaPuzzle({ puzzle, campanha, mestre, onMudou, onEditar, onApagar, onVoltar }) {
  const { dados, estado } = puzzle;
  const [resposta, setResposta] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [retorno, setRetorno] = useState(null);   // { certo, teste?, penalidade? }
  const [erro, setErro] = useState('');
  const [verNota, setVerNota] = useState(false);
  const [tremer, setTremer] = useState(false);   // errou: o campo treme
  const campo = useRef(null);
  // Cadeado/relógio: a posição das rodinhas/ponteiros (é ela que vira a resposta)
  const giratorio = dados.tipo === 'cadeado' || dados.tipo === 'relogio';
  const [posicao, setPosicao] = useState(() => posicaoInicial(dados));
  const [mexendo, setMexendo] = useState(null);   // "Ana está girando…" (outra tela)
  const envio = useRef({ ultimo: 0, relogio: null, pendente: null });
  // Cifra: a unidade escolhida e as letras anotadas (aparecem na hora; o servidor confirma)
  const [selecionada, setSelecionada] = useState(null);
  const [anotadas, setAnotadas] = useState({});
  const tabela = { ...(estado.tabela ?? {}), ...anotadas };
  useEffect(() => { setAnotadas({}); }, [estado.tabela]);

  async function anotar(unidade, letra) {
    setAnotadas((a) => ({ ...a, [unidade]: letra || undefined }));
    try {
      onMudou(await api.anotarCifra(puzzle.id, unidade, letra));
    } catch (falha) {
      setErro(falha.message);
      setAnotadas((a) => { const { [unidade]: _, ...resto } = a; return resto; });
    }
  }

  // Trocou de puzzle: limpa a resposta e o retorno
  useEffect(() => { setResposta(''); setRetorno(null); setErro(''); setPosicao(posicaoInicial(dados)); }, [puzzle.id]);   // eslint-disable-line react-hooks/exhaustive-deps

  // O grupo gira junto: a posição de quem está mexendo chega pelo tempo real
  useEffect(() => {
    if (!giratorio) return undefined;
    let apagar = null;
    const parar = ouvirCampanha(puzzle.campanha_id, (e) => {
      if (e.tabela !== 'puzzle-girando' || e.id !== puzzle.id) return;
      setPosicao(e.posicao);
      setMexendo(e.quem?.nome ?? 'Alguém');
      clearTimeout(apagar);
      apagar = setTimeout(() => setMexendo(null), 2500);
    });
    return () => { parar(); clearTimeout(apagar); };
  }, [giratorio, puzzle.campanha_id, puzzle.id]);

  // Girei: mostra na hora e avisa os outros (no máximo ~7 vezes por segundo; a última sempre vai)
  const compartilha = giratorio && !mestre && dados.modo !== 'individual' && !estado.resolvido;
  function girar(nova) {
    setPosicao(nova);
    if (retorno) setRetorno(null);
    if (!compartilha) return;
    const e = envio.current;
    e.pendente = nova;
    const mandar = () => {
      e.relogio = null;
      e.ultimo = Date.now();
      api.girarPuzzle(puzzle.campanha_id, puzzle.id, e.pendente).catch(() => {});
    };
    const espera = 150 - (Date.now() - e.ultimo);
    if (espera <= 0 && !e.relogio) mandar();
    else if (!e.relogio) e.relogio = setTimeout(mandar, Math.max(0, espera));
  }
  useEffect(() => () => clearTimeout(envio.current.relogio), []);

  const limite = Number(dados.limite) || 0;
  const individual = dados.modo === 'individual';
  const erros = estado.erros ?? 0;
  const travado = mestre ? (estado.travadoPorTempo || (!individual && limite > 0 && erros >= limite)) : estado.travado;
  const restantes = limite ? Math.max(0, limite - erros) : null;
  // Mestre no individual: quem está travado (para destravar um por um)
  const travadosIndividuais = mestre && individual && limite
    ? Object.entries(estado.errosPor ?? {}).filter(([, n]) => n >= limite).map(([id]) => ({
      id: Number(id), nome: estado.log.findLast((l) => l.usuarioId === Number(id))?.nome ?? 'Jogador',
    }))
    : [];

  async function tentar(e) {
    e.preventDefault();
    const texto = giratorio ? posicaoParaTexto(dados, posicao) : resposta;
    if (!texto.trim() || enviando) return;
    setEnviando(true);
    setErro('');
    try {
      const r = await api.tentarPuzzle(puzzle.id, texto, mestre);
      setRetorno(r);
      if (r.puzzle) onMudou(r.puzzle);
      if (!r.certo) {
        campo.current?.select();
        setTremer(true);
        setTimeout(() => setTremer(false), 450);
        // Lado negativo no meu agente: a ficha desconta já (sem esperar o tempo real)
        if (r.penalidade) window.dispatchEvent(new Event(EVENTO_TENTOU));
      }
      if (r.certo && !r.teste) {
        setResposta('');
        // Item ganho para o meu agente: a ficha recebe já (sem esperar o tempo real)
        window.dispatchEvent(new Event(EVENTO_TENTOU));
      }
    } catch (falha) {
      setErro(falha.message);
    } finally {
      setEnviando(false);
    }
  }

  async function acao(fazer) {
    setErro('');
    try {
      onMudou(await fazer());
    } catch (falha) {
      setErro(falha.message);
    }
  }

  const liberar = () => acao(() => api.atualizarPuzzle(puzzle.id, { dados: { ...dados, liberado: !dados.liberado } }));
  const destravar = (usuarioId) => acao(() => api.destravarPuzzle(puzzle.id, usuarioId));
  async function reiniciar() {
    if (!(await confirmar({ titulo: 'Recomeçar o puzzle?', texto: 'As tentativas, as travas e o “resolvido” voltam do zero. O que já foi descontado nas fichas continua.', confirmar: 'Recomeçar' }))) return;
    acao(() => api.reiniciarPuzzle(puzzle.id));
  }

  const ultimaPenalidade = retorno && !retorno.certo && retorno.penalidade;

  return (
    <article className={styles.mesa}>
      {/* Telas largas: duas colunas (as informações à esquerda, o enigma à direita); nas outras, uma só */}
      <div className={styles.colunaA}>
      <header className={styles.cabecalhoMesa}>
        {onVoltar && <button type="button" className={styles.voltarMesa} onClick={onVoltar}>← Puzzles</button>}
        <span className={styles.sobretitulo}>{nomeDoTipo(dados.tipo)}</span>
        <h2>{puzzle.nome}</h2>
        <div className={styles.chips}>
          <span className={styles.chip} title={MODOS[dados.modo]?.descricao}>
            {individual ? <IconePessoa tamanho={14} /> : <IconeGrupo tamanho={14} />}
            {MODOS[dados.modo]?.nome ?? 'Do grupo'}
          </span>
          {!estado.resolvido && (
            <span className={styles.chip}>
              {limite ? `${restantes} de ${limite} tentativa${limite > 1 ? 's' : ''}${individual && !mestre ? ' suas' : ''}` : 'Tentativas sem limite'}
            </span>
          )}
          {mestre && !dados.liberado && <span className={`${styles.chip} ${styles.chipRascunho}`}>Rascunho</span>}
        </div>
      </header>

      {mestre && (
        <section className={styles.gabarito} aria-label="Só o mestre vê">
          <div className={styles.botoesLinha}>
            <button type="button" className={dados.liberado ? styles.secundario : styles.primario} onClick={liberar}>
              {dados.liberado ? 'Voltar a rascunho' : 'Liberar para o grupo'}
            </button>
            <button type="button" className={styles.secundario} onClick={onEditar}>Editar</button>
            {travado && <button type="button" className={styles.secundario} onClick={() => destravar()}>Destravar</button>}
            <button type="button" className={styles.secundario} onClick={reiniciar}>Recomeçar</button>
            <button type="button" className={styles.perigo} onClick={onApagar}>Apagar</button>
          </div>
          <dl className={styles.fatos}>
            <div>
              <dt>Resposta</dt>
              <dd>{respostaLegivel(dados, dados.resposta) || '—'}{dados.variacoes?.length > 0 && <small> · também vale: {dados.variacoes.join(', ')}</small>}</dd>
            </div>
            <div>
              <dt>Lado negativo</dt>
              <dd>{resumoNegativo(dados.negativo, dados.tempo)}</dd>
            </div>
            <div>
              <dt>Ao resolver, libera</dt>
              <dd>
                {(dados.recompensas ?? []).length
                  ? dados.recompensas.map((r) => (r.tipo === 'item' && r.para === 'quem' ? 'item (para quem resolveu)' : TIPOS_RECOMPENSA[r.tipo]?.nome.toLowerCase())).join(', ')
                  : 'Nada além do carimbo'}
              </dd>
            </div>
            {Number(dados.tempo?.minutos) > 0 && (
              <div>
                <dt>Tempo</dt>
                <dd>{resumoTempo(dados.tempo)}</dd>
              </div>
            )}
          </dl>
          {travadosIndividuais.length > 0 && (
            <div className={styles.travados}>
              <span>Travados:</span>
              {travadosIndividuais.map((t) => (
                <button key={t.id} type="button" className={styles.secundario} onClick={() => destravar(t.id)}>Destravar {t.nome}</button>
              ))}
            </div>
          )}
          {dados.notaMestre && (
            <div className={styles.nota}>
              <button type="button" className={styles.secundario} onClick={() => setVerNota((v) => !v)} aria-expanded={verNota}>
                {verNota ? 'Esconder nota' : 'Nota do mestre'}
              </button>
              {verNota && <p>{dados.notaMestre}</p>}
            </div>
          )}
        </section>
      )}

      <Cronometro puzzle={puzzle} mestre={mestre} onMudou={onMudou} onErro={setErro} />

      <MesaDicas puzzle={puzzle} mestre={mestre} campanha={campanha} onMudou={onMudou} onErro={setErro} />
      {mestre && !dados.liberado && (
        <p className={styles.ajuda}><IconeOlho tamanho={13} /> Os jogadores ainda não veem este puzzle.</p>
      )}
      </div>

      <div className={styles.colunaB}>
      <section className={styles.folha}>
        {dados.imagem && <img src={dados.imagem} alt="" className={styles.imagemEnunciado} />}
        {dados.enunciado ? <p>{dados.enunciado}</p> : <p className={styles.semTexto}>Sem enunciado.</p>}
        {estado.resolvido && <span className={styles.carimbo} aria-hidden="true">Resolvido</span>}
      </section>

      {dados.tipo === 'cifra' && dados.cifra && (
        <section className={styles.mesaCifra}>
          <span className={styles.rotuloSecao}>
            {estado.resolvido ? 'Texto cifrado' : mestre && individual ? 'Cada jogador anota a sua tabela (esta é só sua, para testar)' : mestre ? 'Tabela do grupo (verde = certo, vermelho = errado)' : `Toque num pedaço e digite a letra${individual ? '' : ': o grupo anota junto'}`}
          </span>
          <TextoCifrado
            cifra={dados.cifra}
            tabela={tabela}
            selecionada={selecionada}
            onSelecionar={setSelecionada}
            onAnotar={anotar}
            desativado={estado.resolvido || (travado && !mestre)}
            verdade={mestre}
          />
          <details className={styles.detalhesTabela} open>
            <summary>Tabela</summary>
            <TabelaCifra
              cifra={dados.cifra}
              tabela={tabela}
              selecionada={selecionada}
              onSelecionar={setSelecionada}
              onAnotar={anotar}
              desativado={estado.resolvido || (travado && !mestre)}
              verdade={mestre}
            />
          </details>
        </section>
      )}

      {estado.resolvido ? (
        <section className={styles.resolvido}>
          <span className={styles.iconeResolvido}><IconeAberto tamanho={22} /></span>
          <div>
            <b>Resolvido{estado.resolvidoPor ? ` por ${estado.resolvidoPor.nome}` : ''}</b>
            {dados.textoFinal && <p>{dados.textoFinal}</p>}
            {estado.recompensas?.length > 0 && (
              <ul className={styles.ganhos}>
                {estado.recompensas.map((r) => (
                  <li key={`${r.tipo}-${r.id}`}>
                    <span>{r.tipo === 'item' && r.para === 'quem' ? `Item para ${estado.resolvidoPor?.nome ?? 'quem resolveu'}` : TIPOS_RECOMPENSA[r.tipo]?.verbo}:</span>
                    <Link to={`/campanha/${campanha.endereco}/${r.link}`}>{r.nome}</Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      ) : travado && !mestre ? (
        <section className={styles.travado}>
          <IconeCadeado tamanho={22} />
          <div>
            <b>Travado</b>
            <p>{estado.travadoPorTempo ? 'O tempo acabou.' : individual ? 'Suas tentativas acabaram.' : 'As tentativas do grupo acabaram.'} Só o mestre pode destravar.</p>
          </div>
        </section>
      ) : (
        <form className={styles.responder} onSubmit={tentar}>
          {giratorio ? (
            <div className={styles.campo}>
              <span>{mestre ? 'Testar uma posição (não conta nada)' : individual ? 'Gire e tente' : 'Gire e tente: o grupo vê você girar'}</span>
              <div className={`${styles.girar} ${tremer ? styles.errou : ''}`}>
                {dados.tipo === 'cadeado'
                  ? <Cadeado cadeado={dados.cadeado ?? {}} valor={posicao} onMudar={girar} desativado={enviando} />
                  : <Relogio valor={posicao} passo={dados.relogio?.passo === 1 ? 1 : 5} onMudar={girar} desativado={enviando} />}
                <span className={styles.mexendo} aria-live="polite">{mexendo ? `${mexendo} está girando…` : ''}</span>
                <button type="submit" className={styles.primario} disabled={enviando}>
                  {enviando ? '…' : mestre ? 'Testar' : 'Tentar'}
                </button>
              </div>
            </div>
          ) : (
          <label className={styles.campo}>
            <span>{mestre ? 'Testar uma resposta (não conta nada)' : dados.tipo === 'cifra' ? 'A mensagem decifrada' : 'Sua resposta'}</span>
            <div className={`${styles.linhaResposta} ${tremer ? styles.errou : ''}`}>
              <input
                ref={campo}
                value={resposta}
                onChange={(e) => { setResposta(e.target.value); if (retorno) setRetorno(null); }}
                placeholder="Digite a resposta…"
                autoComplete="off"
                spellCheck={false}
              />
              <button type="submit" className={styles.primario} disabled={!resposta.trim() || enviando}>
                {enviando ? '…' : mestre ? 'Testar' : 'Tentar'}
              </button>
            </div>
          </label>
          )}
          {retorno?.teste && (
            <p className={retorno.certo ? styles.okTeste : styles.erroTeste}>
              {retorno.certo ? <IconeCerto tamanho={14} /> : <IconeErrado tamanho={14} />}
              {retorno.certo ? 'Certo: os jogadores acertariam assim.' : 'Errado: essa não passa.'}
            </p>
          )}
          {retorno && !retorno.teste && !retorno.certo && !ultimaPenalidade && <p className={styles.erroTeste}><IconeErrado tamanho={14} /> Não é isso.</p>}
          {ultimaPenalidade && (
            <p className={styles.penalidade}>
              <IconeRaio tamanho={16} />
              <span>
                {ultimaPenalidade.texto || 'Algo dá errado.'}
                {ultimaPenalidade.recurso && <b> −{ultimaPenalidade.quantidade} {ultimaPenalidade.recurso.toUpperCase()}{ultimaPenalidade.alvo === 'grupo' ? ' para o grupo todo' : ''}</b>}
              </span>
            </p>
          )}
        </form>
      )}

      {erro && <p className="erro">{erro}</p>}

      <section className={styles.tentativas}>
        <h3>
          Tentativas
          {individual && !mestre && <small> · só as suas</small>}
        </h3>
        {estado.log.length === 0 ? (
          <p className={styles.semTexto}>Ninguém tentou ainda.</p>
        ) : (
          <ol>
            {[...estado.log].reverse().map((l) => (
              <li key={l.id} className={l.certo ? styles.certa : ''}>
                <span className={styles.marca}>{l.certo ? <IconeCerto tamanho={14} /> : <IconeErrado tamanho={14} />}</span>
                <span className={styles.quem}>{l.nome}</span>
                <span className={styles.texto}>{l.tempo ? 'Tempo esgotado' : `“${respostaLegivel(dados, l.texto)}”`}</span>
                <time>{hora(l.em)}</time>
                {l.penalidade && (
                  <small className={styles.efeito}>
                    <IconeRaio tamanho={12} />
                    {l.penalidade.texto || 'Lado negativo'}
                    {l.penalidade.recurso && ` · −${l.penalidade.quantidade} ${l.penalidade.recurso.toUpperCase()}${l.penalidade.alvo === 'grupo' ? ' (grupo)' : ''}`}
                  </small>
                )}
                {l.travou && <small className={styles.efeito}><IconeCadeado tamanho={12} /> Travou</small>}
              </li>
            ))}
          </ol>
        )}
      </section>

      </div>
    </article>
  );
}
