import { useRef } from 'react';
import styles from './CodigoEmCaixas.module.scss';

const TAMANHO = 6;
const limpar = (texto) => String(texto ?? '').toUpperCase().replace(/[^A-Z0-9]/g, '');

/** O código está completo? (as 6 caixas preenchidas) */
export const codigoCompleto = (valor) => limpar(valor).length === TAMANHO && !String(valor).includes(' ');

/**
 * Código da campanha em 6 caixas (K7Q - 2MX): uma letra por caixa, o cursor pula sozinho,
 * apagar volta para a anterior e colar o código inteiro (com ou sem hífen) preenche tudo.
 * valor = as 6 posições, com espaço nas vazias ("K7Q 2 " até "K7Q2MX").
 */
export default function CodigoEmCaixas({ valor, onMudar, autoFocus = false }) {
  const caixas = useRef([]);
  const letras = String(valor ?? '').toUpperCase().slice(0, TAMANHO).padEnd(TAMANHO, ' ').split('');

  const focar = (i) => {
    const alvo = caixas.current[Math.max(0, Math.min(TAMANHO - 1, i))];
    alvo?.focus();
    alvo?.select();
  };

  // Escreve a partir da caixa i (serve para uma letra ou para um código colado)
  function escrever(i, texto) {
    const novas = limpar(texto);
    if (!novas) return;
    const atual = [...letras];
    novas.slice(0, TAMANHO - i).split('').forEach((l, k) => { atual[i + k] = l; });
    onMudar(atual.join(''));
    focar(i + novas.length);
  }

  function apagar(i) {
    const atual = [...letras];
    if (atual[i] !== ' ') {
      atual[i] = ' ';
    } else if (i > 0) {
      atual[i - 1] = ' ';
      focar(i - 1);
    }
    onMudar(atual.join(''));
  }

  const caixa = (i) => (
    <input
      key={i}
      ref={(el) => { caixas.current[i] = el; }}
      className={styles.caixa}
      value={letras[i].trim()}
      inputMode="text"
      autoCapitalize="characters"
      autoComplete="off"
      spellCheck={false}
      autoFocus={autoFocus && i === 0}
      aria-label={`Letra ${i + 1} de ${TAMANHO} do código`}
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const texto = e.target.value;
        // Teclado do celular às vezes apaga sem mandar o Backspace: a caixa ficou vazia
        if (!limpar(texto)) { onMudar(letras.map((l, k) => (k === i ? ' ' : l)).join('')); return; }
        // A letra nova é a que não estava lá (a caixa pode ter ficado com a antiga junto)
        escrever(i, texto.length > 1 && letras[i] !== ' ' ? texto.replace(letras[i], '') || texto : texto);
      }}
      onPaste={(e) => { e.preventDefault(); escrever(i, e.clipboardData.getData('text')); }}
      onKeyDown={(e) => {
        if (e.key === 'Backspace') { e.preventDefault(); apagar(i); }
        else if (e.key === 'ArrowLeft') { e.preventDefault(); focar(i - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); focar(i + 1); }
      }}
    />
  );

  return (
    <div className={styles.codigo} role="group" aria-label="Código da campanha">
      {[0, 1, 2].map(caixa)}
      <span className={styles.hifen} aria-hidden="true">-</span>
      {[3, 4, 5].map(caixa)}
    </div>
  );
}
