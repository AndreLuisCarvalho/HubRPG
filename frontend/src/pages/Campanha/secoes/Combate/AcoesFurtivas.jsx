import { useState } from 'react';
import { lerFormula, rolarTeste } from '../../../../components/Dados/formula';
import { baseDe, comAjuste, periciasDe } from './acoesCombate';
import { pagar, podePagar } from './economia';
import { acalmar, bonusDeEsconder, esconder, fazerBarulho, guardaViu, mudarRota, moverPara, passoAte, proximoDaRota, quemOGuardaVe, RUIDOS, vizinhasDe, zonasDe } from './furtividade';
import styles from './AcoesFurtivas.module.scss';

const pvDe = (p) => p.ver?.recursos?.find((r) => r.id === 'pv');
const estaCaido = (p) => (pvDe(p)?.maximo ?? 0) > 0 && pvDe(p)?.atual === 0;

const formulaDe = (ator, fichas, livro, id) => {
  const f = periciasDe(baseDe(ator, fichas, livro)).find((x) => x.id === id)?.formula;
  return lerFormula(f) ? f : '1d20';
};

/*
 * Ações do furtivo de quem está na vez: o agente se esconde; o mestre faz a ronda do guarda e o guarda vigia.
 * Os testes são sorteados na hora (dados virtuais).
 */
export default function AcoesFurtivas({ dados, participantes, ator, mestre, fichas, livro, aplicar }) {
  const [novaZona, setNovaZona] = useState('');
  const [alvoDistrair, setAlvoDistrair] = useState('');
  const [ruido, setRuido] = useState('2');
  const zonas = zonasDe(dados);
  const zona = zonas.find((z) => z.id === ator.zona);
  const economia = dados.economia;
  const nomeDe = (id) => zonas.find((z) => z.id === id)?.nome ?? '?';
  const falaParaOGrupo = ator.lado === 'agentes' && !ator.oculto;

  // Faz barulho numa zona: guardas que ouvem ficam desconfiados e vão investigar (o grupo só vê o agente agir)
  function barulho(zonaId, valor, texto, textoGrupo, custo) {
    const { ouviram } = fazerBarulho({ ...dados, participantes }, zonaId, valor, estaCaido);
    const quem = ouviram.map((g) => g.ver?.nome ?? 'Um guarda').join(' e ');
    aplicar({
      entradas: [[`${texto}${quem ? ` ${quem} ouve e fica desconfiado.` : ' Ninguém ouve.'}`, textoGrupo, 'acao', null, { ruido: { zona: zonaId, valor } }]],
      mudarDados: (d) => {
        const { dados: novo } = fazerBarulho(d, zonaId, valor, (p) => participantes.some((x) => x.id === p.id && estaCaido(x)));
        return custo ? { ...novo, economia: pagar(d.economia, custo) } : novo;
      },
    });
  }

  function distrair() {
    const nome = nomeDe(alvoDistrair);
    barulho(alvoDistrair, 2, `${ator.ver.nome} faz barulho em ${nome} para distrair (ruído 2).`, `${ator.ver.nome} faz barulho em ${nome}.`, 'padrao');
    setAlvoDistrair('');
  }

  function esconderSe() {
    const bonus = bonusDeEsconder(zona);
    const teste = rolarTeste(lerFormula(comAjuste(formulaDe(ator, fichas, livro, 'furtividade'), bonus)) ?? lerFormula('1d20'));
    aplicar({
      entradas: [[
        `${ator.ver.nome} se esconde em ${zona?.nome ?? 'sua zona'} (Furtividade ${teste.total}).`,
        `${ator.ver.nome} se esconde.`, 'acao',
      ]],
      mudarDados: (d) => ({ ...esconder(d, ator.id, teste.total), economia: pagar(d.economia, 'padrao') }),
    });
  }

  // O guarda olha a zona onde está (ou vai estar): rola a Percepção dele contra quem se escondeu
  function vigiar(destino, passo = null, verbo = 'segue a ronda até') {
    const pe = rolarTeste(lerFormula(formulaDe(ator, fichas, livro, 'percepcao')) ?? lerFormula('1d20'));
    const aqui = destino ?? ator.zona;
    const sou = { ...dados, participantes: participantes.map((p) => (p.id === ator.id ? { ...p, zona: aqui } : p)) };
    const vistos = quemOGuardaVe(sou, aqui, pe.total, estaCaido);
    const nome = (id) => participantes.find((p) => p.id === id)?.ver?.nome ?? '?';
    const entradas = [];
    if (destino) entradas.push([`${ator.ver.nome} ${verbo} ${nomeDe(destino)}.`, falaParaOGrupo ? `${ator.ver.nome} anda.` : null, 'acao']);
    if (vistos.length) {
      const quem = vistos.map((v) => nome(v.id)).join(' e ');
      entradas.push([
        `${ator.ver.nome} viu ${quem} (Percepção ${pe.total}). Se não for contido até o fim da rodada, ele grita.`,
        `${ator.ver.nome} viu ${quem}!`, 'acao', 'fracasso',
      ]);
    } else {
      entradas.push([`${ator.ver.nome} vigia ${nomeDe(aqui)} (Percepção ${pe.total}) e não vê ninguém.`, null, 'acao']);
    }
    aplicar({
      entradas,
      mudarDados: (d) => {
        let novo = d;
        if (destino) {
          const andou = moverPara(d, ator.id, destino);
          novo = { ...andou, participantes: andou.participantes.map((p) => (p.id === ator.id ? { ...p, passo } : p)), economia: pagar(d.economia, 'movimento') };
        }
        if (novo.participantes.find((p) => p.id === ator.id)?.desconfiado === (destino ?? ator.zona)) novo = acalmar(novo, ator.id);
        return vistos.length ? guardaViu(novo, ator.id, vistos) : novo;
      },
    });
  }

  if (ator.lado === 'agentes') {
    return (
      <div className={styles.barra} role="group" aria-label="Furtividade">
        {ator.escondido != null
          ? <span className={styles.estado}>Escondido · Furtividade {ator.escondido}</span>
          : <span className={styles.estado}>À vista</span>}
        <button type="button" onClick={esconderSe} disabled={!ator.zona || !podePagar(economia, 'padrao')}>
          Esconder-se{zona ? ` (${bonusDeEsconder(zona) >= 0 ? '+' : '−'}${Math.abs(bonusDeEsconder(zona))} aqui)` : ''}
        </button>
        <span className={styles.rota}>
          <select value={alvoDistrair} onChange={(e) => setAlvoDistrair(e.target.value)} aria-label="Zona onde fazer barulho">
            <option value="">Distrair em…</option>
            {vizinhasDe(zonas, ator.zona).filter((id) => !zonas.find((z) => z.id === id)?.desconhecida).map((id) => <option key={id} value={id}>{nomeDe(id)}</option>)}
          </select>
          <button type="button" disabled={!alvoDistrair || !podePagar(economia, 'padrao')} onClick={distrair}>Distrair</button>
        </span>
      </div>
    );
  }

  if (!mestre || ator.lado !== 'ameacas') return null;
  const rota = ator.rota ?? [];
  const proximo = proximoDaRota(ator);
  return (
    <div className={styles.barra} role="group" aria-label="Ronda do guarda">
      <span className={styles.estado}>
        {ator.cacando != null ? 'Caçando' : ator.desconfiado != null ? 'Desconfiado' : 'Calmo'}
        {rota.length > 0 && ` · ronda: ${rota.map(nomeDe).join(' → ')}`}
      </span>
      <button type="button" onClick={() => vigiar(null)} disabled={!ator.zona}>Vigiar</button>
      {ator.desconfiado != null && ator.desconfiado !== ator.zona ? (
        <button type="button" onClick={() => vigiar(passoAte(zonas, ator.zona, ator.desconfiado), ator.passo ?? null, 'vai investigar o barulho em')} disabled={!passoAte(zonas, ator.zona, ator.desconfiado) || !podePagar(economia, 'movimento')}>
          Investigar → {nomeDe(ator.desconfiado)}
        </button>
      ) : (
        <button type="button" onClick={() => vigiar(proximo.zona, proximo.passo)} disabled={!proximo || !podePagar(economia, 'movimento')}>
          {proximo ? `Seguir ronda → ${nomeDe(proximo.zona)}` : 'Sem ronda'}
        </button>
      )}
      {ator.desconfiado != null && <button type="button" onClick={() => aplicar({ mudarDados: (d) => acalmar(d, ator.id) })}>Acalmar</button>}
      <span className={styles.rota}>
        <select value={ruido} onChange={(e) => setRuido(e.target.value)} aria-label="Ruído a fazer na zona do guarda">
          {RUIDOS.map((r) => <option key={r.valor} value={r.valor}>Ruído {r.valor} · {r.rotulo}</option>)}
        </select>
        <button type="button" disabled={!ator.zona} onClick={() => barulho(ator.zona, Number(ruido), `Barulho em ${nomeDe(ator.zona)} (ruído ${ruido}).`, null, null)}>Barulho aqui</button>
      </span>
      <span className={styles.rota}>
        <select value={novaZona} onChange={(e) => setNovaZona(e.target.value)} aria-label="Zona a incluir na ronda">
          <option value="">Ronda: incluir…</option>
          {zonas.map((z) => <option key={z.id} value={z.id}>{z.nome}</option>)}
        </select>
        <button type="button" disabled={!novaZona} onClick={() => { aplicar({ mudarDados: (d) => mudarRota(d, ator.id, [...rota, novaZona]) }); setNovaZona(''); }}>+</button>
        {rota.length > 0 && <button type="button" onClick={() => aplicar({ mudarDados: (d) => mudarRota(d, ator.id, []) })}>Limpar</button>}
      </span>
    </div>
  );
}
