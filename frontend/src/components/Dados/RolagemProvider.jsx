import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { CaixaDeDados, pedidoDeDano, pedidoDeTeste } from './CaixaDeDados';
import { useModoDosDados } from './modoDosDados';
import { RolagemContexto } from './rolagem';

// A mesa (dados 3D, ~190 KB com o three.js). Baixa de fundo logo depois de abrir a campanha,
// com o celular parado (ver abaixo): na primeira rolagem já está pronta, sem engasgo
const carregarMesa = () => import('./MesaDeDados');
const MesaDeDados = lazy(carregarMesa);

/**
 * Baixa de fundo o que a mesa usa (os dados 3D e, se pedir, outras telas pesadas) quando o
 * navegador estiver ocioso. Não baixa no modo "economia de dados" do celular nem em internet 2G:
 * aí fica como antes (baixa na hora de usar).
 */
export function baixarDeFundo(...carregadores) {
  const conexao = navigator.connection;
  if (conexao?.saveData || /2g/.test(conexao?.effectiveType ?? '')) return () => {};
  const rodar = () => carregadores.forEach((c) => c().catch(() => {}));
  if ('requestIdleCallback' in window) {
    const id = window.requestIdleCallback(rodar, { timeout: 4000 });
    return () => window.cancelIdleCallback(id);
  }
  const t = setTimeout(rodar, 2500);
  return () => clearTimeout(t);
}

const LIMITE_HISTORICO = 8;

// Dados físicos: a caixa para digitar os dados deste pedido (null se não há dado a rolar)
function caixaDoPedido(p) {
  const info = { titulo: p.titulo, sobretitulo: p.subtitulo };
  if (p.tipo === 'dano') return pedidoDeDano(p.partes ?? [{ formula: p.formula }], p.mult ?? 1, info);
  return pedidoDeTeste(p.formula, info);
}

/** Dá a mesa de dados para tudo o que estiver dentro. As rolagens ficam só neste navegador. */
export default function RolagemProvider({ children }) {
  const [pedido, setPedido] = useState(null);
  // Dados físicos: o pedido espera os valores digitados antes de ir para a mesa
  const [fisico, setFisico] = useState(null);
  const [historico, setHistorico] = useState([]);
  const { fisico: maoNaMesa } = useModoDosDados();

  // Os dados 3D descem de fundo assim que a campanha abre
  useEffect(() => baixarDeFundo(carregarMesa), []);

  const aberta = Boolean(pedido || fisico);
  const valor = useMemo(() => {
    // "chave" nova a cada pedido: a mesa recomeça do zero
    const mostrar = (novo) => setPedido((atual) => ({ ...novo, chave: (atual?.chave ?? 0) + 1 }));
    return {
      disponivel: true,
      aberta,   // a mesa está na tela (o combate segura os avisos enquanto isso)
      // Quem já rolou (o combate) manda "resultado"; senão, no físico, primeiro a caixa
      rolar: (novo) => {
        const caixa = maoNaMesa && !novo.resultado && caixaDoPedido(novo);
        if (!caixa) return mostrar(novo);
        setPedido(null);
        setFisico({ novo, caixa });
      },
      mostrar,
    };
  }, [aberta, maoNaMesa]);
  // Estáveis: a mesa usa dentro de um efeito
  const registrar = useCallback((r) => setHistorico((h) => [r, ...h].slice(0, LIMITE_HISTORICO)), []);
  const fechar = useCallback(() => setPedido(null), []);

  function digitou(resultado) {
    const { novo } = fisico;
    setFisico(null);
    if (resultado) valor.mostrar({ ...novo, resultado });
  }

  return (
    <RolagemContexto.Provider value={valor}>
      {children}
      {fisico && <CaixaDeDados key={fisico.novo.titulo} pedido={fisico.caixa} onPronto={digitou} />}
      {pedido && (
        <Suspense fallback={null}>
          <MesaDeDados
            key={pedido.chave}
            pedido={pedido}
            historico={historico}
            onRegistrar={registrar}
            onPedir={valor.rolar}
            onFechar={fechar}
          />
        </Suspense>
      )}
    </RolagemContexto.Provider>
  );
}
