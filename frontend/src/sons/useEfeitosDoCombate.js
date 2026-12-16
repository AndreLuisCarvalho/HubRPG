import { useEffect, useRef } from 'react';
import { tocar } from './efeitos';

/**
 * Toca o efeito de cada entrada nova do registro do combate. As que já estavam ao abrir a tela não
 * tocam. Como o registro chega a todos os aparelhos, todos ouvem. Quem não é o mestre não ouve o que
 * está escondido dele (entrada sem texto para os jogadores).
 */
export function useEfeitosDoCombate(log, mestre) {
  const vistos = useRef(new Set((log ?? []).map((e) => e.id)));
  useEffect(() => {
    const novas = (log ?? []).filter((e) => !vistos.current.has(e.id));
    if (!novas.length) return;
    novas.forEach((e) => vistos.current.add(e.id));
    // Várias entradas de uma vez (um ataque e o dano dele): cada uma entra um pouco depois da outra
    novas
      .map((e) => (mestre || e.textoJogadores != null ? efeitoDe(e) : null))
      .filter(Boolean)
      .slice(0, 4)
      .forEach((nome, i) => setTimeout(() => tocar(nome), i * 260));
  }, [log, mestre]);
}

function efeitoDe(e) {
  switch (e.tipo) {
    case 'ataque':
      if (e.carimbo === 'critico') return 'critico';
      if (e.carimbo === 'falha') return 'erro';
      return e.dados?.som ?? 'golpe';
    case 'ritual': return 'ritual';
    case 'dano': return e.dados?.rid === 'san' ? 'sanidade' : 'dano';
    case 'cura': return 'cura';
    case 'queda': return 'queda';
    case 'turno': return 'turno';
    case 'teste': return e.carimbo === 'sucesso' ? 'sucesso' : e.carimbo === 'fracasso' ? 'fracasso' : null;
    case 'sistema': return e.carimbo === 'fracasso' ? 'alarme' : null;
    default: return null;
  }
}
