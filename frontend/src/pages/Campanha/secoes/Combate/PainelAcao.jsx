import { useEffect, useRef, useState } from 'react';
import { somDoAtaque } from '../../../../sons/efeitos';
import Seletor from '../../../../components/Seletor/Seletor';
import { useRolagem } from '../../../../components/Dados/rolagem';
import { lerFormula } from '../../../../components/Dados/formula';
import { lerDanos, nomeDoTipo, partesParaRolar } from '../../../../sistemas/ordemParanormal/danos';
import { ELEMENTOS } from '../../../../sistemas/ordemParanormal/modelo';
import { custoParanormal } from '../../../../sistemas/ordemParanormal/regras';
import {
  ataquesDe, baseDe, calcularDano, comAjuste, defesasContraDano, formulaDeResistencia, lerResistenciaDoRitual,
  periciasDe, reacoesDe, rituaisDe,
} from './acoesCombate';
import { CONDICOES, DURACOES, condicaoPorId } from './condicoes';
import { dtDoItem, efeitoDoItem, iconeDoItem, itensUsaveis, rotuloDaDt, rotuloDoRecurso, usosRestantes } from './itensEmCombate';
import MaoDeCartas from './MaoDeCartas';
import { novoId } from './regrasCombate';
import { FOLGA_DA_REACAO, SEGUNDOS_DE_REACAO, useContagem } from './reacao';
import { custoDaExecucao } from './economia';
import { resistePeloMestre, semPedido, useResistenciaDoMestre } from './resistenciaDoMestre';
import { DadosDoAtor, useDadosDoAtor } from './DadosFisicos';
import styles from './PainelAcao.module.scss';

/**
 * Uma ação de quem está na barra de turno: atacar (com reações e dano), conjurar ritual, rolar
 * perícia ou "outros" (item, ação livre, condição). As rolagens aparecem na mesa de dados 3D.
 * alvoIds / setAlvoIds vêm da arena: clicar no palco também escolhe o alvo.
 */
export default function PainelAcao(props) {
  const { ator, livro, aba } = props;
  const base = baseDe(ator, props.fichas, livro);
  return (
    // As rolagens de quem age passam pelos dados do agente (virtuais ou físicos)
    <DadosDoAtor fisico={props.fisico} noCampo={props.noCampo}>
      <div className={styles.painel}>
        {!livro && ator.catalogo && <p className={styles.ajuda}>Abrindo o bestiário…</p>}
        {aba === 'atacar' && <AbaAtaque {...props} base={base} />}
        {aba === 'ritual' && <AbaRitual {...props} base={base} />}
        {aba === 'teste' && <AbaTeste {...props} base={base} />}
        {aba === 'outros' && <AbaOutros {...props} base={base} />}
      </div>
    </DadosDoAtor>
  );
}

/* ---------- Item / Outros ---------- */
function AbaOutros(props) {
  const { mestre, escolha } = props;
  const [modo, setModo] = useState(escolha ?? 'item');
  // Veio de uma carta da mão: a carta já diz o que é, sem a troca de modo
  if (escolha) {
    return (
      <div className={styles.aba}>
        {modo === 'item' && <AbaItem {...props} />}
        {modo === 'livre' && <AbaLivre {...props} />}
        {modo === 'condicao' && <AbaCondicao {...props} />}
        {modo === 'mover' && <AbaMover {...props} />}
      </div>
    );
  }
  const modos = [
    { id: 'item', rotulo: 'Usar item' },
    { id: 'livre', rotulo: 'Ação livre' },
    mestre && props.ator?.lado === 'ameacas' && { id: 'condicao', rotulo: 'Condição' },
  ].filter(Boolean);
  return (
    <div className={styles.aba}>
      <div className={styles.segmentos} role="radiogroup" aria-label="Tipo de ação">
        {modos.map((m) => (
          <button key={m.id} type="button" role="radio" aria-checked={modo === m.id} onClick={() => setModo(m.id)}>{m.rotulo}</button>
        ))}
      </div>
      {modo === 'item' && <AbaItem {...props} />}
      {modo === 'livre' && <AbaLivre {...props} />}
      {modo === 'condicao' && <AbaCondicao {...props} />}
    </div>
  );
}

const ACOES_LIVRES = ['Padrão', 'Movimento', 'Completa', 'Livre', 'Reação'];

/*
 * Usar um item do inventário (as armas atacam pela carta Atacar). Os itens aparecem em leque de cartas;
 * os que têm efeito no livro (itensEmCombate) rolam sozinhos: cura, dano com o teste de resistência
 * de cada alvo contra a DT do item, condição em quem falhar, e o uso é descontado. Os outros ficam
 * registrados, com dano ou cura à mão se precisar.
 */
function AbaItem({
  ator, participantes, fichas, livro, rodada, vez, base, mestre, alvoIds, setAlvoIds, aplicar, mudarRecursos, onMudarFicha, onFechar,
  itemUid, pedidoResistencia, noCampo,
}) {
  const { rolar } = useRolagem();
  const dadosDoAtor = useDadosDoAtor();
  const itens = base.tipo === 'agente' ? itensUsaveis(base.dados) : [];
  // Carta de um item (aba Curas): ele já vem escolhido e o leque de itens não aparece
  const [uid, setUid] = useState(itemUid ?? itens[0]?.uid ?? '');
  const [manual, setManual] = useState({ efeito: 'nenhum', recurso: 'pv', valor: '' });
  const [feito, setFeito] = useState(null);   // resumo do que aconteceu (depois de usar)
  const item = itens.find((i) => i.uid === uid) ?? itens[0];
  const efeito = efeitoDoItem(item);
  const area = efeito?.alvos === 'varios';
  // Sem alvo escolhido: o próprio (cicatrizante) ou nenhum (granada)
  // (na área, quem usa fica de fora: a carta já começa marcando o próprio agente)
  const alvos = participantes.filter((p) => alvoIds.includes(p.id) && !(area && p.id === ator.id));
  const alvosOuEu = alvos.length ? alvos : (area ? [] : [ator]);
  const dt = efeito?.resiste ? dtDoItem(base.dados, efeito.resiste.dt) : null;
  const usos = item ? usosRestantes(item) : 0;

  // Jogador contra ameaça: a resistência dela é do mestre; o item só acontece quando ele responder
  const mestreResiste = useResistenciaDoMestre(pedidoResistencia, (respostas, id) => usarComEfeito(respostas, id));
  const doMestre = efeito?.resiste ? alvosOuEu.filter((p) => resistePeloMestre(p, mestre)) : [];
  // Usando (resistências e rolagem caindo no campo): a chave da vez; fechou o painel = para
  const sequencia = useRef(null);
  const [usando, setUsando] = useState(false);
  useEffect(() => () => { sequencia.current = null; }, []);

  if (!itens.length && !feito) {
    return <p className={styles.vazio}>{ator.ver.nome} não tem itens para usar (as armas ficam na carta Atacar).</p>;
  }

  const escolherAlvo = (id) => (area
    ? setAlvoIds(alvoIds.includes(id) ? alvoIds.filter((x) => x !== id) : [...alvoIds, id])
    : setAlvoIds([id]));

  // Desconta um uso: no último, o item sai do inventário
  function gastarUso() {
    if (!ator.fichaId || usos === Infinity) return;
    const inventario = base.dados.inventario ?? [];
    onMudarFicha(ator.fichaId, {
      inventario: usos <= 1
        ? inventario.filter((i) => i.uid !== item.uid)
        : inventario.map((i) => (i.uid === item.uid ? { ...i, usos: usos - 1 } : i)),
    });
  }

  // Antes de usar: se alguma ameaça precisa resistir, pede ao mestre e espera (nada é gasto ainda)
  function usar() {
    if (doMestre.length) {
      const { mudarDados } = mestreResiste.pedir({
        autor: ator.id, nome: item.nome, fonte: 'item', pericia: efeito.resiste.pericia, dt,
        efeito: efeito.resiste.efeito === 'metade' ? 'reduz à metade' : 'evita', alvos: doMestre.map((p) => p.id),
      });
      aplicar({ semGasto: true, mudarDados });
      return;
    }
    usarComEfeito();
  }

  /*
   * Usar o item, resolvido no campo como o ritual:
   *  1. a resistência de cada alvo cai na carta dele (Resistiu/Falhou; no virtual, todas de uma vez);
   *  2. a rolagem do item (uma só para todos, como numa explosão) cai na carta de quem usou;
   *  3. o efeito entra na hora e cada alvo mostra o que perdeu/ganhou (jogadores não veem o número
   *     das ameaças); o mestre pode desfazer o dano.
   * respostas: as resistências que o mestre rolou ({ [id]: { total, passou } }); pedidoId: o pedido a tirar.
   * Desistir no meio (ou fechar o painel): nada é gasto nem aplicado.
   */
  async function usarComEfeito(respostas = null, pedidoId = null) {
    const chave = novoId();
    sequencia.current = chave;
    setUsando(true);
    const parar = (alvoId) => {
      if (alvoId) noCampo?.marcar(alvoId, null);
      if (pedidoId) aplicar({ semGasto: true, mudarDados: semPedido(pedidoId) });
      if (sequencia.current === chave) setUsando(false);
    };
    const partes = efeito.rolar ? [{ formula: efeito.rolar, rotulo: efeito.tipoDano ? nomeDoTipo(efeito.tipoDano) : 'cura' }] : [];
    const emQuem = alvosOuEu.filter((p) => p.id !== ator.id).map((p) => (p.oculto && !mestre ? 'alguém' : p.ver.nome));
    const abertura = `${ator.ver.nome} usou ${item.nome}${emQuem.length ? ` em ${emQuem.join(', ')}` : ''}.`;
    const entradas = [[abertura, ator.oculto ? null : abertura, 'acao']];

    // 1 · Resistências
    const passaram = {};
    if (efeito.resiste) {
      const pericia = efeito.resiste.pericia.charAt(0).toUpperCase() + efeito.resiste.pericia.slice(1);
      for (const alvo of alvosOuEu) {
        if (respostas?.[alvo.id]) {
          // O mestre já rolou (e registrou) a resistência desta ameaça: aqui só o carimbo
          passaram[alvo.id] = respostas[alvo.id].passou;
          noCampo?.marcar(alvo.id, { carimbo: passaram[alvo.id] ? 'resistiu' : 'falhou', segredo: !mestre });
          continue;
        }
        const formula = formulaDeResistencia(baseDe(alvo, fichas, livro), efeito.resiste.pericia);
        const teste = await dadosDoAtor.teste(formula, {
          titulo: `Resistência de ${alvo.ver.nome} (${pericia}, DT ${dt})`, podeCancelar: !respostas, alvoId: noCampo ? alvo.id : undefined,
        });
        if (!teste || sequencia.current !== chave) return parar(!teste && alvo.id);
        const passou = teste.total >= dt;
        passaram[alvo.id] = passou;
        noCampo?.marcar(alvo.id, { teste, estilo: alvo.ver.estilo, legenda: pericia, carimbo: passou ? 'resistiu' : 'falhou' });
        const texto = `${alvo.ver.nome} rolou ${pericia}: ${teste.total} contra DT ${dt} — ${passou ? 'passou' : 'falhou'}.`;
        entradas.push([texto, alvo.oculto ? null : `${alvo.ver.nome} ${passou ? 'resistiu' : 'não resistiu'} (${pericia}).`, 'acao', passou ? 'sucesso' : 'fracasso']);
      }
    }

    // 2 · A rolagem do item, na carta de quem usou (depois que os carimbos batem)
    let rolagem = null;
    if (partes.length) {
      if (efeito.resiste && alvosOuEu.length) await esperar(1600);
      if (sequencia.current !== chave) return parar();
      rolagem = await dadosDoAtor.danos(partes, 1, { titulo: item.nome, podeCancelar: !respostas, alvoId: noCampo ? ator.id : undefined });
      if (!rolagem || sequencia.current !== chave) return parar(!rolagem && ator.id);
      const legenda = efeito.efeito === 'cura' ? 'cura' : 'dano';
      if (noCampo) noCampo.marcar(ator.id, (a) => ({ ...(a ?? {}), dano: rolagem, estilo: ator.ver.estilo, legenda }));
      else rolar({ titulo: item.nome, subtitulo: efeito.efeito === 'cura' ? 'Cura' : 'Dano', partes, tipo: 'dano', resultado: rolagem, estilo: ator.ver.estilo });
    }

    // 3 · O efeito em cada alvo
    const efeitos = [];
    const condicoes = {};   // id do alvo → condição nova
    const linhas = [];
    const perdeu = {};
    for (const alvo of alvosOuEu) {
      const nome = alvo.ver.nome;
      const passou = Boolean(passaram[alvo.id]);
      const anulou = passou && efeito.resiste?.efeito === 'anula';
      const naCarta = [];   // o que aparece em cima da carta do alvo

      if (rolagem && !anulou) {
        if (efeito.efeito === 'cura') {
          const r = mudarRecursos(alvo, { [efeito.recurso ?? 'pv']: rolagem.total }, item.nome, ator.id);
          efeitos.push(...r.efeitos);
          entradas.push(...r.entradas);
          linhas.push(`${nome}: +${rolagem.total} ${rotuloDoRecurso(efeito)}`);
          naCarta.push(`+${rolagem.total} ${rotuloDoRecurso(efeito)}`);
        } else {
          const calculo = calcularDano(rolagem.partes, defesasContraDano(baseDe(alvo, fichas, livro)), {
            metade: passou && efeito.resiste?.efeito === 'metade',
            temSan: temSan(alvo),
          });
          perdeu[alvo.id] = { pv: perdaReal(alvo, 'pv', calculo.pv), san: perdaReal(alvo, 'san', calculo.san) };
          const r = mudarRecursos(alvo, { pv: -calculo.pv, san: -calculo.san }, detalheDoDano(calculo), ator.id);
          efeitos.push(...r.efeitos);
          entradas.push(...r.entradas);
          // Jogadores não veem quanto uma ameaça perdeu (entregaria as resistências dela)
          linhas.push(secreto(alvo, mestre)
            ? `${nome}: atingido${passou ? ' (metade)' : ''}`
            : `${nome}: ${calculo.pv} PV${calculo.san ? ` e ${calculo.san} SAN` : ''}${passou ? ' (metade)' : ''}`);
          if (!secreto(alvo, mestre)) naCarta.push(textoDaPerda(calculo.pv, calculo.san));
        }
      } else if (anulou) {
        linhas.push(`${nome}: resistiu`);
      }

      if (efeito.condicao && !passou) {
        const c = efeito.condicao;
        condicoes[alvo.id] = { uid: novoId(), id: c.id, desde: rodada, rodadas: c.rodadas, origem: vez };
        const nomeCondicao = condicaoPorId(c.id)?.nome.toLowerCase() ?? c.id;
        const texto = `${nome} ficou ${nomeCondicao}${c.rodadas ? ` (${c.rodadas} rodada${c.rodadas > 1 ? 's' : ''})` : ''}.`;
        entradas.push([texto, alvo.oculto ? null : texto, 'condicao']);
        if (!rolagem) linhas.push(`${nome}: ${nomeCondicao}`);
        naCarta.push(nomeCondicao);
      }
      if (naCarta.length) noCampo?.marcar(alvo.id, (a) => ({ ...(a ?? {}), texto: naCarta.join(' · ') }));
    }

    sequencia.current = null;
    gastarUso();
    aplicar({
      efeitos,
      entradas,
      mudarDados: (d) => {
        const novo = pedidoId ? semPedido(pedidoId)(d) : d;
        return Object.keys(condicoes).length ? {
          ...novo,
          participantes: novo.participantes.map((p) => (condicoes[p.id] ? { ...p, condicoes: [...(p.condicoes ?? []), condicoes[p.id]] } : p)),
        } : novo;
      },
    });
    // Guarda o nome: o item gasto sai do inventário antes do resumo aparecer
    setUsando(false);
    setFeito({ nome: item.nome, total: rolagem?.total ?? null, linhas, perdeu });
  }

  // Mestre: devolve o dano que o item tirou de cada alvo (condições ficam: tira na carta, se precisar)
  function desfazer() {
    const efeitos = [];
    const entradas = [];
    for (const [id, p] of Object.entries(feito.perdeu)) {
      const alvo = participantes.find((x) => x.id === id);   // o PV de agora, não o de quando usou
      if (!alvo) continue;
      const r = mudarRecursos(alvo, { pv: p.pv, san: p.san }, `${feito.nome} desfeito pelo mestre`, ator.id);
      efeitos.push(...r.efeitos);
      entradas.push(...r.entradas);
    }
    aplicar({ efeitos, entradas });
    setFeito((f) => ({ ...f, desfeito: true }));
  }

  // Item sem efeito no livro: registra; dano ou cura à mão, se precisar
  function usarSemEfeito() {
    const alvo = alvosOuEu[0];
    const n = Math.abs(Number(manual.valor) || 0);
    const emQuem = alvo && alvo.id !== ator.id ? ` em ${alvo.ver.nome}` : '';
    const texto = `${ator.ver.nome} usou ${item.nome}${emQuem}.`;
    const entradas = [[texto, ator.oculto ? null : texto, 'acao']];
    let efeitos = [];
    if (manual.efeito !== 'nenhum' && n && alvo) {
      const r = mudarRecursos(alvo, { [manual.recurso]: manual.efeito === 'cura' ? n : -n }, item.nome, ator.id);
      efeitos = r.efeitos;
      entradas.push(...r.entradas);
    }
    aplicar({ efeitos, entradas });
    onFechar();
  }

  // As cartas dos itens: ícone, nome e o efeito resumido
  const cartas = itens.map((i) => {
    const e = efeitoDoItem(i);
    const u = usosRestantes(i);
    const resumo = e
      ? [e.rolar && `${e.rolar}${e.efeito === 'cura' ? ` ${rotuloDoRecurso(e)}` : ''}`, e.condicao && condicaoPorId(e.condicao.id)?.nome, e.alvos === 'varios' && 'área']
        .filter(Boolean).join(' · ')
      : 'registrar';
    return {
      id: i.uid,
      tipo: u > 1 && u !== Infinity ? `${u} usos` : (e ? 'Item' : 'Equipamento'),
      nome: i.nome,
      detalhe: resumo,
      icone: iconeDoItem(i),
      tom: e?.efeito === 'dano' ? 'ataque' : e?.efeito === 'condicao' ? 'condicao' : 'item',
    };
  });

  if (feito) {
    return (
      <div className={styles.resultado} data-tom="acerto">
        <div className={styles.placar}>
          {feito.total != null && <b>{feito.total}</b>}
          <span>{feito.nome}</span>
        </div>
        {feito.linhas.length > 0 && <ul className={styles.listaItem}>{feito.linhas.map((l) => <li key={l}>{l}</li>)}</ul>}
        <div className={styles.rodape}>
          {mestre && Object.keys(feito.perdeu ?? {}).length > 0 && !feito.desfeito && (
            <button type="button" className={styles.discreto} onClick={desfazer} title="Devolve o PV/SAN que o item tirou">Desfazer dano</button>
          )}
          {feito.desfeito && <span className={styles.ajuda}>Dano desfeito.</span>}
          <button type="button" className={styles.primario} data-atalho="x" onClick={onFechar}>Fechar</button>
        </div>
      </div>
    );
  }

  return (
    <>
      {!itemUid && (
        <div className={styles.maoDeItens}>
          <MaoDeCartas cartas={cartas} selecionada={item.uid} onJogar={(c) => c && setUid(c.id)} />
        </div>
      )}

      <div className={styles.detalheItem}>
        <b>{item.nome}</b>
        {item.descricao && <TextoRecolhido className={styles.ajuda}>{item.descricao}</TextoRecolhido>}
        {efeito?.resiste && (
          <small className={styles.ajuda}>
            {efeito.resiste.pericia.charAt(0).toUpperCase() + efeito.resiste.pericia.slice(1)} {rotuloDaDt(efeito.resiste.dt)} = {dt}
            {efeito.resiste.efeito === 'metade' ? ' (reduz à metade)' : ' (evita)'}
          </small>
        )}
      </div>

      <div className={styles.campo}>
        <span>
          {area ? 'Quem está na área' : 'Em quem'} <small>{area ? '(clique em cada um)' : '(ou clique no palco)'}</small>
        </span>
        <EscolherAlvos lista={participantes} selecionados={alvosOuEu.map((p) => p.id)} mestre={mestre} onEscolher={escolherAlvo} />
      </div>

      {!efeito && (
        <div className={styles.campo}>
          <span>Dano ou cura à mão <small>(opcional)</small></span>
          <div className={styles.segmentos} role="radiogroup" aria-label="Efeito">
            {[['nenhum', 'Só registrar'], ['cura', 'Cura'], ['dano', 'Dano']].map(([id, r]) => (
              <button key={id} type="button" role="radio" aria-checked={manual.efeito === id} onClick={() => setManual({ ...manual, efeito: id })}>{r}</button>
            ))}
          </div>
          {manual.efeito !== 'nenhum' && (
            <div className={styles.rodape}>
              <div className={styles.segmentos} role="radiogroup" aria-label="Recurso">
                {alvosOuEu[0]?.ver.recursos.map((r) => (
                  <button key={r.id} type="button" role="radio" aria-checked={manual.recurso === r.id} onClick={() => setManual({ ...manual, recurso: r.id })}>{r.sigla}</button>
                ))}
              </div>
              <Numero rotulo="Quanto" valor={manual.valor} min={0} onMudar={(v) => setManual({ ...manual, valor: v })} />
            </div>
          )}
        </div>
      )}

      <div className={styles.rodape}>
        {mestreResiste.esperando ? (
          <EsperaDoMestre
            alvos={doMestre}
            respostas={mestreResiste.pedido?.respostas}
            onCancelar={() => aplicar({ semGasto: true, mudarDados: mestreResiste.cancelar() })}
          />
        ) : usando ? (
          <p className={styles.ajuda}>{dadosDoAtor.fisico ? 'Toque nos dados que saíram, embaixo do campo.' : 'Rolando…'}</p>
        ) : efeito
          ? (
            <button type="button" className={styles.grande} data-atalho="x" onClick={usar} disabled={!alvosOuEu.length}>
              {alvosOuEu.length ? `Usar ${item.nome}` : 'Escolha quem está na área'}
            </button>
          )
          : <button type="button" className={styles.grande} data-atalho="x" onClick={usarSemEfeito}>Usar {item.nome}</button>}
      </div>
    </>
  );
}

// Ação livre: o que o personagem faz, em texto, direto no registro
function AbaLivre({ ator, aplicar, onFechar }) {
  const [texto, setTexto] = useState('');
  const [tipo, setTipo] = useState('Padrão');

  function registrar(e) {
    e.preventDefault();
    const t = texto.trim();
    if (!t) return;
    const linha = `${ator.ver.nome} (${tipo.toLowerCase()}): ${t}`;
    // Gasta a ação do tipo escolhido (Livre e Reação não gastam)
    aplicar({ entradas: [[linha, ator.oculto ? null : linha, 'acao']], custo: custoDaExecucao(tipo) });
    onFechar();
  }

  return (
    <form className={styles.aba} onSubmit={registrar}>
      <label className={styles.campo}>
        <span>O que {ator.ver.nome} faz</span>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: derruba a estante na porta" maxLength={140} autoFocus />
      </label>
      <div className={styles.segmentos} role="radiogroup" aria-label="Tipo de ação">
        {ACOES_LIVRES.map((a) => (
          <button key={a} type="button" role="radio" aria-checked={tipo === a} onClick={() => setTipo(a)}>{a}</button>
        ))}
      </div>
      <div className={styles.rodape}>
        <button type="submit" className={styles.grande} data-atalho="x" disabled={!texto.trim()}>Registrar ação</button>
      </div>
    </form>
  );
}

// Mover: gasta a ação de movimento (andar, levantar, sacar uma arma...), com uma nota opcional
const MOVIMENTOS = ['Anda', 'Levanta', 'Saca uma arma', 'Abre uma porta'];
// Ações que só valem com um teste: gastam o movimento e ficam pendentes até o mestre julgar o resultado
const COM_TESTE = [
  { id: 'esconder', rotulo: 'Se esconde', verbo: 'tenta se esconder', pericia: 'Furtividade' },
  { id: 'fugir', rotulo: 'Foge', verbo: 'tenta fugir', pericia: 'Atletismo ou Acrobacia' },
  { id: 'empurrar', rotulo: 'Empurra / agarra', verbo: 'tenta empurrar ou agarrar', pericia: 'Atletismo' },
];

function AbaMover({ ator, aplicar, onFechar }) {
  const [texto, setTexto] = useState('');

  function mover(o) {
    const que = (o ?? texto).trim();
    const linha = `${ator.ver.nome} se moveu${que ? `: ${que.charAt(0).toLowerCase()}${que.slice(1)}` : ''}.`;
    aplicar({ entradas: [[linha, ator.oculto ? null : linha, 'acao']] });
    onFechar();
  }

  // Tentativa: gasta o movimento agora; o teste é rolado na carta Perícia e o mestre diz se funcionou
  function tentar(t) {
    const linha = `${ator.ver.nome} ${t.verbo} (teste de ${t.pericia}). Aguardando o mestre.`;
    aplicar({ entradas: [[linha, ator.oculto ? null : linha, 'acao', null, { pendente: true, quem: ator.ver.nome, acao: t.verbo, pericia: t.pericia }]] });
    onFechar();
  }

  return (
    <form className={styles.aba} onSubmit={(e) => { e.preventDefault(); mover(); }}>
      <div className={styles.segmentos} aria-label="Movimentos comuns">
        {MOVIMENTOS.map((m) => <button key={m} type="button" onClick={() => mover(m)}>{m}</button>)}
      </div>
      <div className={styles.segmentos} aria-label="Exigem teste">
        {COM_TESTE.map((t) => <button key={t.id} type="button" onClick={() => tentar(t)} title={`Exige teste de ${t.pericia}; o mestre decide`}>{t.rotulo} · teste</button>)}
      </div>
      <label className={styles.campo}>
        <span>Ou descreva <small>(opcional)</small></span>
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Ex.: corre até a porta dos fundos" maxLength={120} />
      </label>
      <div className={styles.rodape}>
        <button type="submit" className={styles.grande} data-atalho="x">Mover</button>
      </div>
    </form>
  );
}

/* ---------- Comum ---------- */
// Escolher alvo(s): mini-retratos (o palco faz o mesmo)
// ladoDeQuemAge: no ataque, os aliados (do mesmo lado) ficam escondidos atrás de "mostrar aliados"
// (a não ser que um deles já esteja escolhido, pelo campo)
function EscolherAlvos({ lista, selecionados, onEscolher, mestre, ladoDeQuemAge = null }) {
  const [comAliados, setComAliados] = useState(false);
  const aliados = ladoDeQuemAge ? lista.filter((p) => p.lado === ladoDeQuemAge) : [];
  const mostrar = !aliados.length || comAliados || aliados.some((p) => selecionados.includes(p.id))
    ? lista
    : lista.filter((p) => p.lado !== ladoDeQuemAge);
  return (
    <div className={styles.alvos} role="group" aria-label="Alvo">
      {mostrar.map((p) => (
        <button
          key={p.id}
          type="button"
          data-lado={p.lado}
          aria-pressed={selecionados.includes(p.id)}
          onClick={() => onEscolher(p.id)}
        >
          <span className={styles.miniRetrato}>
            {p.ver.imagem && p.lado !== 'ameacas' ? <img src={p.ver.imagem} alt="" /> : p.ver.nome.charAt(0)}
          </span>
          {p.ver.nome}{mestre && p.oculto ? ' (oculto)' : ''}
        </button>
      ))}
      {mostrar.length < lista.length && (
        <button type="button" className={styles.verAliados} onClick={() => setComAliados(true)}>
          mostrar aliados ({aliados.length})
        </button>
      )}
    </div>
  );
}

// Lista curta de opções em botões (ataques, rituais)
function Opcoes({ rotulo, opcoes, valor, onMudar }) {
  return (
    <div className={styles.opcoes} role="radiogroup" aria-label={rotulo}>
      {opcoes.map((o) => (
        <button key={o.valor} type="button" role="radio" aria-checked={valor === o.valor} disabled={o.desativado} onClick={() => onMudar(o.valor)}>
          <b>{o.rotulo}</b>
          {o.detalhe && <small>{o.detalhe}</small>}
        </button>
      ))}
    </div>
  );
}

const pvDe = (p) => p.ver.recursos.find((r) => r.id === 'pv');
const caido = (p) => (pvDe(p)?.maximo ?? 0) > 0 && pvDe(p)?.atual === 0;
const temSan = (p) => p.ver.recursos.some((r) => r.id === 'san');
// Visão Jogadores: números das ameaças (Defesa, resistências, testes) ficam escondidos
const secreto = (p, mestre) => !mestre && p?.lado === 'ameacas';

const esperar = (ms) => new Promise((ok) => { setTimeout(ok, ms); });

// O que de fato sai do PV/SAN de alguém (não passa de zero; o temporário gasta primeiro)
function perdaReal(alvo, recursoId, qtd) {
  const r = alvo.ver.recursos.find((x) => x.id === recursoId);
  return Math.min(r?.atual ?? 0, Math.max(0, (Number(qtd) || 0) - (r?.temporario ?? 0)));
}

// "−8 PV", "−8 PV −2 SAN" ou "sem dano" (o que aparece em cima da carta do alvo)
const textoDaPerda = (pv, san) => [pv ? `−${pv} PV` : '', san ? `−${san} SAN` : ''].filter(Boolean).join(' ') || 'sem dano';

// Texto longo que, no celular, fica em 2 linhas com "ver texto" (no computador aparece inteiro)
function TextoRecolhido({ children, className }) {
  const [aberto, setAberto] = useState(false);
  const longo = typeof children === 'string' && children.length > 110;
  if (!longo) return <p className={className}>{children}</p>;
  return (
    <div className={styles.recolhivel} data-aberto={aberto || undefined}>
      <p className={className}>{children}</p>
      <button type="button" className={styles.verTexto} onClick={() => setAberto((v) => !v)}>
        {aberto ? 'mostrar menos' : 'ver texto'}
      </button>
    </div>
  );
}

// Jogador esperando o mestre rolar a resistência das ameaças (sem limite de tempo; dá para desistir)
function EsperaDoMestre({ alvos, respostas, onCancelar }) {
  return (
    <div className={styles.esperaMestre} role="status">
      <span className={styles.esperaPonto} aria-hidden="true" />
      <div>
        <b>Aguardando o mestre…</b>
        <small>
          Ele rola a resistência de {alvos.map((p) => `${p.ver.nome}${respostas?.[p.id] ? ' ✓' : ''}`).join(', ')}.
        </small>
      </div>
      <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
    </div>
  );
}

function Numero({ rotulo, valor, onMudar, min }) {
  return (
    <label className={styles.numero}>
      <span>{rotulo}</span>
      <input
        type="number"
        inputMode="numeric"
        min={min}
        value={valor}
        onChange={(e) => onMudar(e.target.value === '' ? '' : Number(e.target.value))}
      />
    </label>
  );
}

// Linhas da conta do dano: "12 corte · RD 5 → 7"
function ContaDoDano({ calculo }) {
  return (
    <ul className={styles.conta}>
      {calculo.linhas.map((l, i) => (
        <li key={i}>
          <b>{l.bruto}</b> <span>{l.rotulo}</span>
          {l.notas.length > 0 && <small>{l.notas.join(' · ')}</small>}
          <i>→ {l.final}</i>
        </li>
      ))}
      {calculo.bloqueado > 0 && <li><span>Bloqueio</span><i>−{calculo.bloqueado}</i></li>}
    </ul>
  );
}

const detalheDoDano = (calculo) => calculo.linhas
  .map((l) => `${l.bruto} ${l.rotulo}${l.notas.length ? ` (${l.notas.join(', ')})` : ''}`)
  .concat(calculo.bloqueado ? [`bloqueio −${calculo.bloqueado}`] : [])
  .join(' + ');

// Quem atacou espera a reação do jogador: contagem e, para o mestre, responder no lugar dele
function EsperaDaReacao({ chave, nome, esquiva, bloqueio, onResponder, onCancelar }) {
  const faltam = useContagem(chave);
  return (
    <div className={styles.espera} role="status" aria-live="polite">
      <div className={styles.esperaTopo}>
        <span>Aguardando a reação de <b>{nome}</b>…</span>
        <strong>{faltam}s</strong>
      </div>
      <i className={styles.esperaBarra} style={{ '--total': `${SEGUNDOS_DE_REACAO}s` }} key={chave} />
      <div className={styles.esperaBotoes}>
        <small>Responder por {nome}:</small>
        {esquiva != null && <button type="button" onClick={() => onResponder('esquiva')}>Esquiva +{esquiva}</button>}
        {bloqueio != null && <button type="button" onClick={() => onResponder('bloqueio')}>Bloqueio RD {bloqueio}</button>}
        <button type="button" onClick={() => onResponder('nenhuma')}>Toma</button>
        <button type="button" className={styles.esperaCancelar} onClick={onCancelar}>Cancelar ataque</button>
      </div>
    </div>
  );
}

/* ---------- Atacar ---------- */
function AbaAtaque({
  ator, participantes, fichas, livro, rodada, base, mestre, alvoIds, setAlvoIds, aplicar, mudarRecursos, onFechar, escolha,
  pedidoReacao, noCampo, emboscada,
}) {
  const dadosDoAtor = useDadosDoAtor();
  const furtivoNoGolpe = useRef(false);   // decidido na hora do ataque (o agente sai do esconderijo ao atacar)
  // O resultado aparece em cima da carta do alvo, no campo (sem a janela de dados cobrindo)
  const campo = noCampo ?? { mostrar: () => {} };
  // O dano que vem sozinho depois do acerto só sai se este ataque ainda vale (painel aberto, resultado não virado)
  const ataqueVivo = useRef(null);
  useEffect(() => () => { ataqueVivo.current = null; }, []);
  const ataques = ataquesDe(base);
  const outros = participantes.filter((p) => p.id !== ator.id);
  const [ataqueId, setAtaqueId] = useState(escolha ?? ataques[0]?.id ?? '');
  // Reação e resultado valem para o alvo em que foram escolhidos (trocar o alvo no palco recomeça)
  const [reacaoDe, setReacaoDe] = useState({ alvoId: null, tipo: 'nenhuma' });
  const [ajuste, setAjuste] = useState('');
  const [rolado, setRolado] = useState(null);
  const [dano, setDano] = useState(null);
  // Pedido de reação mandado ao jogador do alvo: { id, alvoId } enquanto espera a resposta
  const [esperando, setEsperando] = useState(null);

  const ataque = ataques.find((a) => a.id === ataqueId) ?? ataques[0];
  const alvoId = alvoIds[0];
  const alvo = outros.find((p) => p.id === alvoId);
  const reacao = reacaoDe.alvoId === alvoId ? reacaoDe.tipo : 'nenhuma';
  const setReacao = (tipo) => setReacaoDe({ alvoId, tipo });
  const resultado = rolado?.alvoId === alvoId ? rolado : null;
  const setResultado = (r) => setRolado(r && { ...r, alvoId });
  const baseAlvo = alvo ? baseDe(alvo, fichas, livro) : null;
  const reacoes = baseAlvo ? reacoesDe(baseAlvo) : { esquiva: null, bloqueio: null };
  const jaReagiu = alvo?.reacao === rodada;
  const escondido = secreto(alvo, mestre);

  // Reações que valem contra este ataque (Bloqueio só corpo a corpo)
  const podeEsquivar = Boolean(reacoes.esquiva) && !jaReagiu;
  const podeBloquear = Boolean(reacoes.bloqueio) && !jaReagiu && ataque?.corpo !== false;
  // Ameaça atacando agente que pode reagir: quem decide é o jogador (na tela dele, com tempo)
  const perguntaAoJogador = ator.lado !== 'agentes' && alvo?.lado === 'agentes' && (podeEsquivar || podeBloquear);

  // A resposta chegou (ou o mestre respondeu por ele, ou o tempo acabou): rola o ataque com ela
  const respondida = esperando && pedidoReacao?.id === esperando.id ? pedidoReacao.escolha : null;
  useEffect(() => {
    if (respondida) rolarAtaque(respondida, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage só à resposta
  }, [respondida]);

  useEffect(() => {
    if (!esperando) return undefined;
    // Folga além do tempo do jogador (a contagem dele começa quando o pedido chega na tela dele):
    // a resposta do último instante ainda chega antes daqui
    const fim = setTimeout(() => rolarAtaque('nenhuma', true, true), (SEGUNDOS_DE_REACAO + FOLGA_DA_REACAO) * 1000);
    return () => clearTimeout(fim);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- um prazo por pedido
  }, [esperando?.id]);

  function pedirReacao() {
    if (!ataque || !alvo) return;
    const id = novoId();
    setEsperando({ id, alvoId: alvo.id });
    aplicar({
      semGasto: true,   // a ação só é gasta quando o ataque rolar (dá para cancelar antes)
      mudarDados: (d) => ({
        ...d,
        pedidoReacao: {
          id,
          criado: Date.now(),
          autor: ator.id,
          alvo: alvo.id,
          ataque: ataque.nome,
          arma: ataque.arma ?? null,
          esquiva: podeEsquivar ? reacoes.esquiva.bonus : null,
          bloqueio: podeBloquear ? reacoes.bloqueio.rd : null,
          escolha: null,
        },
      }),
    });
  }

  // O mestre responde no lugar do jogador (ou desiste de esperar)
  function responderPeloJogador(tipo) {
    rolarAtaque(tipo, true);
  }

  /*
   * tipo: a reação escolhida (senão, a marcada no painel); doPedido: fecha o pedido aberto;
   * semResposta: o tempo acabou e o jogador não respondeu
   */
  async function rolarAtaque(tipo = reacao, doPedido = false, semResposta = false) {
    if (!ataque || !alvo) return;
    furtivoNoGolpe.current = Boolean(emboscada?.(alvo));
    if (doPedido) {
      if (!esperando) return;
      setEsperando(null);
      setReacao(tipo);
    }
    const reacao = tipo;
    const formula = comAjuste(ataque.formula, Number(ajuste) || 0);
    // Depois da reação do alvo não dá para desistir (o pedido já se fechou)
    const chave = novoId();
    ataqueVivo.current = chave;
    campo.mostrar({ alvoId: alvo.id, chave, estilo: ator.ver.estilo });
    const teste = await dadosDoAtor.teste(formula, { titulo: `${ataque.nome} → ${alvo.ver.nome}`, podeCancelar: !doPedido, alvoId: alvo.id });
    if (!teste) { campo.mostrar(null); return; }
    const esquiva = reacao === 'esquiva' && reacoes.esquiva ? reacoes.esquiva.bonus : 0;
    const defesa = Number(alvo.ver.defesa) + esquiva;
    const acertou = teste.total >= defesa;
    const critico = acertou && teste.natural >= (ataque.critico?.margem ?? 20);
    setResultado({ teste, defesa, acertou, critico, formula });
    // Acertou com dano: já fica "rolando" (sem o botão "Rolar dano" na pausa até o dano cair)
    setDano(acertou && ataque.partes.length ? { rolando: true } : null);

    // Os dados caem em cima da carta do alvo e o carimbo marca o resultado
    campo.mostrar({ alvoId: alvo.id, chave, estilo: ator.ver.estilo, teste, carimbo: critico ? 'critico' : acertou ? 'acerto' : 'falha' });

    let reagiu = reacao !== 'nenhuma' ? ` (${reacao})` : '';
    if (doPedido && reacao === 'nenhuma') reagiu = semResposta ? ' (não reagiu a tempo)' : ' (tomou o golpe)';
    // A rolagem no registro: "21 (1d20+5, d20 16)"; os jogadores veem a dos agentes, nunca a Defesa das ameaças
    const rolagem = `${teste.total} (${formula}, d20 ${teste.natural})`;
    // O mestre vê quem rolou na mesa de verdade
    const texto = `${ator.ver.nome} atacou ${alvo.ver.nome} com ${ataque.nome}: ${rolagem}${teste.fisico ? ' · dados físicos' : ''} contra Defesa ${defesa}${reagiu}.`;
    const nomeAlvo = alvo.oculto ? 'alguém' : alvo.ver.nome;
    let jogadores = `${ator.ver.nome} atacou ${nomeAlvo} com ${ataque.nome}${ator.lado === 'agentes' ? `: ${rolagem}` : ''}${reagiu}.`;
    if (ator.oculto) jogadores = null;
    aplicar({
      entradas: [[texto, jogadores, 'ataque', critico ? 'critico' : acertou ? 'acerto' : 'falha', {
        autor: ator.id, alvo: alvo.id, resultado: critico ? 'critico' : acertou ? 'acerto' : 'falha', som: somDoAtaque(ataque),
      }]],
      mudarDados: (d) => {
        const { pedidoReacao: _pedido, ...semPedido } = d;   // o pedido (se houve) se fecha aqui
        return reacao === 'nenhuma' ? semPedido : {
          ...semPedido, participantes: d.participantes.map((p) => (p.id === alvo.id ? { ...p, reacao: rodada } : p)),
        };
      },
    });

    // Acertou: o dano vem em seguida, sem outro toque (o carimbo aparece antes; no físico, pede os dados)
    if (acertou && ataque.partes.length) {
      await new Promise((ok) => { setTimeout(ok, 1700); });   // os dados param e o carimbo bate (~1,4 s)
      if (ataqueVivo.current !== chave) return;   // fechou o painel ou o mestre virou o resultado
      rolarDano({ critico, reacao, chave });
    }
  }

  // Desistir do ataque enquanto espera: o pedido some da tela do jogador
  function cancelarPedido() {
    setEsperando(null);
    aplicar({ semGasto: true, mudarDados: ({ pedidoReacao: _pedido, ...d }) => d });
  }

  // Logo depois do ataque (opcoes) ou pelo botão "Rolar dano" (sem opcoes: o resultado na tela)
  async function rolarDano(opcoes = null) {
    const critico = opcoes ? opcoes.critico : resultado.critico;
    const reacaoUsada = opcoes ? opcoes.reacao : reacao;
    const chave = opcoes?.chave ?? novoId();
    const mult = critico ? ataque.critico?.mult ?? 2 : 1;
    setDano({ rolando: true });
    const partesDoGolpe = furtivoNoGolpe.current ? [...ataque.partes, { formula: '2d6', rotulo: 'furtivo' }] : ataque.partes;
    const rolagem = await dadosDoAtor.danos(partesDoGolpe, mult, { titulo: `Dano de ${ataque.nome}${furtivoNoGolpe.current ? ' (furtivo)' : ''}`, alvoId: alvo.id });
    if (!rolagem) { setDano(null); return; }   // desistiu no físico: fica o botão "Rolar dano"
    const calculo = calcularDano(rolagem.partes, defesasContraDano(baseAlvo), {
      rdExtra: reacaoUsada === 'bloqueio' && reacoes.bloqueio && ataque.corpo !== false ? reacoes.bloqueio.rd : 0,
      temSan: temSan(alvo),
    });
    if (opcoes && ataqueVivo.current !== chave) return;   // fechou o painel enquanto digitava
    ataqueVivo.current = null;
    campo.mostrar((a) => ({ ...(a ?? {}), alvoId: alvo.id, chave, estilo: ator.ver.estilo, dano: rolagem, pedido: null }));
    // O dano entra sozinho para todos (as resistências são descontadas por trás); o mestre pode desfazer.
    // Guarda o que de fato saiu do PV/SAN normal (não passa de zero; o temporário gasta primeiro)
    const perdido = (rid, qtd) => {
      const r = alvo.ver.recursos.find((x) => x.id === rid);
      return Math.min(r?.atual ?? 0, Math.max(0, qtd - (r?.temporario ?? 0)));
    };
    const perdeu = { pv: perdido('pv', calculo.pv), san: perdido('san', calculo.san) };
    aplicar(mudarRecursos(alvo, { pv: -calculo.pv, san: -calculo.san }, detalheDoDano(calculo), ator.id));
    setDano({ aplicado: true, total: rolagem.total, calculo, mult, perdeu });
  }

  // Mestre: devolve o que o golpe tirou (o PV/SAN volta e o registro anota)
  function desfazer() {
    aplicar(mudarRecursos(alvo, { pv: dano.perdeu.pv, san: dano.perdeu.san }, 'golpe desfeito pelo mestre', ator.id));
    setDano({ ...dano, desfeito: true });
  }

  if (!ataques.length) {
    return (
      <p className={styles.vazio}>
        {ator.ver.nome} não tem ataques na ficha. Use o dano à mão na carta, ou cadastre os ataques na ficha.
      </p>
    );
  }

  return (
    <div className={styles.aba}>
      {escolha && ataque ? (
        <p className={styles.ajuda}>
          {[
            ataque.testePadrao ? `${ataque.formula} (sem teste na ficha: usando ${ataque.testePadrao})` : ataque.formula,
            ataque.partes.map((p) => `${p.formula} ${p.rotulo}`).join(' + ') || 'sem dano',
            ataque.alcance,
          ].filter(Boolean).join(' · ')}
        </p>
      ) : (
      <div className={styles.campo}>
        <span>1 · Com o quê</span>
        <Opcoes
          rotulo="Ataque"
          valor={ataque?.id}
          opcoes={ataques.map((a) => ({
            valor: a.id,
            rotulo: a.nome,
            detalhe: [
              a.testePadrao ? `${a.formula} (sem teste na ficha: usando ${a.testePadrao})` : a.formula,
              a.partes.map((p) => `${p.formula} ${p.rotulo}`).join(' + ') || 'sem dano',
              a.alcance,
            ].filter(Boolean).join(' · '),
          }))}
          onMudar={(v) => { setAtaqueId(v); setResultado(null); setDano(null); }}
        />
      </div>
      )}

      <div className={styles.campo}>
        <span>Em quem <small>(ou clique na carta no campo)</small></span>
        <EscolherAlvos
          lista={outros}
          selecionados={alvoIds}
          mestre={mestre}
          ladoDeQuemAge={ator.lado}
          onEscolher={(id) => { setAlvoIds([id]); setDano(null); }}
        />
        {alvo && (
          <small className={styles.ajuda}>
            {[
              escondido ? null : `Defesa ${alvo.ver.defesa}`,
              (alvo.condicoes ?? []).map((c) => condicaoPorId(c.id)?.nome).join(', ') || null,
            ].filter(Boolean).join(' · ')}
          </small>
        )}
      </div>

      {(reacoes.esquiva || reacoes.bloqueio) && !resultado && !perguntaAoJogador && (
        <div className={styles.campo}>
          <span>Reação de {alvo.ver.nome}{jaReagiu ? ' (já reagiu nesta rodada)' : ''}</span>
          <div className={styles.segmentos} role="radiogroup" aria-label="Reação">
            <button type="button" role="radio" aria-checked={reacao === 'nenhuma'} onClick={() => setReacao('nenhuma')}>Nenhuma</button>
            {reacoes.esquiva && (
              <button type="button" role="radio" aria-checked={reacao === 'esquiva'} disabled={jaReagiu} onClick={() => setReacao('esquiva')}>
                Esquiva (+{reacoes.esquiva.bonus} Defesa)
              </button>
            )}
            {reacoes.bloqueio && (
              <button type="button" role="radio" aria-checked={reacao === 'bloqueio'} disabled={jaReagiu || ataque?.corpo === false} onClick={() => setReacao('bloqueio')}>
                Bloqueio (RD {reacoes.bloqueio.rd}{ataque?.corpo == null ? ', só corpo a corpo' : ''})
              </button>
            )}
          </div>
        </div>
      )}

      {!resultado && esperando && (
        <EsperaDaReacao
          chave={esperando.id}
          nome={alvo?.ver.nome ?? 'o alvo'}
          esquiva={podeEsquivar ? reacoes.esquiva.bonus : null}
          bloqueio={podeBloquear ? reacoes.bloqueio.rd : null}
          onResponder={responderPeloJogador}
          onCancelar={cancelarPedido}
        />
      )}

      {!resultado && !esperando && (
        <div className={styles.rodape}>
          {mestre && <Numero rotulo="Ajuste no teste" valor={ajuste} onMudar={setAjuste} />}
          <button
            type="button"
            className={styles.grande} data-atalho="x"
            onClick={() => (perguntaAoJogador ? pedirReacao() : rolarAtaque())}
            disabled={!ataque || !alvo}
          >
            {alvo ? `Atacar ${alvo.ver.nome}` : 'Escolha o alvo'}
          </button>
        </div>
      )}
      {!resultado && !esperando && perguntaAoJogador && (
        <small className={styles.ajuda}>{alvo.ver.nome} vai escolher se esquiva, bloqueia ou toma o golpe ({SEGUNDOS_DE_REACAO} s).</small>
      )}

      {resultado && (
        <div className={styles.resultado} data-tom={resultado.acertou ? 'acerto' : 'falha'}>
          <div className={styles.placar}>
            <b>{resultado.teste.total}</b>
            {!escondido && <span>contra Defesa {resultado.defesa}</span>}
            <em className={styles.carimbo} data-tom={resultado.critico ? 'critico' : resultado.acertou ? 'acerto' : 'falha'}>
              {resultado.critico ? 'Crítico' : resultado.acertou ? 'Acerto' : 'Falha'}
            </em>
          </div>
          {/* Mestre: antes do dano, pode virar o resultado */}
          {mestre && !dano && (
            <button
              type="button"
              className={styles.discreto}
              onClick={() => { ataqueVivo.current = null; setResultado({ ...resultado, acertou: !resultado.acertou, critico: false }); setDano(null); }}
            >
              Contar como {resultado.acertou ? 'falha' : 'acerto'}
            </button>
          )}

          {/* O dano vem sozinho logo depois do acerto; o botão fica para quem desistiu no físico (ou virou o resultado) */}
          {resultado.acertou && !dano && (
            ataque.partes.length
              ? <button type="button" className={styles.grande} data-atalho="x" onClick={() => rolarDano()}>Rolar dano{resultado.critico ? ` ×${ataque.critico?.mult ?? 2}` : ''}</button>
              : <p className={styles.ajuda}>Este ataque não tem dano cadastrado: use o dano à mão na carta do alvo.</p>
          )}

          {dano?.rolando && <p className={styles.ajuda}>{dadosDoAtor.fisico ? 'Toque no dano que saiu, embaixo do campo.' : 'Rolando o dano…'}</p>}

          {dano?.aplicado && (
            <div className={styles.dano}>
              {/* O mestre vê a conta (rolado → resistências → o que saiu); o jogador, só o que rolou */}
              {mestre ? <ContaDoDano calculo={dano.calculo} /> : <span className={styles.ajuda}>{dano.total} de dano{dano.mult > 1 ? ` (crítico ×${dano.mult})` : ''}.</span>}
              <div className={styles.rodape}>
                {mestre && !dano.desfeito && (
                  <button type="button" className={styles.discreto} onClick={desfazer} title="Devolve o PV/SAN que o golpe tirou">Desfazer golpe</button>
                )}
                {dano.desfeito && <span className={styles.ajuda}>Golpe desfeito. Use o dano à mão na carta, se precisar.</span>}
                <button type="button" className={styles.primario} data-atalho="x" onClick={onFechar}>Fechar</button>
              </div>
            </div>
          )}

          {!resultado.acertou && <button type="button" className={styles.secundario} onClick={onFechar}>Fechar</button>}
        </div>
      )}
    </div>
  );
}

/* ---------- Ritual ---------- */
function AbaRitual({
  ator, participantes, fichas, livro, base, mestre, alvoIds, setAlvoIds, aplicar, mudarRecursos, onFechar, escolha,
  pedidoResistencia, noCampo,
}) {
  const { rolar } = useRolagem();
  const dadosDoAtor = useDadosDoAtor();
  const rituais = rituaisDe(base, livro);
  const [ritualId, setRitualId] = useState(escolha ?? rituais[0]?.id ?? '');
  const ritual = rituais.find((r) => r.id === ritualId) ?? rituais[0];
  const [formaId, setFormaId] = useState('basico');
  const forma = ritual?.formas.find((f) => f.id === formaId) ?? ritual?.formas[0];
  // null = o dano da forma escolhida; texto = o que o mestre digitou
  const [danoEditado, setDanoEditado] = useState(null);
  const danoTexto = danoEditado ?? forma?.dano ?? '';
  const [etapa, setEtapa] = useState(null);   // depois de conjurar: { resistencias, rolagem, porAlvo }
  const [erro, setErro] = useState('');

  // A sequência depois de conjurar (resistências → dano): a chave da vez; fechou o painel = para
  const sequencia = useRef(null);
  useEffect(() => () => { sequencia.current = null; }, []);

  // Resistência de ameaça pedida ao mestre: quando ele responde todas, junta com as rolagens daqui
  // (etapa.locais), tira o pedido do combate, carimba as cartas e segue para o dano
  const mestreResiste = useResistenciaDoMestre(pedidoResistencia, (respostas, id) => {
    const juntas = { ...(etapa?.locais ?? {}), ...respostas };
    setEtapa((e) => ({ ...e, resistencias: juntas }));
    aplicar({ semGasto: true, mudarDados: semPedido(id) });
    Object.entries(respostas).forEach(([alvoId, r]) => {
      noCampo?.marcar(alvoId, { carimbo: r.passou ? 'resistiu' : 'falhou', segredo: !mestre });
    });
    seguirParaDano(juntas, sequencia.current);
  });

  if (!livro) return <p className={styles.ajuda}>Abrindo o grimório…</p>;
  if (!rituais.length) return <p className={styles.vazio}>{ator.ver.nome} não conhece rituais.</p>;

  const pe = ator.ver.recursos.find((r) => r.id === 'pe');
  const resistencia = lerResistenciaDoRitual(ritual.resistencia);
  const listaAlvos = participantes.filter((p) => alvoIds.includes(p.id));

  const escolherRitual = (id) => {
    setRitualId(id);
    setFormaId('basico');
    setDanoEditado(null);
    setErro('');
  };
  const escolherForma = (id) => {
    setFormaId(id);
    setDanoEditado(null);
  };
  const alternarAlvo = (id) => setAlvoIds(alvoIds.includes(id) ? alvoIds.filter((x) => x !== id) : [...alvoIds, id]);

  function conjurar() {
    if (!forma.permitida) return setErro(`O limite de PE por turno de ${ator.ver.nome} não comporta esta forma.`);
    if (pe && forma.custo > pe.atual + pe.temporario) return setErro(`${ator.ver.nome} não tem PE suficiente (${pe.atual}).`);
    const nomeForma = forma.id === 'basico' ? '' : ` ${forma.nome.toLowerCase()}`;
    const quem = listaAlvos.map((p) => p.ver.nome).join(', ');
    const texto = `${ator.ver.nome} conjurou ${ritual.nome}${nomeForma} (${forma.custo} PE, DT ${ritual.dt})${quem ? ` em ${quem}` : ''}.`;
    const jogadores = ator.oculto ? null : `${ator.ver.nome} conjurou ${ritual.nome}${nomeForma}${quem ? ` em ${listaAlvos.map((p) => (p.oculto ? 'alguém' : p.ver.nome)).join(', ')}` : ''}.`;
    aplicar({ efeitos: [{ id: ator.id, deltas: { pe: -forma.custo } }], entradas: [[texto, jogadores, 'ritual']] });
    setEtapa({ resistencias: null, rolagem: null, porAlvo: {} });
    setErro('');
    // Daqui em diante vai sozinho, como o ataque: resistências em cada alvo e, depois, o dano
    const chave = novoId();
    sequencia.current = chave;
    if (resistencia && listaAlvos.length) rolarResistencias(chave);
    else seguirParaDano(null, chave, 500);
  }

  /*
   * Os testes de resistência: cada um cai na carta do alvo com Resistiu/Falhou (no virtual, todos de
   * uma vez; no físico, o teclado pede um alvo por vez). Ameaças contra jogador: o mestre rola.
   * Desistir no meio (ou fechar o painel) para a sequência; o botão "Rolar resistências" fica.
   */
  async function rolarResistencias(chave = sequencia.current) {
    const resistencias = {};
    const entradas = [];
    const doMestre = listaAlvos.filter((p) => resistePeloMestre(p, mestre));
    const nomePericia = resistencia.pericia.charAt(0).toUpperCase() + resistencia.pericia.slice(1);
    setEtapa((e) => ({ ...e, rolando: true }));
    for (const alvo of listaAlvos.filter((p) => !doMestre.includes(p))) {
      const formula = formulaDeResistencia(baseDe(alvo, fichas, livro), resistencia.pericia);
      const teste = await dadosDoAtor.teste(formula, {
        titulo: `Resistência de ${alvo.ver.nome} (${resistencia.texto}, DT ${ritual.dt})`,
        alvoId: noCampo ? alvo.id : undefined,
      });
      if (!teste || sequencia.current !== chave) {
        if (!teste) noCampo?.marcar(alvo.id, null);
        if (sequencia.current === chave) setEtapa((e) => ({ ...e, rolando: false }));
        return;
      }
      const passou = teste.total >= ritual.dt;
      resistencias[alvo.id] = { total: teste.total, passou };
      noCampo?.marcar(alvo.id, { teste, estilo: alvo.ver.estilo, legenda: nomePericia, carimbo: passou ? 'resistiu' : 'falhou' });
      const texto = `${alvo.ver.nome} ${passou ? 'resistiu' : 'não resistiu'}: ${nomePericia} ${teste.total} contra DT ${ritual.dt}.`;
      entradas.push([texto, alvo.oculto ? null : `${alvo.ver.nome} ${passou ? 'resistiu' : 'não resistiu'} ao ritual.`, 'acao', passou ? 'sucesso' : 'fracasso']);
    }
    if (doMestre.length) {
      // Pede ao mestre; as que já rolaram aqui esperam junto (quando ele responder, segue para o dano)
      const { mudarDados } = mestreResiste.pedir({
        autor: ator.id, nome: ritual.nome, fonte: 'ritual', pericia: resistencia.pericia, dt: ritual.dt,
        efeito: resistencia.texto, alvos: doMestre.map((p) => p.id),
      });
      aplicar({ entradas, semGasto: true, mudarDados });
      setEtapa((e) => ({ ...e, locais: resistencias, rolando: false }));
      return;
    }
    aplicar({ entradas });
    setEtapa((e) => ({ ...e, resistencias, rolando: false }));
    seguirParaDano(resistencias, chave);
  }

  // Depois das resistências (o carimbo bate), o dano vem sozinho, se o ritual tiver dano
  async function seguirParaDano(resistencias, chave, atraso = 1600) {
    if (!partes.length || !listaAlvos.length || !chave) return;
    setEtapa((e) => ({ ...e, rolando: true }));
    await esperar(atraso);
    if (sequencia.current !== chave) return;
    rolarDano(resistencias, chave);
  }

  function cancelarEspera() {
    aplicar({ semGasto: true, mudarDados: mestreResiste.cancelar() });
    onFechar();
  }

  function danoPorAlvo(rolagem, resistencias) {
    return Object.fromEntries(listaAlvos.map((alvo) => {
      const passou = resistencias?.[alvo.id]?.passou;
      if (passou && resistencia?.efeito === 'anula') return [alvo.id, { pv: 0, san: 0, calculo: null, anulou: true }];
      const calculo = calcularDano(rolagem.partes, defesasContraDano(baseDe(alvo, fichas, livro)), {
        // "parcial" com dano: quem passa sofre metade (o resto do efeito o mestre resolve)
        metade: passou && ['metade', 'parcial'].includes(resistencia?.efeito),
        temSan: temSan(alvo),
      });
      return [alvo.id, { pv: calculo.pv, san: calculo.san, calculo }];
    }));
  }

  const partes = partesParaRolar(lerDanos(danoTexto, ritual?.elemento));

  /*
   * O dano: os dados caem na carta de quem conjurou e o dano entra na hora para todos (o mestre
   * pode desfazer). Cada alvo mostra o que perdeu; jogadores não veem o número das ameaças.
   */
  async function rolarDano(resistencias = etapa?.resistencias, chave = sequencia.current) {
    setEtapa((e) => ({ ...e, rolando: true }));
    const rolagem = await dadosDoAtor.danos(partes, 1, { titulo: `Dano de ${ritual.nome}`, alvoId: noCampo ? ator.id : undefined });
    if (chave && sequencia.current !== chave) return;   // fechou o painel enquanto rolava
    if (!rolagem) { noCampo?.marcar(ator.id, null); setEtapa((e) => ({ ...e, rolando: false })); return; }
    if (noCampo) noCampo.marcar(ator.id, { dano: rolagem, estilo: ator.ver.estilo });
    else rolar({ titulo: ritual.nome, subtitulo: 'Dano do ritual', partes, tipo: 'dano', resultado: rolagem, estilo: ator.ver.estilo });
    const porAlvo = danoPorAlvo(rolagem, resistencias);
    const perdeu = aplicarDano(porAlvo);
    // O que cada alvo perdeu aparece em cima da carta dele (depois que os dados param)
    listaAlvos.forEach((alvo) => {
      const d = porAlvo[alvo.id];
      if (!d || d.anulou || secreto(alvo, mestre)) return;
      noCampo?.marcar(alvo.id, (a) => ({ ...(a ?? {}), texto: textoDaPerda(d.pv, d.san) }));
    });
    sequencia.current = null;
    setEtapa((e) => ({ ...e, rolagem, porAlvo, perdeu, aplicado: true, rolando: false }));
  }

  // Aplica o dano em cada alvo e devolve o que de fato saiu (para o "Desfazer")
  function aplicarDano(porAlvo) {
    const efeitos = [];
    const entradas = [];
    const perdeu = {};
    for (const alvo of listaAlvos) {
      const d = porAlvo[alvo.id];
      if (!d || d.anulou) continue;
      perdeu[alvo.id] = { pv: perdaReal(alvo, 'pv', d.pv), san: perdaReal(alvo, 'san', d.san) };
      const r = mudarRecursos(alvo, { pv: -d.pv, san: -d.san }, d.calculo ? detalheDoDano(d.calculo) : '', ator.id);
      efeitos.push(...r.efeitos);
      entradas.push(...r.entradas);
    }
    aplicar({ efeitos, entradas });
    return perdeu;
  }

  // Mestre: devolve o que o ritual tirou de cada alvo
  function desfazer() {
    const efeitos = [];
    const entradas = [];
    for (const alvo of listaAlvos) {
      const p = etapa.perdeu?.[alvo.id];
      if (!p) continue;
      const r = mudarRecursos(alvo, { pv: p.pv, san: p.san }, `${ritual.nome} desfeito pelo mestre`, ator.id);
      efeitos.push(...r.efeitos);
      entradas.push(...r.entradas);
    }
    aplicar({ efeitos, entradas });
    setEtapa((e) => ({ ...e, desfeito: true }));
  }

  if (etapa) {
    const precisaResistir = resistencia && listaAlvos.length > 0 && !etapa.resistencias;
    return (
      <div className={styles.aba}>
        <p className={styles.feito}>
          <b>{ritual.nome}</b> conjurado ({forma.custo} PE). DT {ritual.dt}.
        </p>
        <TextoRecolhido className={styles.efeito}>{forma.texto}</TextoRecolhido>

        {resistencia && listaAlvos.length > 0 && (
          etapa.rolando && !etapa.resistencias ? (
            <p className={styles.ajuda}>{dadosDoAtor.fisico ? 'Toque nos dados de cada resistência, embaixo do campo.' : 'Rolando as resistências…'}</p>
          ) : etapa.resistencias ? (
            <ul className={styles.resistencias}>
              {listaAlvos.map((p) => (
                <li key={p.id}>
                  <span>{p.ver.nome}</span>
                  {!secreto(p, mestre) && <b>{etapa.resistencias[p.id].total}</b>}
                  <em className={styles.carimbo} data-tom={etapa.resistencias[p.id].passou ? 'acerto' : 'falha'}>
                    {etapa.resistencias[p.id].passou ? 'Resistiu' : 'Falhou'}
                  </em>
                </li>
              ))}
            </ul>
          ) : mestreResiste.esperando ? (
            <EsperaDoMestre
              alvos={listaAlvos.filter((p) => resistePeloMestre(p, mestre))}
              respostas={mestreResiste.pedido?.respostas}
              onCancelar={cancelarEspera}
            />
          ) : (
            <button type="button" className={styles.primario} data-atalho="x" onClick={() => rolarResistencias()}>
              Rolar resistências ({resistencia.texto}, DT {ritual.dt})
            </button>
          )
        )}

        {/* O dano vem sozinho depois das resistências; o botão fica para quem desistiu no físico */}
        {partes.length > 0 && listaAlvos.length > 0 && !etapa.rolagem && !precisaResistir && (
          etapa.rolando
            ? <p className={styles.ajuda}>{dadosDoAtor.fisico ? 'Toque nos dados do dano, embaixo do campo.' : 'Rolando o dano…'}</p>
            : <button type="button" className={styles.primario} data-atalho="x" onClick={() => rolarDano()}>Rolar dano ({danoTexto})</button>
        )}

        {etapa.aplicado && (
          <div className={styles.dano}>
            {/* O mestre vê a conta de cada alvo; o jogador, só o total rolado */}
            {mestre ? listaAlvos.map((alvo) => {
              const d = etapa.porAlvo[alvo.id];
              return (
                <div key={alvo.id} className={styles.porAlvo}>
                  <h4>{alvo.ver.nome}</h4>
                  {d?.anulou ? <p className={styles.ajuda}>Resistiu: o ritual não tem efeito.</p> : d && <ContaDoDano calculo={d.calculo} />}
                </div>
              );
            }) : <span className={styles.ajuda}>{etapa.rolagem.total} de dano rolado. O efeito já foi aplicado.</span>}
            <div className={styles.rodape}>
              {mestre && !etapa.desfeito && (
                <button type="button" className={styles.discreto} onClick={desfazer} title="Devolve o PV/SAN que o ritual tirou">Desfazer dano</button>
              )}
              {etapa.desfeito && <span className={styles.ajuda}>Dano desfeito. Use o dano à mão na carta, se precisar.</span>}
              <button type="button" className={styles.primario} data-atalho="x" onClick={onFechar}>Fechar</button>
            </div>
          </div>
        )}

        {!etapa.rolagem && (!partes.length || !listaAlvos.length) && !precisaResistir && (
          <div className={styles.rodape}>
            <span className={styles.ajuda}>{mestre ? 'Resolva o efeito na mesa; condições ficam na aba Condição.' : 'Resolva o efeito na mesa; se houver condição, o mestre aplica.'}</span>
            <button type="button" className={styles.secundario} onClick={onFechar}>Fechar</button>
          </div>
        )}
      </div>
    );
  }

  const cor = ELEMENTOS[ritual.elemento]?.cor;
  return (
    <div className={styles.aba}>
      {!escolha && (
        <div className={styles.campo}>
          <span>1 · Qual ritual</span>
          <Opcoes
            rotulo="Ritual"
            valor={ritual.id}
            opcoes={rituais.map((r) => ({ valor: r.id, rotulo: r.nome, detalhe: `${r.circulo}º círculo · ${ELEMENTOS[r.elemento]?.nome ?? ''}` }))}
            onMudar={escolherRitual}
          />
        </div>
      )}
      <div className={styles.campo}>
        <span>Forma</span>
        <div className={styles.segmentos} role="radiogroup" aria-label="Forma">
          {ritual.formas.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={formaId === f.id} disabled={!f.permitida} onClick={() => escolherForma(f.id)}>
              {f.nome} · {f.custo} PE
            </button>
          ))}
        </div>
      </div>

      <div className={styles.ficha} style={cor ? { '--elemento': cor } : undefined}>
        <dl>
          <div><dt>Execução</dt><dd>{ritual.execucao}</dd></div>
          <div><dt>Alcance</dt><dd>{ritual.alcance}</dd></div>
          <div><dt>{ritual.tipoAlvo}</dt><dd>{ritual.alvo}</dd></div>
          <div><dt>Resistência</dt><dd>{ritual.resistencia ?? '—'}</dd></div>
          <div><dt>DT</dt><dd>{ritual.dt}</dd></div>
        </dl>
        <TextoRecolhido>{forma.texto}</TextoRecolhido>
        <small>{custoParanormal(ritual, ritual.elemento, forma.id)} · PE de {ator.ver.nome}: {pe?.atual ?? '—'}</small>
      </div>

      <div className={styles.campo}>
        <span>2 · Em quem <small>(um ou vários; ou clique no palco)</small></span>
        <EscolherAlvos
          lista={participantes.filter((p) => !caido(p) || p.lado === 'agentes')}
          selecionados={alvoIds}
          mestre={mestre}
          onEscolher={alternarAlvo}
        />
      </div>

      <label className={styles.campo}>
        <span>Dano (opcional)</span>
        <input value={danoTexto} onChange={(e) => setDanoEditado(e.target.value)} placeholder="Ex.: 3d6 eletricidade" />
      </label>

      {erro && <p className="erro">{erro}</p>}
      <div className={styles.rodape}>
        <button type="button" className={styles.grande} data-atalho="x" onClick={conjurar}>Conjurar ({forma.custo} PE)</button>
      </div>
    </div>
  );
}

/* ---------- Teste de perícia ---------- */
function AbaTeste({ ator, base, aplicar, noCampo }) {
  const { rolar } = useRolagem();
  const dadosDoAtor = useDadosDoAtor();
  const pericias = periciasDe(base);
  const [periciaId, setPericiaId] = useState(pericias[0]?.id ?? '');
  const [dt, setDt] = useState('');
  const [ajuste, setAjuste] = useState('');
  const [ultimo, setUltimo] = useState(null);
  const pericia = pericias.find((p) => p.id === periciaId);

  if (!pericias.length) return <p className={styles.vazio}>Sem perícias para rolar.</p>;

  async function rolarTesteDaPericia() {
    const formula = comAjuste(pericia.formula, Number(ajuste) || 0);
    // No campo: os dados caem na carta de quem rola (no físico, o teclado pede embaixo do campo)
    const teste = await dadosDoAtor.teste(lerFormula(formula) ? formula : '1d20', {
      titulo: `${pericia.nome} de ${ator.ver.nome}`, alvoId: noCampo ? ator.id : undefined,
    });
    if (!teste) { noCampo?.marcar(ator.id, null); return; }
    const temDt = dt !== '' && dt != null;
    const passou = temDt ? teste.total >= Number(dt) : null;
    setUltimo({ total: teste.total, passou });
    if (noCampo) {
      noCampo.marcar(ator.id, {
        teste, estilo: ator.ver.estilo, legenda: pericia.nome, carimbo: temDt ? (passou ? 'sucesso' : 'fracasso') : null,
      });
    } else {
      rolar({
        titulo: pericia.nome,
        subtitulo: `Teste de ${ator.ver.nome}${temDt ? ` · DT ${dt}` : ''}`,
        formula,
        tipo: 'teste',
        resultado: teste,
        carimbos: temDt ? [{ texto: passou ? 'Sucesso' : 'Fracasso', tom: passou ? 'acerto' : 'falha' }] : [],
        estilo: ator.ver.estilo,
      });
    }
    const texto = `${ator.ver.nome} rolou ${pericia.nome}: ${teste.total} (${formula}, d20 ${teste.natural})${temDt ? ` contra DT ${dt}` : ''}.`;
    let jogadores = texto;
    if (ator.oculto) jogadores = null;
    else if (ator.lado === 'ameacas') jogadores = `${ator.ver.nome} fez um teste de ${pericia.nome}.`;
    aplicar({ entradas: [[texto, jogadores, 'acao', temDt ? (passou ? 'sucesso' : 'fracasso') : null]] });
  }

  return (
    <div className={styles.aba}>
      <div className={styles.campo}>
        <span>Perícia</span>
        <Seletor
          rotulo="Perícia"
          valor={periciaId}
          opcoes={pericias.map((p) => ({ valor: p.id, rotulo: `${p.nome} · ${p.formula}` }))}
          onMudar={(v) => { setPericiaId(v); setUltimo(null); }}
        />
      </div>
      <div className={styles.rodape}>
        <Numero rotulo="DT (opcional)" valor={dt} min={0} onMudar={setDt} />
        <Numero rotulo="Ajuste" valor={ajuste} onMudar={setAjuste} />
        <button type="button" className={styles.grande} data-atalho="x" onClick={rolarTesteDaPericia}>Rolar {pericia?.nome}</button>
      </div>
      {ultimo && (
        <div className={styles.placar}>
          <b>{ultimo.total}</b>
          {ultimo.passou != null && (
            <em className={styles.carimbo} data-tom={ultimo.passou ? 'acerto' : 'falha'}>{ultimo.passou ? 'Sucesso' : 'Fracasso'}</em>
          )}
        </div>
      )}
    </div>
  );
}

/* ---------- Condições ---------- */
function AbaCondicao({ ator, participantes, rodada, vez, mestre, alvoIds, setAlvoIds, aplicar, onFechar }) {
  const alvoId = alvoIds[0] ?? ator.id;
  const [condicaoId, setCondicaoId] = useState('abalado');
  const [duracao, setDuracao] = useState('1');
  const alvo = participantes.find((p) => p.id === alvoId);
  const condicao = condicaoPorId(condicaoId);
  const dur = DURACOES.find((d) => d.id === duracao);

  function aplicarCondicao() {
    const nova = { uid: novoId(), id: condicaoId, desde: rodada, rodadas: dur.rodadas, origem: vez };
    const texto = `${alvo.ver.nome} ficou ${condicao.nome.toLowerCase()} (${dur.rotulo.toLowerCase()}).`;
    aplicar({
      entradas: [[texto, alvo.oculto ? null : texto, 'condicao']],
      mudarDados: (d) => ({
        ...d,
        participantes: d.participantes.map((p) => (p.id === alvoId ? { ...p, condicoes: [...(p.condicoes ?? []), nova] } : p)),
      }),
    });
    onFechar();
  }

  return (
    <div className={styles.aba}>
      <div className={styles.campo}>
        <span>Em quem <small>(ou clique no palco)</small></span>
        <EscolherAlvos lista={participantes} selecionados={[alvoId]} mestre={mestre} onEscolher={(id) => setAlvoIds([id])} />
      </div>
      <div className={styles.campo}>
        <span>Condição</span>
        <Seletor rotulo="Condição" valor={condicaoId} opcoes={CONDICOES.map((c) => ({ valor: c.id, rotulo: c.nome }))} onMudar={setCondicaoId} />
      </div>
      <p className={styles.efeito}>{condicao?.resumo} <small>(resumo; a regra completa está no livro)</small></p>
      <div className={styles.campo}>
        <span>Duração</span>
        <div className={styles.segmentos} role="radiogroup" aria-label="Duração">
          {DURACOES.map((d) => (
            <button key={d.id} type="button" role="radio" aria-checked={duracao === d.id} onClick={() => setDuracao(d.id)}>{d.rotulo}</button>
          ))}
        </div>
        <small className={styles.ajuda}>Em rodadas: vale até o início do turno de quem está agindo agora, depois dessas rodadas.</small>
      </div>
      <div className={styles.rodape}>
        <button type="button" className={styles.grande} data-atalho="x" onClick={aplicarCondicao} disabled={!alvo}>Aplicar em {alvo?.ver.nome}</button>
      </div>
    </div>
  );
}
