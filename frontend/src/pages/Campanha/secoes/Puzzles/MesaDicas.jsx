import { useEffect, useState } from 'react';
import { api } from '../../../../services/api';
import { useConta } from '../../../../conta/conta';
import { useRolagem } from '../../../../components/Dados/rolagem';
import { lerFormula, rolarTeste } from '../../../../components/Dados/formula';
import { obterSistema } from '../../../../sistemas';
import { IconeDado, IconeDica } from './Icones';
import styles from './Puzzles.module.scss';

const plural = (n, um, varios) => `${n} ${n === 1 ? um : varios}`;

/**
 * As dicas na mesa.
 * Mestre: libera/esconde cada dica, abre o teste de perícia (cada abertura é uma rodada nova) e pode
 * digitar o resultado de quem rolou na mesa. Jogador: vê as dicas que tem e, com o teste aberto,
 * rola uma vez com a perícia do agente (o site rola e mostra os dados).
 */
export default function MesaDicas({ puzzle, mestre, campanha, onMudou, onErro }) {
  const { dados, estado } = puzzle;
  const { usuario } = useConta();
  const { rolar } = useRolagem();
  const sistema = obterSistema(campanha.sistema_id);
  const individual = dados.modo === 'individual';
  const teste = estado.teste ?? { aberto: false, feitos: [] };
  const pericias = dados.testeDicas?.pericias ?? [];
  const nomeDaPericia = (id) => sistema?.modelo?.PERICIAS?.find((p) => p.id === id)?.nome ?? id;
  const [agentes, setAgentes] = useState([]);
  const [agenteId, setAgenteId] = useState(null);
  const [manual, setManual] = useState({ total: '', usuarioId: '' });
  const [ocupado, setOcupado] = useState(false);
  const [ultimo, setUltimo] = useState(null);   // "Você tirou 18: ganhou 2 dicas"

  // Jogador: os meus agentes (para rolar). Mestre: os agentes do grupo (de quem é o resultado digitado)
  const precisaAgentes = mestre || (teste.aberto && !teste.jaFiz);
  useEffect(() => {
    if (!precisaAgentes) return;
    api.listarFichas(campanha.id, 'jogador')
      .then((lista) => setAgentes(lista.filter((f) => f.dono_id != null && (mestre || f.dono_id === usuario?.id))))
      .catch(() => {});
  }, [precisaAgentes, campanha.id, mestre, usuario?.id]);

  const meu = agentes.find((a) => a.id === agenteId) ?? agentes[0] ?? null;
  const totalDicas = mestre ? (dados.dicas ?? []).length : dados.totalDicas ?? 0;
  if (!totalDicas) return null;

  async function fazer(acao) {
    onErro('');
    setOcupado(true);
    try {
      return await acao();
    } catch (falha) {
      onErro(falha.message);
      return null;
    } finally {
      setOcupado(false);
    }
  }

  // O site rola com a perícia do agente, manda o total e mostra os dados rolando
  async function rolarPericia(pericia) {
    if (!meu || !sistema?.dadosDoTeste) return;
    const formula = sistema.dadosDoTeste(meu.dados, pericia);
    const lida = lerFormula(formula);
    if (!lida) return onErro('Não deu para ler o teste dessa perícia na ficha');
    const resultado = rolarTeste(lida);
    const r = await fazer(() => api.testarDicas(puzzle.id, { fichaId: meu.id, pericia, total: resultado.total }));
    if (!r) return;
    rolar({ titulo: nomeDaPericia(pericia), subtitulo: `Teste de dicas · ${puzzle.nome}`, formula, tipo: 'teste', resultado });
    setUltimo({ total: resultado.total, ganhou: r.ganhou });
    onMudou(r.puzzle);
  }

  async function darResultado(e) {
    e.preventDefault();
    const total = Number(manual.total);
    if (manual.total === '' || !Number.isInteger(total)) return;
    const r = await fazer(() => api.testarDicas(puzzle.id, { total, usuarioId: manual.usuarioId ? Number(manual.usuarioId) : null }));
    if (!r) return;
    setManual((m) => ({ ...m, total: '' }));
    onMudou(r.puzzle);
  }

  const alternarTeste = () => fazer(async () => onMudou(await api.abrirTesteDeDicas(puzzle.id, !teste.aberto)));
  const liberar = (dica, liberada) => fazer(async () => onMudou(await api.liberarDica(puzzle.id, dica.id, liberada)));

  // Mestre no individual: quem ganhou cada dica
  const nomesPorUsuario = Object.fromEntries(agentes.map((a) => [a.dono_id, a.nome]));
  const quemTem = (id) => Object.entries(estado.dicasPor ?? {}).filter(([, l]) => l.includes(id)).map(([u]) => nomesPorUsuario[u] ?? 'Jogador');

  return (
    <section className={styles.dicas} aria-label="Dicas">
      <h3>
        <IconeDica tamanho={16} />
        Dicas
        <small>{mestre ? plural(totalDicas, 'dica', 'dicas') : `${(dados.dicas ?? []).length} de ${totalDicas}`}</small>
      </h3>

      {mestre ? (
        <ol className={styles.listaDicasMesa}>
          {dados.dicas.map((d, i) => {
            const paraTodos = (estado.dicas ?? []).includes(d.id);
            const alguns = individual && !paraTodos ? quemTem(d.id) : [];
            return (
              <li key={d.id} className={paraTodos ? styles.dicaLiberada : ''}>
                <span className={styles.numeroSimbolo}>{i + 1}</span>
                <div>
                  {d.texto && <p>{d.texto}</p>}
                  {d.imagem && <img src={d.imagem} alt="" className={styles.imagemDica} />}
                  <small className={styles.ajuda}>
                    {Number(d.dt) > 0 ? `DT ${d.dt}` : 'Sem DT: só você libera'}
                    {paraTodos ? ' · liberada para todos' : alguns.length ? ` · ganha por ${alguns.join(', ')}` : ''}
                  </small>
                </div>
                <button type="button" className={paraTodos ? styles.secundario : styles.primario} disabled={ocupado} onClick={() => liberar(d, !paraTodos)}>
                  {paraTodos ? 'Esconder' : 'Liberar'}
                </button>
              </li>
            );
          })}
        </ol>
      ) : (dados.dicas ?? []).length === 0 ? (
        <p className={styles.semTexto}>Nenhuma dica ainda.</p>
      ) : (
        <ol className={styles.listaDicasMesa}>
          {dados.dicas.map((d) => (
            <li key={d.id} className={styles.dicaLiberada}>
              <span className={styles.numeroSimbolo}><IconeDica tamanho={13} /></span>
              <div>
                {d.texto && <p>{d.texto}</p>}
                {d.imagem && <img src={d.imagem} alt="" className={styles.imagemDica} />}
              </div>
            </li>
          ))}
        </ol>
      )}

      {pericias.length > 0 && !estado.resolvido && (
        <div className={styles.testeDicas}>
          <div className={styles.cabecaTeste}>
            <IconeDado tamanho={16} />
            <span>
              Teste de {pericias.map(nomeDaPericia).join(' ou ')}
              <small>{teste.aberto ? ' · aberto' : ' · fechado'}</small>
            </span>
            {mestre && (
              <button type="button" className={teste.aberto ? styles.secundario : styles.primario} disabled={ocupado} onClick={alternarTeste}>
                {teste.aberto ? 'Fechar teste' : 'Abrir teste'}
              </button>
            )}
          </div>

          {!mestre && teste.aberto && !teste.jaFiz && (
            agentes.length === 0 ? (
              <p className={styles.semTexto}>Você precisa de um agente nesta campanha para rolar.</p>
            ) : (
              <div className={styles.rolarDicas}>
                {agentes.length > 1 && (
                  <select value={meu?.id ?? ''} onChange={(e) => setAgenteId(Number(e.target.value))} aria-label="Com qual agente">
                    {agentes.map((a) => <option key={a.id} value={a.id}>{a.nome}</option>)}
                  </select>
                )}
                {pericias.map((p) => (
                  <button key={p} type="button" className={styles.primario} disabled={ocupado || !meu} onClick={() => rolarPericia(p)}>
                    Rolar {nomeDaPericia(p)}
                    {meu && sistema?.dadosDoTeste && <small> {sistema.dadosDoTeste(meu.dados, p)}</small>}
                  </button>
                ))}
              </div>
            )
          )}
          {!mestre && !teste.aberto && <p className={styles.ajuda}>Quando o mestre abrir o teste, cada um rola uma vez.</p>}
          {ultimo && (
            <p className={ultimo.ganhou ? styles.okTeste : styles.erroTeste}>
              Você tirou {ultimo.total}: {ultimo.ganhou ? `ganhou ${plural(ultimo.ganhou, 'dica', 'dicas')}` : 'nenhuma dica'}.
            </p>
          )}

          {mestre && (
            <form className={styles.resultadoManual} onSubmit={darResultado}>
              <span>Rolaram na mesa?</span>
              {individual && (
                <select value={manual.usuarioId} onChange={(e) => setManual((m) => ({ ...m, usuarioId: e.target.value }))} aria-label="De quem é o resultado" required>
                  <option value="">De quem…</option>
                  {agentes.map((a) => <option key={a.id} value={a.dono_id}>{a.nome}</option>)}
                </select>
              )}
              <input
                type="number"
                inputMode="numeric"
                value={manual.total}
                onChange={(e) => setManual((m) => ({ ...m, total: e.target.value }))}
                placeholder="Resultado"
                aria-label="Resultado do teste"
              />
              <button type="submit" className={styles.secundario} disabled={ocupado || manual.total === ''}>Dar resultado</button>
            </form>
          )}

          {teste.feitos?.length > 0 && (
            <ul className={styles.feitos}>
              {teste.feitos.map((f, i) => (
                <li key={`${f.em}-${i}`}>
                  <b>{f.agente || f.nome}</b>
                  {f.pericia && <span>{nomeDaPericia(f.pericia)}</span>}
                  <span className={styles.totalTeste}>{f.total}</span>
                  <span>{f.ganhou ? `+${plural(f.ganhou, 'dica', 'dicas')}` : 'nenhuma dica'}</span>
                  {f.manual && <small>(digitado pelo mestre)</small>}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
