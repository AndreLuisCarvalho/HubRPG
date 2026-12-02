import { useState } from 'react';
import { gravarPreferencia, lerPreferencia } from '../../../../../services/preferencias';

// Estado "recolhido" de um bloco no celular, lembrado na conta pela chave (vale em qualquer aparelho)
export default function useRecolhido(chave) {
  const [recolhido, setRecolhido] = useState(() => lerPreferencia(chave) === '1');

  function alternar() {
    setRecolhido(!recolhido);
    gravarPreferencia(chave, recolhido ? '0' : '1');
  }

  return [recolhido, alternar];
}
