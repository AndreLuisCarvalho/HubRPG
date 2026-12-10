import { useEffect, useState } from 'react';
import {
  ACOES_FURTIVIDADE, ACOES_INVESTIGACAO, ACOES_PERSEGUICAO, atributoDoFerimento, dado, DESASTRES, DT_PERSEGUICAO,
  EFEITO_PERSEGUICAO, EVENTOS_INVESTIGACAO, eventoDeFurtividade, eventoDePerseguicao, SEM_EVENTO, VISTO,
} from '../../../../sistemas/ordemParanormal/cenasSah';
import { AMBIENTE_HORRIPILANTE, rolarVisao, VISOES } from '../../../../sistemas/ordemParanormal/medo';
import { api } from '../../../../services/api';
import styles from './CenasDoMestre.module.scss';
import { avisar, confirmar } from '../../../../components/Confirmar/Confirmar';

const MODOS = [
  { id: 'investigacao', rotulo: 'Investigação' },
  { id: 'perseguicao', rotulo: 'Perseguição' },
  { id: 'furtividade', rotulo: 'Furtividade' },
  { id: 'desastre', rotulo: 'Desastre' },
  { id: 'medo', rotulo: 'Medo' },
];

const VAZIO = {
  modo: 'investigacao',
  urgencia: null,        // rodadas que faltam (null = sem urgência)
  usados: [],            // eventos de investigação que já saíram nesta cena
  dt: 15,                // DT de Atletismo da perseguição
  corrida: {},           // fichaId → { s, f }
  visibilidade: {},      // fichaId → número
  resultado: null,       // última rolagem: { modo, ... }
};

// Guardado no aparelho do mestre (some só ao começar outra cena)
function useCena(campanhaId) {
  const chave = `hubrpg:cenas:${campanhaId}`;
  const [cena, setCena] = useState(() => {
    try { return { ...VAZIO, ...JSON.parse(localStorage.getItem(chave) ?? '{}') }; } catch { return VAZIO; }
  });
  useEffect(() => { localStorage.setItem(chave, JSON.stringify(cena)); }, [chave, cena]);
  const mudar = (m) => setCena((c) => ({ ...c, ...(typeof m === 'function' ? m(c) : m) }));
  return [cena, mudar];
}

const sortear = (lista) => lista[Math.floor(Math.random() * lista.length)] ?? null;

/**
 * Painel "Cenas" (só o mestre, na Investigação): as tabelas de Sobrevivendo ao Horror para rolar
 * durante a cena, com os contadores de cada agente. Só o mestre vê os resultados.
 */
export default function CenasDoMestre({ campanha, onAtualizar, agentes }) {
  const [cena, mudar] = useCena(campanha.id);
  const [salvandoMedo, setSalvandoMedo] = useState(false);
  const nomeDe = (id) => agentes.find((a) => a.id === id)?.nome ?? '—';

  /* ---------- Investigação ---------- */
  function rodadaDeInvestigacao() {
    const a = dado(6);
    const b = dado(6);
    const soma = a + b;
    const base = EVENTOS_INVESTIGACAO[soma];
    const repetido = base && cena.usados.includes(soma);
    const evento = base && !repetido ? base : SEM_EVENTO;
    const resultado = { modo: 'investigacao', dados: `2d6: ${a} + ${b} = ${soma}`, ...evento, repetido };
    if (evento.aplicar === 'alvo') resultado.alvo = sortear(agentes)?.id ?? null;
    if (evento.atributo) {
      const d10 = dado(10);
      resultado.extra = `1d10 = ${d10}: ${atributoDoFerimento(d10)}`;
    }
    mudar((c) => ({
      resultado,
      usados: base && !repetido ? [...c.usados, soma] : c.usados,
      urgencia: c.urgencia == null ? null : Math.max(0, c.urgencia - 1),
    }));
  }

  /* ---------- Perseguição ---------- */
  const marca = (id, campo, delta) => mudar((c) => {
    const atual = c.corrida[id] ?? { s: 0, f: 0 };
    return { corrida: { ...c.corrida, [id]: { ...atual, [campo]: Math.min(3, Math.max(0, atual[campo] + delta)) } } };
  });
  function rodadaDePerseguicao() {
    const d20 = dado(20);
    const evento = eventoDePerseguicao(d20);
    mudar({ resultado: { modo: 'perseguicao', dados: `d20 = ${d20}`, ...(evento ?? SEM_EVENTO), tipo: evento?.tipo, teste: evento?.teste } });
  }

  /* ---------- Furtividade ---------- */
  const visivel = (id, delta) => mudar((c) => ({ visibilidade: { ...c.visibilidade, [id]: Math.max(0, (c.visibilidade[id] ?? 0) + delta) } }));
  function rodadaDeFurtividade() {
    const d20 = dado(20);
    const evento = eventoDeFurtividade(d20);
    const alvo = evento.alvo === 'um' ? sortear(agentes)?.id ?? null : null;
    mudar({ resultado: { modo: 'furtividade', dados: `d20 = ${d20}`, ...evento, alvoId: alvo, aplicado: !evento.mudanca } });
  }
  function aplicarFurtividade() {
    const r = cena.resultado;
    mudar((c) => {
      const v = { ...c.visibilidade };
      const alvos = r.alvo === 'todos' ? agentes.map((a) => a.id) : [r.alvoId];
      alvos.filter(Boolean).forEach((id) => { v[id] = Math.max(0, (v[id] ?? 0) + r.mudanca); });
      return { visibilidade: v, resultado: { ...r, aplicado: true } };
    });
  }
  const grupo = agentes.reduce((s, a) => s + (cena.visibilidade[a.id] ?? 0), 0);

  /* ---------- Desastre ---------- */
  function rolarDesastre() {
    const d8 = dado(8);
    mudar({ resultado: { modo: 'desastre', dados: `1d8 = ${d8}`, ...DESASTRES[d8] } });
  }

  /* ---------- Medo ---------- */
  function rolarVisaoDeMedo(v) {
    const { valores, total, metade } = rolarVisao(v);
    const dano = `${v.dados[0]}d${v.dados[1]}: ${valores.join(' + ')} = ${total}`;
    const resistiu = v.resistencia === 'anula' ? 'passou: nenhum dano' : `passou: ${Math.max(1, metade)}`;
    mudar({ resultado: { modo: 'medo', dados: dano, nome: `${v.nome}: ${total} de dano mental`, texto: `Vontade DT ${v.dt} (${resistiu}). Dano mental por medo é sempre pelo menos 1, mesmo com resistência.` } });
  }
  async function trocarRegrasMedo() {
    setSalvandoMedo(true);
    try {
      onAtualizar?.(await api.atualizarCampanha(campanha.id, { regras_medo: !campanha.regras_medo }));
    } catch (e) {
      avisar({ titulo: 'Não foi possível salvar', texto: e.message });
    } finally {
      setSalvandoMedo(false);
    }
  }

  async function novaCena() {
    if (!(await confirmar({ titulo: 'Começar outra cena?', texto: 'Os contadores e eventos desta voltam ao zero.', confirmar: 'Nova cena' }))) return;
    mudar({ usados: [], corrida: {}, visibilidade: {}, urgencia: null, resultado: null });
  }

  const r = cena.resultado?.modo === cena.modo ? cena.resultado : null;

  return (
    <div className={styles.painel}>
      <div className={styles.modos} role="tablist" aria-label="Tipo de cena">
        {MODOS.map((m) => (
          <button key={m.id} type="button" role="tab" aria-selected={cena.modo === m.id} onClick={() => mudar({ modo: m.id })}>
            {m.rotulo}
          </button>
        ))}
      </div>

      {cena.modo === 'investigacao' && (
        <>
          <div className={styles.linha}>
            <span className={styles.rotulo}>Urgência</span>
            {cena.urgencia == null ? (
              <button type="button" className={styles.pequeno} onClick={() => mudar({ urgencia: 5 })}>+ Definir rodadas</button>
            ) : (
              <span className={styles.contador}>
                <button type="button" onClick={() => mudar((c) => ({ urgencia: Math.max(0, c.urgencia - 1) }))} aria-label="Menos uma rodada">−</button>
                <b data-acabou={cena.urgencia === 0 || undefined}>{cena.urgencia === 0 ? 'Acabou!' : `${cena.urgencia} rodada${cena.urgencia > 1 ? 's' : ''}`}</b>
                <button type="button" onClick={() => mudar((c) => ({ urgencia: c.urgencia + 1 }))} aria-label="Mais uma rodada">+</button>
                <button type="button" className={styles.pequeno} onClick={() => mudar({ urgencia: null })} title="Sem urgência">✕</button>
              </span>
            )}
          </div>
          <button type="button" className={styles.rolar} onClick={rodadaDeInvestigacao}>🎲 Evento da rodada (2d6)</button>
          {r && (
            <Resultado r={r}>
              {r.alvo && <p className={styles.alvo}>Agente: <b>{nomeDe(r.alvo)}</b></p>}
              {r.extra && <p className={styles.alvo}>{r.extra}</p>}
              {r.repetido && <p className={styles.nota}>Esse evento já saiu nesta cena.</p>}
            </Resultado>
          )}
          {cena.usados.length > 0 && <p className={styles.nota}>Já saíram: {cena.usados.map((n) => EVENTOS_INVESTIGACAO[n].nome).join(', ')}.</p>}
          <Lista titulo="Ações novas de investigação" itens={ACOES_INVESTIGACAO} />
        </>
      )}

      {cena.modo === 'perseguicao' && (
        <>
          <div className={styles.linha}>
            <span className={styles.rotulo}>Atletismo DT</span>
            <span className={styles.escolha} role="radiogroup" aria-label="DT da perseguição">
              {DT_PERSEGUICAO.map((x) => (
                <button key={x.dt} type="button" role="radio" aria-checked={cena.dt === x.dt} onClick={() => mudar({ dt: x.dt })} title={x.rotulo}>{x.dt}{x.dt === 25 ? '+' : ''}</button>
              ))}
            </span>
          </div>
          <p className={styles.nota}>3 sucessos antes de 3 falhas: o caçador alcança, a presa escapa.</p>
          <ul className={styles.agentes}>
            {agentes.map((a) => {
              const { s, f } = cena.corrida[a.id] ?? { s: 0, f: 0 };
              const fim = s >= 3 ? 'Conseguiu!' : f >= 3 ? 'Ficou para trás' : null;
              return (
                <li key={a.id} data-fim={fim ? (s >= 3 ? 'ok' : 'falhou') : undefined}>
                  <span className={styles.nome}>{a.nome}</span>
                  <Marcas rotulo="Sucessos" valor={s} sinal="✓" onMais={() => marca(a.id, 's', 1)} onMenos={() => marca(a.id, 's', -1)} />
                  <Marcas rotulo="Falhas" valor={f} sinal="✗" onMais={() => marca(a.id, 'f', 1)} onMenos={() => marca(a.id, 'f', -1)} />
                  {fim && <em>{fim}</em>}
                </li>
              );
            })}
          </ul>
          <button type="button" className={styles.rolar} onClick={rodadaDePerseguicao}>🎲 Evento da rodada (d20)</button>
          {r && (
            <Resultado r={r} etiqueta={r.tipo}>
              {r.teste && <p className={styles.alvo}>Teste: <b>{r.teste}</b></p>}
              {r.tipo && <p className={styles.nota}>{EFEITO_PERSEGUICAO[r.tipo]}</p>}
            </Resultado>
          )}
          <Lista titulo="Ações em perseguição" itens={ACOES_PERSEGUICAO} />
        </>
      )}

      {cena.modo === 'furtividade' && (
        <>
          <p className={styles.nota}>Com visibilidade {VISTO} ou mais no fim da rodada, o algoz vê o agente.</p>
          <ul className={styles.agentes}>
            {agentes.map((a) => {
              const v = cena.visibilidade[a.id] ?? 0;
              return (
                <li key={a.id} data-fim={v >= VISTO ? 'falhou' : undefined}>
                  <span className={styles.nome}>{a.nome}</span>
                  <span className={styles.contador}>
                    <button type="button" onClick={() => visivel(a.id, -1)} aria-label={`Menos visível: ${a.nome}`}>−</button>
                    <b>{v}</b>
                    <button type="button" onClick={() => visivel(a.id, 1)} aria-label={`Mais visível: ${a.nome}`}>+</button>
                  </span>
                  {v >= VISTO && <em>Visto!</em>}
                </li>
              );
            })}
          </ul>
          <p className={styles.nota}>Visibilidade do grupo: <b>{grupo}</b></p>
          <button type="button" className={styles.rolar} onClick={rodadaDeFurtividade}>🎲 Evento da rodada (d20)</button>
          {r && (
            <Resultado r={r}>
              {r.alvo && (
                <p className={styles.alvo}>
                  {r.alvo === 'todos' ? 'Todos' : <b>{nomeDe(r.alvoId)}</b>}
                  {r.mudanca ? ` · visibilidade ${r.mudanca > 0 ? '+' : ''}${r.mudanca}` : ''}
                </p>
              )}
              {!r.aplicado && <button type="button" className={styles.pequeno} onClick={aplicarFurtividade}>Aplicar na visibilidade</button>}
            </Resultado>
          )}
          <Lista titulo="Ações em furtividade" itens={ACOES_FURTIVIDADE.map((x) => ({ ...x, nome: `${x.nome} (${x.mudanca > 0 ? '+' : ''}${x.mudanca})` }))} />
        </>
      )}

      {cena.modo === 'desastre' && (
        <>
          <p className={styles.nota}>Para quem falha ao conjurar um ritual que não conhece.</p>
          <button type="button" className={styles.rolar} onClick={rolarDesastre}>🎲 Desastre paranormal (1d8)</button>
          {r && <Resultado r={r} />}
        </>
      )}

      {cena.modo === 'medo' && (
        <>
          <label className={styles.chave}>
            <input type="checkbox" checked={Boolean(campanha.regras_medo)} disabled={salvandoMedo} onChange={trocarRegrasMedo} />
            <span>
              <b>Regras de medo nesta campanha</b>
              <small>{campanha.regras_medo ? 'Com SAN 0, as fichas rolam efeitos de medo (sem “enlouquecendo”).' : 'Desligadas: SAN 0 segue o “enlouquecendo” do livro básico.'}</small>
            </span>
          </label>
          <p className={styles.nota}>Visão de medo: escolha o que os agentes viram para rolar o dano mental.</p>
          <div className={styles.visoes}>
            {VISOES.map((v) => (
              <button key={v.id} type="button" onClick={() => rolarVisaoDeMedo(v)} title={v.exemplo}>
                <b>{v.nome.replace('Visão ', '')}</b>
                <small>{v.dados[0]}d{v.dados[1]} · DT {v.dt}</small>
              </button>
            ))}
          </div>
          {r && <Resultado r={r} />}
          <Lista titulo="O que é cada visão" itens={[...VISOES.map((v) => ({ nome: v.nome, texto: v.exemplo })), { nome: 'Ambiente horripilante', texto: AMBIENTE_HORRIPILANTE }]} />
        </>
      )}

      {!['desastre', 'medo'].includes(cena.modo) && (
        <button type="button" className={styles.novaCena} onClick={novaCena}>↺ Nova cena</button>
      )}
      <p className={styles.fonte}>Sobrevivendo ao Horror · só você vê este painel</p>
    </div>
  );
}

function Resultado({ r, etiqueta, children }) {
  return (
    <article className={styles.resultado} aria-live="polite">
      <small>{r.dados}{etiqueta ? ` · ${etiqueta}` : ''}</small>
      <b>{r.nome}</b>
      <p>{r.texto}</p>
      {children}
    </article>
  );
}

function Marcas({ rotulo, valor, sinal, onMais, onMenos }) {
  return (
    <span className={styles.marcas} data-sinal={sinal === '✓' ? 'ok' : 'falha'}>
      <button type="button" onClick={onMenos} disabled={!valor} aria-label={`Tirar: ${rotulo}`}>−</button>
      <span aria-label={`${rotulo}: ${valor}`}>
        {[0, 1, 2].map((i) => <i key={i} data-cheio={i < valor || undefined}>{sinal}</i>)}
      </span>
      <button type="button" onClick={onMais} disabled={valor >= 3} aria-label={`Marcar: ${rotulo}`}>+</button>
    </span>
  );
}

function Lista({ titulo, itens }) {
  return (
    <details className={styles.lista}>
      <summary>{titulo}</summary>
      <ul>
        {itens.map((x) => <li key={x.nome}><b>{x.nome}.</b> {x.texto}</li>)}
      </ul>
    </details>
  );
}
