import { useState } from 'react';
import { lerFormula } from '../../../../components/Dados/formula';
import { baseDe, comAjuste, periciasDe } from './acoesCombate';
import { DadosDoAtor, useDadosDoAtor } from './DadosFisicos';
import { pagar, podePagar } from './economia';
import { DT_CORPO, DT_CORRER, DT_ISCA, NIVEIS_DE_RUIDO, agentesNoCampo, alertaDe, emEsconderijo, escondidosDe, mudarRuido, ruidoDe } from './ruido';
import styles from './Furtividade.module.scss';

const formulaDe = (ator, fichas, livro, id) => {
  const f = periciasDe(baseDe(ator, fichas, livro)).find((x) => x.id === id)?.formula;
  return lerFormula(f) ? f : '1d20';
};

// Virtual: sai na hora. Físico: pede o dado na caixa de dados (null = desistiu)
const sortear = (dadosDoAtor, formula, titulo) => dadosDoAtor.teste(formula, { titulo });

/** O Medidor de Ruído: todos veem; o mestre ajusta e, no alarme, abre o combate */
export function MedidorDeRuido({ dados, participantes, mestre, onAjustar, onAbrirCombate, onDescobrir, onLimparAlerta }) {
  const ruido = ruidoDe(dados);
  const alerta = alertaDe(dados);
  const nivel = NIVEIS_DE_RUIDO[ruido];
  const escondidos = escondidosDe(participantes);
  return (
    <section className={styles.medidor} data-ruido={ruido} aria-label="Medidor de ruído">
      <div className={styles.titulo}>
        <b>Ruído</b>
        <ol className={styles.pontos} role="img" aria-label={`Ruído ${ruido} de 3`}>
          {[1, 2, 3].map((n) => <li key={n} data-cheio={n <= ruido || undefined} />)}
        </ol>
        <span className={styles.nivel}>{nivel.nome}</span>
        {mestre && (
          <span className={styles.ajuste}>
            <button type="button" onClick={() => onAjustar(-1)} disabled={ruido === 0} aria-label="Baixar o ruído">−</button>
            <button type="button" onClick={() => onAjustar(1)} disabled={ruido === 3} aria-label="Subir o ruído">+</button>
          </span>
        )}
      </div>
      <p className={styles.efeito}>{nivel.texto}</p>
      {alerta > 0 && (
        <p className={styles.escondidos}>
          Guardas em alerta: +{alerta} em Percepção
          {mestre && <button type="button" onClick={onLimparAlerta}>Limpar</button>}
        </p>
      )}
      {mestre && ruido === 3 && (
        <button type="button" className={styles.alarme} onClick={onAbrirCombate}>Iniciar combate aberto</button>
      )}
      {escondidos.length > 0 && (
        <p className={styles.escondidos}>
          Escondidos:{' '}
          {escondidos.map((p) => (
            <span key={p.id} className={styles.ficha}>
              {p.ver?.nome ?? 'Agente'} · Furtividade {p.escondido}
              {mestre && <button type="button" onClick={() => onDescobrir(p)} aria-label={`${p.ver?.nome ?? 'Agente'} foi descoberto`} title="Foi descoberto">✕</button>}
            </span>
          ))}
        </p>
      )}
    </section>
  );
}

/**
 * Os três botões do agente na vez: Mover, Esconder-se e Ação. Os testes saem na hora (dados virtuais) e o barulho
 * vai para o medidor numa linha do registro (o servidor confere e soma).
 */
export function BarraDoAgente({ fisico, ...props }) {
  return <DadosDoAtor fisico={fisico}><BarraPorDentro {...props} /></DadosDoAtor>;
}

function BarraPorDentro({ dados, ator, fichas, livro, aplicar, temPlanta, movendo, onMirar, moverRef, corpos = [] }) {
  const dadosDoAtor = useDadosDoAtor();
  const [menu, setMenu] = useState(null);   // 'mover' | 'acao'
  const [pericia, setPericia] = useState('pontaria');
  const economia = dados.economia;
  const movimento = podePagar(economia, 'movimento');
  const padrao = podePagar(economia, 'padrao');
  const publico = !ator.oculto;
  const nome = ator.ver.nome;

  // Uma ação furtiva: gasta o custo, grava a linha (com o barulho, se houver) e mexe no medidor
  function fazer({ custo, texto, textoGrupo = texto, carimbo = null, ruido = 0, extra = null, mudar = (d) => d }) {
    const anexo = ruido || extra ? { ...(ruido && { ruido }), ...extra } : null;
    aplicar({
      semGasto: true,
      entradas: [[texto, publico ? textoGrupo : null, 'acao', carimbo, anexo]],
      mudarDados: (d) => {
        const novo = ruido ? mudarRuido(mudar(d), ruido) : mudar(d);
        return custo ? { ...novo, economia: pagar(d.economia, custo) } : novo;
      },
    });
    setMenu(null);
  }

  // Com a planta: o jogador escolhe o jeito e toca na casa; o destino chega aqui por moverRef
  const irPara = (destino) => (d) => ({ ...d, participantes: d.participantes.map((p) => (p.id === ator.id ? { ...p, pos: destino } : p)) });

  function passoCauteloso(destino) {
    fazer({ custo: 'movimento', texto: `${nome} anda com cuidado, sem fazer barulho.`, textoGrupo: `${nome} anda com cuidado.`, ...(destino && { mudar: irPara(destino) }) });
  }

  async function correr(destino) {
    const teste = await sortear(dadosDoAtor, formulaDe(ator, fichas, livro, 'furtividade'), 'Correr em silêncio');
    if (!teste) return;
    const passou = teste.total >= DT_CORRER;
    fazer({
      ...(destino && { mudar: irPara(destino) }),
      custo: 'movimento',
      texto: `${nome} corre (Furtividade ${teste.total} contra DT ${DT_CORRER}): ${passou ? 'sem barulho' : 'faz barulho (+1 ruído)'}.`,
      textoGrupo: passou ? `${nome} corre em silêncio.` : `${nome} corre e faz barulho!`,
      carimbo: passou ? 'sucesso' : 'fracasso',
      ruido: passou ? 0 : 1,
    });
  }

  async function esconderSe() {
    const teste = await sortear(dadosDoAtor, formulaDe(ator, fichas, livro, 'furtividade'), 'Esconder-se');
    if (!teste) return;
    fazer({
      custo: 'movimento',
      texto: `${nome} se esconde (Furtividade ${teste.total}).`,
      textoGrupo: `${nome} se esconde.`,
      mudar: (d) => ({ ...d, participantes: d.participantes.map((p) => (p.id === ator.id ? { ...p, escondido: teste.total } : p)) }),
    });
  }

  // Com a planta, o jogador aponta a casa do barulho; sem ela, o teste sai direto
  async function distrair(ponto) {
    const base = formulaDe(ator, fichas, livro, pericia);
    const teste = await sortear(dadosDoAtor, comAjuste(base, 0), 'Isca sonora');
    if (!teste) return;
    const passou = teste.total >= DT_ISCA;
    const ondeTexto = ponto ? ` na casa ${ponto.x + 1},${ponto.y + 1}` : '';
    fazer({
      custo: 'padrao',
      texto: `${nome} joga uma isca sonora${ondeTexto} (${pericia === 'pontaria' ? 'Pontaria' : 'Enganação'} ${teste.total} contra DT ${DT_ISCA}): ${passou ? 'uma criatura vai até o ponto no próximo turno' : 'falhou e faz barulho (+1 ruído)'}.`,
      textoGrupo: passou ? `${nome} atrai a atenção de uma criatura.` : `${nome} faz barulho!`,
      carimbo: passou ? 'sucesso' : 'fracasso',
      ruido: passou ? 0 : 1,
      ...(passou && ponto && {
        extra: { isca: ponto },
        mudar: (d) => ({ ...d, furtivo: { ...d.furtivo, isca: ponto } }),
      }),
    });
  }

  // Arrasta o corpo (o primeiro que está ao lado) até um esconderijo perto dele
  function esconderCorpo(destino) {
    const corpo = corpos[0];
    if (!corpo || !destino) return;
    const alvo = corpo.ver?.nome ?? 'o corpo';
    fazer({
      custo: 'movimento',
      texto: `${nome} arrasta o corpo de ${alvo} até um esconderijo.`,
      textoGrupo: `${nome} esconde um corpo.`,
      extra: { corpo: { id: corpo.id, x: destino.x, y: destino.y } },
      mudar: (d) => ({ ...d, participantes: d.participantes.map((p) => (p.id === corpo.id ? { ...p, pos: { x: destino.x, y: destino.y } } : p)) }),
    });
  }

  if (moverRef) {
    moverRef.current = (destino) => {
      if (movendo === 'corpo') return esconderCorpo(destino);
      if (movendo === 'isca') return distrair(destino);
      return movendo === 'correr' ? correr(destino) : passoCauteloso(destino);
    };
  }
  const escolherMovimento = (modo) => {
    if (!temPlanta) return modo === 'correr' ? correr() : passoCauteloso();
    onMirar(modo);
    setMenu(null);
  };
  const jogarIsca = () => {
    if (!temPlanta) return distrair();
    onMirar('isca');
    setMenu(null);
  };

  return (
    <div className={styles.barra} role="group" aria-label="Furtividade">
      <span className={styles.vez}>{nome}</span>
      <button type="button" aria-expanded={menu === 'mover'} onClick={() => { onMirar?.(null); setMenu(menu === 'mover' ? null : 'mover'); }} disabled={!movimento}>Mover</button>
      <button type="button" onClick={esconderSe} disabled={!movimento}>Esconder-se</button>
      <button type="button" aria-expanded={menu === 'acao'} onClick={() => setMenu(menu === 'acao' ? null : 'acao')} disabled={!padrao}>Ação</button>
      {menu === 'mover' && (
        <div className={styles.menu}>
          <button type="button" onClick={() => escolherMovimento('cauteloso')}>Passo cauteloso <small>3 casas, sem teste</small></button>
          <button type="button" onClick={() => escolherMovimento('correr')}>Correr <small>6 casas, Furtividade DT {DT_CORRER}</small></button>
          {temPlanta && corpos.length > 0 && <button type="button" onClick={() => escolherMovimento('corpo')}>Esconder corpo <small>até um esconderijo perto</small></button>}
        </div>
      )}
      {movendo && (
        <div className={styles.menu}>
          <span>Toque numa casa azul da planta para {movendo === 'corpo' ? 'esconder o corpo (as casas azuis são esconderijos)' : movendo === 'isca' ? 'jogar a isca' : movendo === 'correr' ? 'correr' : 'andar com cuidado'}.</span>
          <button type="button" onClick={() => onMirar(null)}>Cancelar</button>
        </div>
      )}
      {menu === 'acao' && (
        <div className={styles.menu}>
          <label>
            <span>Isca sonora com</span>
            <select value={pericia} onChange={(e) => setPericia(e.target.value)}>
              <option value="pontaria">Pontaria</option>
              <option value="enganacao">Enganação</option>
            </select>
          </label>
          <button type="button" onClick={jogarIsca}>Distrair <small>DT {DT_ISCA}</small></button>
          <p>Atacar e usar itens: pelas cartas da mão. Um tiro faz alarme (ruído 3).</p>
        </div>
      )}
    </div>
  );
}

/**
 * Mestre: quem cada guarda enxerga agora. Cada par vira uma linha com "Rolar Percepção" (contra a Furtividade de quem
 * se escondeu, ou 10; +5 em esconderijo). Se o guarda percebeu, o mestre confirma e o alarme soa (ruído 3).
 */
export function VigiaDosGuardas({ fisico, ...props }) {
  return <DadosDoAtor fisico={fisico}><VigiaPorDentro {...props} /></DadosDoAtor>;
}

function VigiaPorDentro({ dados, participantes, fichas, livro, aplicar, caido }) {
  const alerta = alertaDe(dados);
  const dadosDoAtor = useDadosDoAtor();
  const [resultados, setResultados] = useState({});
  const mapa = dados.furtivo?.mapa;
  if (!mapa || ruidoDe(dados) >= 3) return null;
  const agentes = participantes.filter((p) => p.lado === 'agentes' && p.pos);
  const corpos = participantes.filter((p) => p.lado === 'ameacas' && p.pos && caido(p) && !emEsconderijo(mapa, p));
  const pares = participantes
    .filter((g) => g.lado === 'ameacas' && g.pos && g.olhar != null && !caido(g))
    .flatMap((g) => [
      ...agentesNoCampo(mapa, g, agentes).map((a) => ({ g, a, id: `${g.id}|${a.id}` })),
      // Corpo à vista (fora de esconderijo) no campo de visão de outro guarda
      ...agentesNoCampo(mapa, g, corpos).filter((c) => c.id !== g.id).map((c) => ({ g, a: c, corpo: true, id: `${g.id}|${c.id}` })),
    ]);
  if (!pares.length) return null;

  const limpar = (id) => setResultados(({ [id]: _tirado, ...resto }) => resto);

  async function rolar({ g, a, id, corpo }) {
    const defesa = corpo ? DT_CORPO : (a.escondido ?? 10) + (emEsconderijo(mapa, a) ? 5 : 0);
    const teste = await sortear(dadosDoAtor, formulaDe(g, fichas, livro, 'percepcao'), `Percepção de ${g.ver.nome}`);
    if (!teste) return;
    const total = teste.total + alerta;
    const viu = total >= defesa;
    setResultados((r) => ({ ...r, [id]: { total, defesa, viu } }));
    aplicar({ entradas: [[`${g.ver.nome} olha para ${corpo ? `o corpo de ${a.ver.nome}` : a.ver.nome} (Percepção ${total}${alerta ? `, com +${alerta} de alerta` : ''} contra ${defesa}): ${viu ? 'percebeu' : 'não percebeu'}.`, null, 'acao', viu ? 'fracasso' : 'sucesso']] });
  }

  function soarAlarme({ g, a, id, corpo }) {
    limpar(id);
    const texto = corpo ? `${g.ver.nome} achou o corpo de ${a.ver.nome}! O alarme soa.` : `${g.ver.nome} viu ${a.ver.nome}! O alarme soa.`;
    aplicar({
      entradas: [[texto, texto, 'sistema', 'fracasso']],
      mudarDados: (d) => mudarRuido(d, 3),
    });
  }

  return (
    <section className={styles.vigia} aria-label="Guardas que enxergam agentes">
      {pares.map((par) => {
        const r = resultados[par.id];
        return (
          <div key={par.id} className={styles.par}>
            <span><b>{par.g.ver.nome}</b> enxerga {par.corpo ? 'o corpo de ' : ''}<b>{par.a.ver.nome}</b>{!par.corpo && emEsconderijo(mapa, par.a) ? ' (esconderijo, +5)' : ''}</span>
            {!r && <button type="button" onClick={() => rolar(par)}>Rolar Percepção</button>}
            {r && !r.viu && (
              <>
                <span className={styles.ok}>Percepção {r.total} contra {r.defesa}: não percebeu</span>
                <button type="button" onClick={() => limpar(par.id)}>Ok</button>
              </>
            )}
            {r?.viu && (
              <>
                <span className={styles.visto}>Percepção {r.total} contra {r.defesa}: percebeu!</span>
                <button type="button" onClick={() => soarAlarme(par)}>Soar alarme</button>
                <button type="button" onClick={() => limpar(par.id)}>Ignorar</button>
              </>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Mestre: o ponto onde a isca caiu. Some quando o guarda chega (ou por aqui) */
export function IscaNoMapa({ isca, onLimpar }) {
  if (!isca) return null;
  return (
    <section className={styles.vigia} aria-label="Isca sonora">
      <div className={styles.par}>
        <span>Isca sonora na casa <b>{isca.x + 1},{isca.y + 1}</b>: mande um guarda até lá.</span>
        <button type="button" onClick={onLimpar}>Guarda chegou</button>
      </div>
    </section>
  );
}
