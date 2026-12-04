import { useState } from 'react';
import { comValores } from './formula';
import { IconeFisico, IconeVirtual } from './IconesDosDados';
import styles from './TecladoDosDados.module.scss';

/*
 * Dados físicos: uma barra com números grandes, um toque por dado. No ataque fica embaixo do campo
 * (dentro do palco); nas outras rolagens (ficha, resistência, rituais) fica solta embaixo da tela.
 * Pede exatamente os dados da ficha (Agilidade 3 → três d20, 2d6 de dano → dois d6), um de cada vez;
 * o app escolhe o d20 que vale e soma bônus, crítico e resistências.
 * Dado de até 20 lados: um botão por face (um toque). Maior que isso (d100): dígitos + OK.
 * O alvo continua à vista; o resultado cai em cima da carta dele.
 */
function passosDo(pedido) {
  // Quantos dados de cada tipo (para "d20 2 de 3"), por parte no dano
  const grupo = (d) => (pedido.tipo === 'dano' ? `${d.parte}|${d.rotulo}` : d.rotulo);
  const total = {};
  pedido.dados.forEach((d) => { total[grupo(d)] = (total[grupo(d)] ?? 0) + 1; });
  const visto = {};
  return pedido.dados.map((d) => {
    const g = grupo(d);
    visto[g] = (visto[g] ?? 0) + 1;
    const contagem = total[g] > 1 ? ` · ${visto[g]} de ${total[g]}` : '';
    if (pedido.tipo === 'dano') {
      return { pergunta: `Dano${d.parte ? ` ${d.parte}` : ''}: ${d.rotulo}${contagem}`, rotulo: d.rotulo, max: d.lados };
    }
    const ehD20 = d.rotulo === 'd20';
    return {
      pergunta: `${d.rotulo}${contagem}`,
      rotulo: d.rotulo,
      max: d.lados,
      dica: ehD20 && total.d20 > 1 ? (pedido.pior ? 'vale o menor' : 'vale o maior') : null,
    };
  });
}

export default function TecladoDosDados({ pedido, onResponder, solto = false }) {
  const [passos] = useState(() => passosDo(pedido));
  const [valores, setValores] = useState([]);
  const [digitado, setDigitado] = useState('');
  const passo = passos[valores.length];
  const podeCancelar = pedido.podeCancelar !== false;

  function escolher(v) {
    const lista = [...valores, v];
    setDigitado('');
    if (lista.length >= passos.length) onResponder(comValores(lista, pedido.rolar));
    else setValores(lista);
  }

  function voltar() {
    setDigitado('');
    setValores((l) => l.slice(0, -1));
  }

  if (!passo) return null;
  const grade = passo.max <= 20;
  // Até 10 numa linha; mais que isso, em duas linhas iguais (d12 → 6 + 6)
  const colunas = passo.max > 10 ? Math.ceil(passo.max / 2) : passo.max;
  const numero = digitado === '' ? null : Number(digitado);
  const valido = numero != null && numero >= 1 && numero <= passo.max;
  // O que está sendo rolado ("Machado → Zumbi", "Luta"…) e, no dano, se é crítico
  const titulo = [
    pedido.titulo ?? (pedido.tipo === 'dano' ? 'Dano' : 'Que número saiu?'),
    pedido.tipo === 'dano' && pedido.mult > 1 ? `crítico ×${pedido.mult}` : null,
  ].filter(Boolean).join(' · ');

  return (
    <div
      className={styles.barra}
      role="dialog"
      aria-label={`Dados físicos: ${passo.pergunta}`}
      data-tipo={pedido.tipo}
      data-solto={solto || undefined}
    >
      <header className={styles.topo}>
        <IconeFisico className={styles.mao} tamanho={20} />
        <span className={styles.pergunta}>
          <small>{titulo}</small>
          <b>{passo.pergunta}</b>
          {passo.dica && <small>{passo.dica}</small>}
        </span>
        <span className={styles.acoes}>
          {valores.length > 0 && <button type="button" onClick={voltar} title="Voltar um dado" aria-label="Voltar um dado">↩</button>}
          <button type="button" onClick={() => onResponder(pedido.rolar())} title="Rolar no app desta vez" aria-label="Rolar no app desta vez"><IconeVirtual tamanho={17} /></button>
          {podeCancelar && <button type="button" onClick={() => onResponder(null)} title="Desistir" aria-label="Desistir">✕</button>}
        </span>
      </header>

      {/* Os dados da rolagem: os já informados com o número, o da vez aceso */}
      {passos.length > 1 && (
        <ol className={styles.fila} aria-label="Dados informados">
          {passos.map((p, i) => (
            <li key={i} data-feito={i < valores.length || undefined} data-agora={i === valores.length || undefined}>
              {i < valores.length ? valores[i] : p.rotulo}
            </li>
          ))}
        </ol>
      )}

      {grade ? (
        <div className={styles.grade} style={{ '--colunas': colunas }}>
          {Array.from({ length: passo.max }, (_, i) => i + 1).map((n) => (
            <button
              key={n}
              type="button"
              onClick={() => escolher(n)}
              data-ponta={(passo.rotulo === 'd20' && (n === 1 || n === 20)) ? n : undefined}
            >
              {n}
            </button>
          ))}
        </div>
      ) : (
        <form className={styles.digitos} onSubmit={(e) => { e.preventDefault(); if (valido) escolher(numero); }}>
          <output className={styles.visor} data-erro={(numero != null && !valido) || undefined}>
            {digitado || <span>1 a {passo.max}</span>}
          </output>
          <div className={styles.teclas}>
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
              <button key={n} type="button" onClick={() => setDigitado((d) => `${d}${n}`.slice(0, 3))}>{n}</button>
            ))}
            <button type="button" onClick={() => setDigitado((d) => d.slice(0, -1))} aria-label="Apagar">⌫</button>
            <button type="button" onClick={() => setDigitado((d) => (d ? `${d}0`.slice(0, 3) : d))}>0</button>
            <button type="submit" className={styles.ok} disabled={!valido}>OK</button>
          </div>
        </form>
      )}
    </div>
  );
}
