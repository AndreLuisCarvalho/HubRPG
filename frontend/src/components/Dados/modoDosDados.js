import { useCallback, useSyncExternalStore } from 'react';

/*
 * Como ESTA tela rola os dados: no app (🎲) ou na mesa de verdade (✋), digitando cada dado.
 * Cada pessoa escolhe no próprio aparelho e vale para todas as rolagens (ficha e combate).
 * null = nunca escolheu (o combate usa então o que o mestre marcou ao criá-lo).
 */
const CHAVE = 'hubrpg:dadosFisicos';
const EVENTO = 'hubrpg:modo-dos-dados';

function ler() {
  const v = localStorage.getItem(CHAVE);
  return v === '1' ? true : v === '0' ? false : null;
}

function assinar(avisar) {
  window.addEventListener(EVENTO, avisar);
  window.addEventListener('storage', avisar);   // outra aba do mesmo navegador
  return () => {
    window.removeEventListener(EVENTO, avisar);
    window.removeEventListener('storage', avisar);
  };
}

export function useModoDosDados() {
  const fisico = useSyncExternalStore(assinar, ler);
  const escolher = useCallback((v) => {
    localStorage.setItem(CHAVE, v ? '1' : '0');
    window.dispatchEvent(new Event(EVENTO));
  }, []);
  return { fisico, escolher };
}
