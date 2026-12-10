import { decifrarUnidade, ehUnidade, SIGILOS, unidadesDe } from './cifra';
import styles from './Puzzles.module.scss';

/** Um símbolo da cifra: a imagem própria do mestre, ou o sigilo de linha do site */
export function Sigilo({ pedaco, imagens, tamanho = 26 }) {
  const imagem = imagens?.[pedaco];
  if (imagem) return <img src={imagem} alt="" width={tamanho} height={tamanho} className={styles.sigiloImagem} />;
  const caminho = SIGILOS[Number(pedaco.slice(1))];
  return (
    <svg viewBox="0 0 24 24" width={tamanho} height={tamanho} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={caminho} />
    </svg>
  );
}

// Como um pedaço aparece (em cima, o cifrado)
function Cifrado({ cifra, pedaco }) {
  if (cifra.metodo === 'simbolos') return <Sigilo pedaco={pedaco} imagens={cifra.imagens} />;
  if (cifra.metodo === 'morse') return <span className={styles.morse}>{pedaco.replace(/\./g, '•').replace(/-/g, '–')}</span>;
  return pedaco;
}

/**
 * O texto cifrado, palavra por palavra: em cima o pedaço cifrado, embaixo a letra que o grupo anotou
 * (as reveladas pelo mestre vêm marcadas). Tocar num pedaço escolhe a unidade (todas as iguais acendem);
 * digitar uma letra anota.
 * verdade: o mestre vê o que está certo (verde) ou errado (vermelho) na tabela do grupo.
 */
export function TextoCifrado({ cifra, tabela, selecionada, onSelecionar, onAnotar, desativado, verdade = false }) {
  const palavras = [];
  let atual = [];
  (cifra.cifrado ?? []).forEach((pedaco, i) => {
    if (pedaco === ' ' || pedaco === '\n') {
      if (atual.length) palavras.push(atual);
      atual = [];
    } else {
      atual.push({ pedaco, i });
    }
  });
  if (atual.length) palavras.push(atual);

  function teclar(e) {
    if (desativado || !selecionada) return;
    if (/^[a-z0-9]$/i.test(e.key)) { e.preventDefault(); onAnotar(selecionada, e.key.toUpperCase()); }
    else if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); onAnotar(selecionada, ''); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const unidades = unidadesDe(cifra).filter((u) => !cifra.reveladas?.[u]);
      const i = unidades.indexOf(selecionada);
      const proxima = unidades[(i + (e.key === 'ArrowRight' ? 1 : -1) + unidades.length) % unidades.length];
      if (proxima) onSelecionar(proxima);
    } else if (e.key === 'Escape' && selecionada) { e.preventDefault(); onSelecionar(null); }
  }

  return (
    <div className={`${styles.textoCifrado} ${cifra.metodo === 'morse' ? styles.deMorse : ''}`} tabIndex={0} onKeyDown={teclar} aria-label="Texto cifrado: toque num pedaço e digite a letra">
      {palavras.map((palavra, n) => (
        <span key={n} className={styles.palavraCifra}>
          {palavra.map(({ pedaco, i }) => {
            if (!ehUnidade(cifra.metodo, pedaco)) return <span key={i} className={styles.pontuacao}>{pedaco}</span>;
            const revelada = cifra.reveladas?.[pedaco];
            const letra = revelada ?? tabela?.[pedaco] ?? '';
            const certa = verdade && !revelada && letra ? decifrarUnidade(cifra, pedaco) : null;
            return (
              <button
                key={i}
                type="button"
                className={[
                  styles.celulaCifra,
                  revelada ? styles.revelada : '',
                  selecionada === pedaco ? styles.selecionada : '',
                  certa ? (certa === letra ? styles.letraCerta : styles.letraErrada) : '',
                ].join(' ')}
                onClick={() => !revelada && onSelecionar(selecionada === pedaco ? null : pedaco)}
                disabled={desativado && !revelada}
                aria-label={revelada ? `Revelada: ${revelada}` : letra ? `Anotado: ${letra}` : 'Sem letra'}
              >
                <span className={styles.cimaCifra}><Cifrado cifra={cifra} pedaco={pedaco} /></span>
                <span className={styles.baixoCifra}>{letra || ' '}</span>
              </button>
            );
          })}
        </span>
      ))}
    </div>
  );
}

/** A tabela: cada unidade diferente e a letra anotada (as reveladas ficam travadas) */
export function TabelaCifra({ cifra, tabela, selecionada, onSelecionar, onAnotar, desativado, verdade = false }) {
  const unidades = unidadesDe(cifra);
  return (
    <ul className={styles.tabelaCifra}>
      {unidades.map((u) => {
        const revelada = cifra.reveladas?.[u];
        const letra = revelada ?? tabela?.[u] ?? '';
        const certa = verdade && !revelada && letra ? decifrarUnidade(cifra, u) : null;
        return (
          <li key={u} className={`${selecionada === u ? styles.selecionada : ''} ${revelada ? styles.revelada : ''}`}>
            <button type="button" className={styles.unidadeTabela} onClick={() => !revelada && onSelecionar(selecionada === u ? null : u)} disabled={Boolean(revelada)}>
              <Cifrado cifra={cifra} pedaco={u} />
            </button>
            <input
              value={letra}
              disabled={Boolean(revelada) || desativado}
              maxLength={1}
              className={certa ? (certa === letra ? styles.letraCerta : styles.letraErrada) : ''}
              onFocus={() => !revelada && onSelecionar(u)}
              onChange={(e) => {
                const l = e.target.value.slice(-1).toUpperCase();
                if (!l || /^[A-Z0-9]$/.test(l)) onAnotar(u, l);
              }}
              aria-label={`Letra para ${u}`}
            />
          </li>
        );
      })}
    </ul>
  );
}
