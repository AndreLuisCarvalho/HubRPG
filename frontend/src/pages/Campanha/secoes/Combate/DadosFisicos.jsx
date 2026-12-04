import { createContext, useContext, useMemo, useRef, useState } from 'react';
import { CaixaDeDados, pedidoDeDano, pedidoDeTeste } from '../../../../components/Dados/CaixaDeDados';
import { lerFormula, rolarDanos, rolarTeste } from '../../../../components/Dados/formula';

export { CaixaDeDados, ChaveDosDados, pedidoDeTeste } from '../../../../components/Dados/CaixaDeDados';

/*
 * Dados físicos no combate. Cada tela escolhe 🎲/✋ (useModoDosDados); quem nunca escolheu segue o que o
 * mestre marcou ao criar o combate (combate.dados.dadosFisicos, que também decide a iniciativa).
 * Quem age no combate pede as rolagens por aqui:
 *   const dados = useDadosDoAtor();
 *   const teste = await dados.teste('3d20+5', { titulo: 'Machete' });     // null = desistiu
 *   const dano = await dados.danos(partes, mult, { titulo: 'Machete' });
 * No virtual, sorteia na hora (como sempre). No físico, abre a caixa para digitar cada dado e devolve
 * o mesmo resultado (maior d20, bônus, crítico e dano calculados pelo app).
 */
const Contexto = createContext(null);

/** O mestre marcou o combate como "dados físicos" ao criar? (dados do combate) */
export const ehFisico = (dadosDoCombate) => Boolean(dadosDoCombate?.dadosFisicos);

export function useDadosDoAtor() {
  return useContext(Contexto);
}

export function DadosDoAtor({ fisico, noCampo = null, children }) {
  const [pedido, setPedido] = useState(null);
  const resolver = useRef(null);

  const valor = useMemo(() => {
    // Com alvo no campo (ataque), pede no teclado embaixo do campo; senão, abre a caixa. Espera o jogador
    const perguntar = (p) => (p.alvoId && noCampo ? noCampo.pedir(p.alvoId, p) : new Promise((resolve) => {
      resolver.current = resolve;
      setPedido(p);
    }));
    return {
      fisico,
      teste(formula, info = {}) {
        if (!fisico) return Promise.resolve(rolarTeste(lerFormula(formula) ?? lerFormula('1d20')));
        return perguntar(pedidoDeTeste(formula, info));
      },
      danos(partes, mult = 1, info = {}) {
        const p = fisico && pedidoDeDano(partes, mult, info);
        return p ? perguntar(p) : Promise.resolve(rolarDanos(partes, mult));   // só bônus fixo: nada a rolar
      },
    };
  }, [fisico, noCampo]);

  function fechar(resultado) {
    resolver.current?.(resultado);
    resolver.current = null;
    setPedido(null);
  }

  return (
    <Contexto.Provider value={valor}>
      {children}
      {pedido && <CaixaDeDados pedido={pedido} onPronto={fechar} />}
    </Contexto.Provider>
  );
}
