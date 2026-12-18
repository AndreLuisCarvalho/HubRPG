import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useSearchParams } from 'react-router-dom';
import Modal from '../../../../components/Modal/Modal';
import { useVitrine } from '../../../../components/EscolherFoto/vitrine';
import { api } from '../../../../services/api';
import { useAoMudar } from '../../../../services/tempoReal';
import { useConta } from '../../../../conta/conta';
import { useVisao } from '../../visao';
import CartaoPino from './CartaoPino';
import FormMapa from './FormMapa';
import FormEscala from './FormEscala';
import FormNota from './FormNota';
import FormPino from './FormPino';
import FormRegiao from './FormRegiao';
import FormRota from './FormRota';
import { caminhoAte, CORES_LUZ, LUZ_DO_AGENTE, MAPA_NOVO, novaLuz, novaNota, novaRegiao, novaRota, novoPino } from './regrasMapa';
import useMapaAoVivo from './useMapaAoVivo';
import useRabiscos from './useRabiscos';
import HallSessoes from './HallSessoes';
import IconeMapa from './IconeMapa';
import { mapasDaSessao } from '../Sessoes/EncerrarMapas';
import Visualizador from './Visualizador';
import styles from './Mapas.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

const semPesados = ({ imagem: _imagem, nevoa: _nevoa, ...resto }) => resto;
const comPadroes = (m) => ({ ...m, dados: { ...MAPA_NOVO.dados, ...m.dados } });

// Tamanhos do pincel da névoa (raio na tela, em px)
const PINCEIS = [{ rotulo: 'P', nome: 'Pequeno', raio: 28 }, { rotulo: 'M', nome: 'Médio', raio: 60 }, { rotulo: 'G', nome: 'Grande', raio: 120 }];

// Névoa: pintar à mão (pincel) ou arrastar uma forma no mapa
const FORMAS_NEVOA = [
  { id: 'pincel', rotulo: 'Pincel', dica: 'Pinte à mão por onde passar.' },
  { id: 'circulo', rotulo: 'Círculo', dica: 'Toque no centro e arraste até a borda do círculo.' },
  { id: 'retangulo', rotulo: 'Retângulo', dica: 'Arraste de um canto ao outro do retângulo.' },
  { id: 'triangulo', rotulo: 'Triângulo', dica: 'Arraste da ponta do triângulo até a base.' },
];

// Caneta do mestre: cores e espessuras (px na tela; a pressão da caneta engrossa/afina)
const CORES_CANETA = [
  { nome: 'Giz', cor: '#ece6d6' },
  { nome: 'Vermelho', cor: '#e5484d' },
  { nome: 'Amarelo', cor: '#f2c94c' },
  { nome: 'Azul', cor: '#4ea1ff' },
  { nome: 'Verde', cor: '#4cc38a' },
];
const ESPESSURAS = [{ rotulo: 'Fino', esp: 3 }, { rotulo: 'Médio', esp: 6 }, { rotulo: 'Grosso', esp: 12 }];

/**
 * Mapas da campanha: vários mapas ligados por pinos de passagem, pinos com links para as outras abas,
 * névoa pintada pelo mestre, tokens dos agentes e rotas tracejadas.
 * Visão do mestre (edita tudo) e dos jogadores (só o revelado).
 */
export default function Mapas({ campanha }) {
  const navigate = useNavigate();
  const [busca, setBusca] = useSearchParams();
  const [mapas, setMapas] = useState(null);
  // Carregados ao abrir cada mapa: id → { imagem, nevoa } ('' = pergaminho em branco / tudo coberto)
  const [pesados, setPesados] = useState({});
  const pesadosRef = useRef(pesados);
  pesadosRef.current = pesados;
  // Imagem em primeira pessoa (POV) de cada mapa que tem uma: id → data URL (vem à parte, ao abrir)
  const [povs, setPovs] = useState({});
  const povsRef = useRef(povs);
  povsRef.current = povs;
  const pedindoPov = useRef(new Set());
  function carregarPov(id, deNovo = false) {
    if (!id || pedindoPov.current.has(id) || (!deNovo && povsRef.current[id] !== undefined)) return;
    pedindoPov.current.add(id);
    api.povDoMapa(id)
      .then((pov) => setPovs((p) => ({ ...p, [id]: pov })))
      .catch(() => {})
      .finally(() => pedindoPov.current.delete(id));
  }
  // Organizar: o mestre arrasta os mapas da lista para a ordem que quiser
  const [organizando, setOrganizando] = useState(false);
  const [arrasto, setArrasto] = useState(null);   // { id, ids: ordem sendo arrastada }
  const listaRef = useRef(null);
  const [catalogo, setCatalogo] = useState({ sessoes: [], arquivos: [], itens: [], fichas: [], puzzles: [] });
  const [erro, setErro] = useState('');
  const [visao, trocarVisao, podeTrocarVisao] = useVisao(campanha.id);
  const [ferramenta, setFerramenta] = useState('mover');
  const [menuMapa, setMenuMapa] = useState(false);   // painel "Mapa" (mapa atual, editar) aberto
  // Barra de ferramentas escondida (fica guardado no aparelho): o mapa fica livre
  const [barraEscondida, setBarraEscondida] = useState(() => localStorage.getItem('hubrpg:mapa-barra-escondida') === '1');
  const [pincel, setPincel] = useState(PINCEIS[1].raio);
  const [formaNevoa, setFormaNevoa] = useState('pincel');
  const [caneta, setCaneta] = useState({ cor: CORES_CANETA[1].cor, esp: ESPESSURAS[1].esp });
  const [agenteEscolhido, setAgenteEscolhido] = useState(null);   // ficha a pôr no mapa
  const [rascunho, setRascunho] = useState(null);   // pontos da rota sendo desenhada
  const [rascunhoRegiao, setRascunhoRegiao] = useState([]);   // pontos do cômodo (polígono) sendo desenhado
  const [formaComodo, setFormaComodo] = useState('retangulo');   // cômodo novo: 'retangulo' | 'livre'
  // Como o mapa entrou: { tipo: 'entrar' } (de um cômodo) ou { tipo: 'sair', foco: pontos do cômodo }
  const [transicao, setTransicao] = useState(null);
  const vitrine = useVitrine();   // "Mostrar para todos" (imagem do pino)
  const [veioDe, setVeioDe] = useState(null);  // { para, de }: chegou em "para" por um pino de "de" (botão Voltar)
  const [selecionado, setSelecionado] = useState(null);
  const [janela, setJanela] = useState(null);   // { modo: 'mapa' | 'pino' | 'rota', ... }
  const mestre = visao === 'mestre';
  const { usuario } = useConta();
  const [relatorios, setRelatorios] = useState([]);   // relatórios de mapa (hall do mestre)
  const carregarRelatorios = () => api.relatoriosMapa(campanha.id).then(setRelatorios).catch(() => {});

  useEffect(() => {
    const efeito = { ativo: true };
    const ou = (p) => p.catch(() => []);
    Promise.all([
      api.listarMapas(campanha.id),
      ou(api.listarSessoes(campanha.id)),
      ou(api.listarArquivos(campanha.id)),
      ou(api.listarItens(campanha.id)),
      ou(api.listarFichas(campanha.id)),
      api.focoDoMapa(campanha.id).catch(() => ({ mapaId: null })),
      ou(api.listarPuzzles(campanha.id)),
    ])
      .then(([m, sessoes, arquivos, itens, fichas, foco, puzzles]) => {
        if (!efeito.ativo) return;
        setMapas(m.map(comPadroes));
        setCatalogo({ sessoes, arquivos, itens, fichas, puzzles });
        // Sem um mapa pedido no endereço: abre onde o mestre está (se a conta puder ver)
        const pedido = new URLSearchParams(window.location.search).get('mapa');
        // (o mestre começa no hall das sessões, sem pular para um mapa)
        if (!pedido && !mestre && foco.mapaId && m.some((x) => x.id === foco.mapaId)) setBusca({ mapa: String(foco.mapaId) }, { replace: true });
      })
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- só ao abrir a campanha
  }, [campanha.id]);

  // Tempo real: o mestre mexeu num mapa (pinos, névoa, revelou outro). Recarrega a lista e,
  // do mapa que mudou, a imagem e a névoa de novo.
  // Sem "piscar": a tela nunca descarta o mapa aberto. Mudança leve (pinos, tokens…) só recarrega a
  // lista; se a imagem ou a névoa mudaram, baixa as novas em segundo plano e troca quando chegam.
  useAoMudar(campanha.id, ['mapas'], (eventos) => {
    const tudo = eventos.some((e) => e.tabela === '*');
    api.listarMapas(campanha.id).then((m) => setMapas(m.map(comPadroes))).catch(() => {});
    // POV trocada: baixa de novo a de quem já tinha aberto
    for (const e of eventos) {
      if (e.pov && e.id && povsRef.current[e.id] !== undefined) carregarPov(e.id, true);
    }
    const pesadosMudaram = tudo
      ? Object.keys(pesadosRef.current).map(Number)
      : [...new Set(eventos.filter((e) => !e.leve && e.id).map((e) => e.id))];
    for (const id of pesadosMudaram) {
      if (pesadosRef.current[id] === undefined) continue;   // ainda não foi aberto: baixa quando abrir
      api.buscarMapa(id)
        .then((mapa) => setPesados((p) => {
          const antes = p[id];
          const imagem = mapa.imagem ?? '';
          const nevoa = mapa.nevoa ?? '';
          return antes && antes.imagem === imagem && antes.nevoa === nevoa ? p : { ...p, [id]: { imagem, nevoa } };
        }))
        .catch(() => {});
    }
  });

  // Hall: relatórios ao abrir; sessões e relatórios de novo quando mudarem (aviso "sessoes")
  useEffect(() => { if (mestre) carregarRelatorios(); }, [mestre]);   // eslint-disable-line react-hooks/exhaustive-deps
  useAoMudar(campanha.id, ['sessoes'], () => {
    api.listarSessoes(campanha.id).then((sessoes) => setCatalogo((c) => ({ ...c, sessoes }))).catch(() => {});
    if (mestre) carregarRelatorios();
  }, { esperar: false });
  const trocarSessao = (sessao) => setCatalogo((c) => ({ ...c, sessoes: c.sessoes.map((x) => (x.id === sessao.id ? sessao : x)) }));

  const visiveis = (mapas ?? []).filter((m) => mestre || !m.dados.oculto);
  const pedido = Number(busca.get('mapa'));

  // Hall das sessões (mestre): sem sessão escolhida nem mapa pedido, mostra o hall.
  // sessaoSel: 'todos' | 'sem' | id da sessão — filtra a lista de mapas (cômodos vão com o mapa de fora)
  const sessaoSel = mestre ? busca.get('sessao') : null;
  const noHall = mestre && !sessaoSel && !pedido;
  const sessoesCampanha = catalogo.sessoes ?? [];
  const sessaoEscolhida = sessaoSel && !['todos', 'sem'].includes(sessaoSel) ? sessoesCampanha.find((x) => String(x.id) === sessaoSel) ?? null : null;
  const raizDe = (m) => {
    let atualM = m;
    for (let i = 0; i < 20 && atualM?.dados.paiId; i += 1) atualM = (mapas ?? []).find((x) => x.id === atualM.dados.paiId) ?? null;
    return atualM ?? m;
  };
  const ligadosEmSessao = new Set(sessoesCampanha.flatMap(mapasDaSessao));
  const naSessao = (m) => {
    if (!sessaoSel || sessaoSel === 'todos') return true;
    const raiz = raizDe(m);
    if (sessaoSel === 'sem') return !ligadosEmSessao.has(raiz.id);
    return mapasDaSessao(sessaoEscolhida).includes(raiz.id);
  };
  const filtrados = visiveis.filter(naSessao);
  const atual = noHall ? null : visiveis.find((m) => m.id === pedido) ?? filtrados[0] ?? null;
  const jogadoresMovem = Boolean(atual?.dados.jogadoresMovem);

  // Tempo real: o mestre trocou de mapa ou entrou/saiu de um cômodo. As telas na visão dos
  // Jogadores vão junto: a dos jogadores e a do próprio mestre em Jogadores (a da TV da mesa).
  // Se o mapa for oculto para os jogadores, ficam onde estão.
  const conduzido = !mestre;
  useAoMudar(campanha.id, ['foco-mapa'], (eventos) => {
    if (!conduzido || jogadoresMovem) return;   // visão liberada: o jogador navega sozinho
    const ultimo = eventos.filter((e) => e.tabela === 'foco-mapa').at(-1);
    if (!ultimo?.id) return;
    const seguir = (lista) => {
      const mapa = lista.find((x) => x.id === ultimo.id && !x.dados.oculto);
      if (mapa && mapa.id !== atual?.id) irPara(mapa.id, ultimo.como ?? null, false);
    };
    if (mapas?.some((x) => x.id === ultimo.id)) seguir(mapas);
    else api.listarMapas(campanha.id).then((m) => { const lista = m.map(comPadroes); setMapas(lista); seguir(lista); }).catch(() => {});
  }, { esperar: false });
  const carregado = atual ? pesados[atual.id] : undefined;
  // Caneta do mestre: traços que todos veem no mapa aberto e somem sozinhos
  const rabiscos = useRabiscos(campanha.id, atual?.id ?? null, mestre);
  // Ao vivo: tokens sendo arrastados e a câmera do mestre (quando ligada neste mapa)
  const aoVivo = useMapaAoVivo(campanha.id, atual?.id ?? null);
  const cameraAcompanha = Boolean(atual?.dados.cameraAcompanha);

  // A imagem e a névoa só vêm ao abrir o mapa (a lista é leve)
  useEffect(() => {
    if (!atual || pesados[atual.id] !== undefined) return undefined;
    const efeito = { ativo: true };
    api.buscarMapa(atual.id)
      .then((m) => efeito.ativo && setPesados((p) => ({ ...p, [m.id]: { imagem: m.imagem ?? '', nevoa: m.nevoa ?? '' } })))
      .catch((e) => efeito.ativo && setErro(e.message));
    return () => { efeito.ativo = false; };
  }, [atual, pesados]);

  // Com o mapa aberto na tela, os outros mapas da lista descem de fundo, um de cada vez: trocar de
  // mapa depois abre na hora (sem esperar a imagem grande)
  const tentadosDeFundo = useRef(new Set());
  useEffect(() => {
    if (!atual || carregado === undefined || !mapas) return undefined;
    const proximo = mapas.find((m) => m.id !== atual.id && pesados[m.id] === undefined && !tentadosDeFundo.current.has(m.id));
    if (!proximo) return undefined;
    const t = setTimeout(() => {
      tentadosDeFundo.current.add(proximo.id);
      api.buscarMapa(proximo.id)
        .then((m) => setPesados((p) => (p[m.id] !== undefined ? p : { ...p, [m.id]: { imagem: m.imagem ?? '', nevoa: m.nevoa ?? '' } })))
        .catch(() => {});
    }, 1200);
    return () => clearTimeout(t);
  }, [atual, carregado, mapas, pesados]);

  // A POV do mapa aberto já vem junto: a troca Planta ↔ Primeira pessoa fica na hora
  useEffect(() => {
    if (atual?.dados.temPov) carregarPov(atual.id);
  }, [atual?.id, atual?.dados.temPov]);   // eslint-disable-line react-hooks/exhaustive-deps
  // A POV de um mapa para os formulários: '' sem POV, undefined enquanto baixa
  const povDe = (id) => (id && (mapas ?? []).find((m) => m.id === id)?.dados.temPov ? povs[id] : '');
  const emPov = Boolean(atual?.dados.temPov && atual.dados.vista === 'pov');
  const imagemPov = atual ? povs[atual.id] : undefined;
  const alternarVista = () => salvarDados(atual, { ...atual.dados, vista: emPov ? 'planta' : 'pov' });

  // Grava a POV (undefined = não mexeu) e atualiza o aviso temPov do mapa
  async function gravarPov(mapaId, pov) {
    if (pov === undefined || !mapaId) return;
    const salvo = await api.salvarPov(mapaId, pov);
    setPovs((p) => ({ ...p, [mapaId]: pov }));
    setMapas((lista) => lista.map((m) => (m.id === mapaId ? { ...m, dados: { ...m.dados, ...salvo.dados } } : m)));
  }

  /* ---------- Ordem dos mapas (organizar arrastando) ---------- */
  function soltarOrdem(idsDaTela) {
    // A lista na tela pode ser só os mapas de uma sessão: eles trocam de lugar entre si, nos mesmos
    // "lugares" que ocupavam na ordem da campanha toda
    const raizes = mapas.filter((m) => !m.dados.paiId).map((m) => m.id);
    const naTela = new Set(idsDaTela);
    const fila = [...idsDaTela];
    const ordem = raizes.map((id) => (naTela.has(id) ? fila.shift() : id));
    if (ordem.every((id, i) => id === raizes[i])) return;
    // Sem mapa no endereço, o aberto é o 1º da lista: fixa ele, para não trocar de mapa ao reordenar
    if (!pedido && atual) setBusca(sessaoSel ? { sessao: sessaoSel, mapa: String(atual.id) } : { mapa: String(atual.id) }, { replace: true });
    const posicao = new Map(ordem.map((id, i) => [id, i]));
    setMapas((lista) => [...lista].sort((a, b) => (posicao.get(a.id) ?? Infinity) - (posicao.get(b.id) ?? Infinity)));
    api.ordenarMapas(campanha.id, ordem).catch((e) => setErro(`Não foi possível salvar a ordem: ${e.message}`));
  }

  // Onde o dedo/mouse está: o mapa embaixo dele (fora o arrastado) e se é antes ou depois dele
  function moverArrasto(e) {
    if (!arrasto) return;
    const botoes = [...(listaRef.current?.querySelectorAll('[data-mapa]') ?? [])];
    const alvo = botoes.find((b) => {
      if (Number(b.dataset.mapa) === arrasto.id) return false;
      const r = b.getBoundingClientRect();
      return e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4;
    });
    if (!alvo) return;
    const r = alvo.getBoundingClientRect();
    const alvoId = Number(alvo.dataset.mapa);
    setArrasto((a) => {
      const ids = a.ids.filter((id) => id !== a.id);
      const i = ids.indexOf(alvoId) + (e.clientX > r.left + r.width / 2 ? 1 : 0);
      ids.splice(i, 0, a.id);
      return ids.every((id, k) => id === a.ids[k]) ? a : { ...a, ids };
    });
  }

  // Teclado (organizando): ← → anda uma posição
  function andarComTeclado(e, id, idsDaTela) {
    const passo = { ArrowLeft: -1, ArrowUp: -1, ArrowRight: 1, ArrowDown: 1 }[e.key];
    if (!passo) return;
    e.preventDefault();
    const i = idsDaTela.indexOf(id);
    const j = i + passo;
    if (j < 0 || j >= idsDaTela.length) return;
    const ids = [...idsDaTela];
    [ids[i], ids[j]] = [ids[j], ids[i]];
    soltarOrdem(ids);
    requestAnimationFrame(() => listaRef.current?.querySelector(`[data-mapa="${id}"]`)?.focus());
  }

  function trocarFerramenta(nova) {
    setFerramenta((f) => (f === nova ? 'mover' : nova));
    setSelecionado(null);
    setRascunhoRegiao([]);
    if (nova !== 'rota') setRascunho(null);
    if (nova !== 'token') setAgenteEscolhido(null);
  }

  // avisar: o mestre leva os jogadores junto (false quando a tela só está seguindo o mestre)
  function irPara(id, comoEntra = null, avisar = true) {
    setSelecionado(null);
    setFerramenta('mover');
    setMenuMapa(false);
    setRascunho(null);
    setRascunhoRegiao([]);
    setTransicao(comoEntra);
    setVeioDe(null);
    setBusca(sessaoSel ? { sessao: sessaoSel, mapa: String(id) } : { mapa: String(id) });
    if (avisar && campanha.papel === 'mestre') api.focarMapa(campanha.id, id, comoEntra).catch(() => {});
  }

  // Voltar ao mapa "pai" de um cômodo: começa enquadrado no cômodo e afasta
  function voltarPara(destino) {
    const regiao = atual?.dados.paiId === destino.id && destino.dados.regioes.find((r) => r.id === atual.dados.regiaoId);
    irPara(destino.id, regiao ? { tipo: 'sair', foco: regiao.pontos } : null);
  }

  /* ---------- Salvar ---------- */
  function salvarDados(mapa, dados) {
    setMapas((lista) => lista.map((m) => (m.id === mapa.id ? { ...m, dados } : m)));
    api.atualizarMapa(mapa.id, { nome: mapa.nome, dados }).catch((e) => setErro(`Não foi possível salvar: ${e.message}`));
  }

  const mudar = (campo, fn) => salvarDados(atual, { ...atual.dados, [campo]: fn(atual.dados[campo] ?? []) });
  const trocarNaLista = (lista, chave, obj) => (lista.some((x) => x[chave] === obj[chave])
    ? lista.map((x) => (x[chave] === obj[chave] ? obj : x))
    : [...lista, obj]);

  function salvarNevoa(mascara) {
    const mapa = atual;
    setPesados((p) => ({ ...p, [mapa.id]: { ...p[mapa.id], nevoa: mascara } }));
    api.atualizarMapa(mapa.id, { nome: mapa.nome, nevoa: mascara }).catch((e) => setErro(`Não foi possível salvar a névoa: ${e.message}`));
  }

  // imagem: undefined = não mexeu · '' = tirou · dataURL = nova (fica à parte do "dados" do mapa)
  function salvarPino(pino, imagem) {
    mudar('pinos', (ps) => trocarNaLista(ps, 'id', pino));
    if (imagem !== undefined) {
      api.salvarImagemDoPino(atual.id, pino.id, imagem).catch((e) => setErro(`Não foi possível salvar a imagem do pino: ${e.message}`));
    }
    setJanela(null);
    setSelecionado({ tipo: 'pino', id: pino.id });
  }

  async function apagarPino(pino) {
    if (!(await confirmar({ titulo: 'Apagar o pino?', texto: `“${pino.nome || 'sem nome'}” sai do mapa.`, confirmar: 'Apagar', perigo: true }))) return;
    mudar('pinos', (ps) => ps.filter((p) => p.id !== pino.id));
    if (pino.temImagem) api.salvarImagemDoPino(atual.id, pino.id, '').catch(() => {});
    setSelecionado(null);
  }

  function salvarRota(rota) {
    mudar('rotas', (rs) => trocarNaLista(rs, 'id', rota));
    setJanela(null);
    setRascunho(null);
    setFerramenta('mover');
  }

  function salvarNota(nota) {
    mudar('notas', (ns) => trocarNaLista(ns, 'id', nota));
    setJanela(null);
  }

  async function apagarNota(nota) {
    if (!(await confirmar({ titulo: 'Apagar este post-it?', confirmar: 'Apagar', perigo: true }))) return;
    mudar('notas', (ns) => ns.filter((n) => n.id !== nota.id));
    setJanela(null);
    setSelecionado(null);
  }

  function salvarEscala(escala) {
    salvarDados(atual, { ...atual.dados, escala });
    setJanela(null);
    setFerramenta('regua');   // já dá para medir
  }

  // Só um mapa é o "atual" (onde o grupo está): aparece na Visão geral
  function marcarAtual() {
    const ligar = !atual.dados.atual;
    for (const m of mapas) {
      if (m.id === atual.id) salvarDados(m, { ...m.dados, atual: ligar });
      else if (ligar && m.dados.atual) salvarDados(m, { ...m.dados, atual: false });
    }
  }

  async function apagarRota(rota) {
    if (!(await confirmar({ titulo: 'Apagar a rota?', texto: `“${rota.nome || 'sem nome'}” sai do mapa.`, confirmar: 'Apagar', perigo: true }))) return;
    mudar('rotas', (rs) => rs.filter((r) => r.id !== rota.id));
    setJanela(null);
    setSelecionado(null);
  }

  // Luz puxada do painel: o ícone segue o dedo e, ao soltar sobre o mapa, vira uma luz
  const [puxando, setPuxando] = useState(null);
  const [luzSolta, setLuzSolta] = useState(null);
  function puxarLuz(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    setPuxando({ x: e.clientX, y: e.clientY });
    const mexer = (ev) => setPuxando({ x: ev.clientX, y: ev.clientY });
    const fim = (ev) => {
      window.removeEventListener('pointermove', mexer);
      window.removeEventListener('pointerup', fim);
      window.removeEventListener('pointercancel', fim);
      setPuxando(null);
      if (ev.type === 'pointerup') setLuzSolta({ cx: ev.clientX, cy: ev.clientY, n: Date.now() });
    };
    window.addEventListener('pointermove', mexer);
    window.addEventListener('pointerup', fim);
    window.addEventListener('pointercancel', fim);
  }
  function porLuzEm(x, y) {
    const nova = novaLuz(x, y);
    salvarDados(atual, { ...atual.dados, luzAtiva: true, luzes: [...(atual.dados.luzes ?? []), nova] });
    setSelecionado({ tipo: 'luz', id: nova.id });
  }

  // Clique no mapa com uma ferramenta de clique
  function clicarMapa(x, y) {
    if (ferramenta === 'pino') setJanela({ modo: 'pino', pino: novoPino(x, y) });
    if (ferramenta === 'rota') setRascunho((r) => [...(r ?? []), { x, y }]);
    if (ferramenta === 'texto') setJanela({ modo: 'nota', nota: novaNota(x, y) });
    if (ferramenta === 'luz') porLuzEm(x, y);
    // Cômodo livre: cada clique é um canto (no retângulo, o desenho é arrastando)
    if (ferramenta === 'comodo' && formaComodo === 'livre') setRascunhoRegiao((r) => [...r, { x, y }]);
    if (ferramenta === 'token' && agenteEscolhido) {
      mudar('tokens', (ts) => trocarNaLista(ts, 'fichaId', { fichaId: agenteEscolhido, x, y }));
      setAgenteEscolhido(null);
      setFerramenta('mover');
    }
  }

  function mover(tipo, id, pos) {
    // Jogador movendo o próprio agente: só o token, por uma rota própria (não reenvia o mapa)
    if (!mestre) {
      if (tipo !== 'token') return;
      const mapa = atual;
      if (porPedido) {
        // Não anda sozinho: vira um pedido que o mestre permite ou nega
        const t = mapa.dados.tokens.find((k) => k.fichaId === id);
        setMapas((lista) => lista.map((m) => (m.id === mapa.id
          ? { ...m, dados: { ...m.dados, pedidos: [...(m.dados.pedidos ?? []).filter((p) => p.fichaId !== id), { fichaId: id, ...pos, de: { x: t?.x, y: t?.y } }] } }
          : m)));
        api.pedirMovimento(mapa.id, id, pos).catch((e) => { setErro(`Não foi possível pedir: ${e.message}`); });
        return;
      }
      setMapas((lista) => lista.map((m) => (m.id === mapa.id
        ? { ...m, dados: { ...m.dados, tokens: m.dados.tokens.map((t) => (t.fichaId === id ? { ...t, ...pos } : t)) } }
        : m)));
      api.moverToken(mapa.id, id, pos).catch((e) => setErro(`Não foi possível mover: ${e.message}`));
      return;
    }
    if (tipo === 'pino') mudar('pinos', (ps) => ps.map((p) => (p.id === id ? { ...p, ...pos } : p)));
    if (tipo === 'token') mudar('tokens', (ts) => ts.map((t) => (t.fichaId === id ? { ...t, ...pos } : t)));
    if (tipo === 'luz') mudar('luzes', (ls) => ls.map((l) => (l.id === id ? { ...l, ...pos } : l)));
    if (tipo === 'nota') mudar('notas', (ns) => ns.map((n) => (n.id === id ? { ...n, ...pos } : n)));
    if (tipo === 'vertice') {
      const [regiaoId, indice] = id.split(':');
      mudar('regioes', (rs) => rs.map((r) => (r.id === regiaoId
        ? { ...r, pontos: r.pontos.map((pt, i) => (i === Number(indice) ? { x: pos.x, y: pos.y } : pt)) }
        : r)));
    }
  }

  async function salvarMapa(mapa, pov) {
    if (mapa.id) {
      const salvo = await api.atualizarMapa(mapa.id, mapa);
      setMapas((lista) => lista.map((m) => (m.id === salvo.id ? comPadroes(salvo) : m)));
      if (mapa.imagem !== undefined) setPesados((p) => ({ ...p, [salvo.id]: { ...p[salvo.id], imagem: mapa.imagem } }));
      await gravarPov(salvo.id, pov);
    } else {
      const salvo = await api.criarMapa(campanha.id, { ...mapa, imagem: mapa.imagem ?? '' });
      setMapas((lista) => [...lista, comPadroes(semPesados(salvo))]);
      // Criado dentro de uma sessão: já fica ligado a ela
      if (sessaoEscolhida) {
        const ids = [...mapasDaSessao(sessaoEscolhida), salvo.id];
        api.atualizarSessao(sessaoEscolhida.id, { mapas: JSON.stringify(ids) })
          .then((sessao) => setCatalogo((c) => ({ ...c, sessoes: c.sessoes.map((x) => (x.id === sessao.id ? sessao : x)) })))
          .catch(() => {});
      }
      setPesados((p) => ({ ...p, [salvo.id]: { imagem: salvo.imagem ?? '', nevoa: '' } }));
      if (pov) await gravarPov(salvo.id, pov).catch((e) => setErro(`O mapa foi criado, mas a POV não foi salva: ${e.message}`));
      irPara(salvo.id);
    }
    setJanela(null);
  }

  /* ---------- Cômodos ---------- */
  // A imagem da planta de um cômodo (para o formulário): busca se ainda não veio
  function carregarPlanta(mapaId) {
    if (!mapaId || pesados[mapaId] !== undefined) return;
    api.buscarMapa(mapaId)
      .then((m) => setPesados((p) => ({ ...p, [m.id]: { imagem: m.imagem ?? '', nevoa: m.nevoa ?? '' } })))
      .catch((e) => setErro(e.message));
  }

  function editarRegiao(regiao) {
    carregarPlanta(regiao.mapaId);
    if (mapas.find((m) => m.id === regiao.mapaId)?.dados.temPov) carregarPov(regiao.mapaId);
    setJanela({ modo: 'regiao', regiao });
  }

  // Salva o cômodo; com imagem, cria (ou atualiza) a planta dele, um mapa "dentro" deste
  async function salvarRegiao(regiao, imagem, pov) {
    const pai = atual;
    let mapaId = regiao.mapaId;
    if (imagem && !mapaId) {
      const novo = await api.criarMapa(campanha.id, {
        nome: regiao.nome,
        imagem,
        dados: { ...MAPA_NOVO.dados, pergaminho: pai.dados.pergaminho, oculto: regiao.oculta, paiId: pai.id, regiaoId: regiao.id },
      });
      setMapas((lista) => [...lista, comPadroes(semPesados(novo))]);
      setPesados((ps) => ({ ...ps, [novo.id]: { imagem, nevoa: '' } }));
      mapaId = novo.id;
    } else if (mapaId && imagem === '') {
      await api.excluirMapa(mapaId);
      setMapas((lista) => lista.filter((m) => m.id !== mapaId));
      mapaId = null;
    } else if (mapaId) {
      const planta = mapas.find((m) => m.id === mapaId);
      const dados = { ...planta.dados, oculto: regiao.oculta };
      const salvo = await api.atualizarMapa(mapaId, { nome: regiao.nome, dados, ...(imagem ? { imagem } : {}) });
      setMapas((lista) => lista.map((m) => (m.id === mapaId ? comPadroes(salvo) : m)));
      if (imagem) setPesados((ps) => ({ ...ps, [mapaId]: { ...ps[mapaId], imagem } }));
    }
    if (mapaId) await gravarPov(mapaId, pov);
    salvarDados(pai, { ...pai.dados, regioes: trocarNaLista(pai.dados.regioes, 'id', { ...regiao, mapaId }) });
    setJanela(null);
    setRascunhoRegiao([]);
  }

  async function apagarRegiao(regiao) {
    const aviso = regiao.mapaId ? ' A planta dele (com pinos, tokens e post-its) também será apagada.' : '';
    if (!(await confirmar({ titulo: 'Apagar o cômodo?', texto: `“${regiao.nome || 'sem nome'}” sai do mapa.${aviso}`, confirmar: 'Apagar', perigo: true }))) return;
    try {
      if (regiao.mapaId) {
        await api.excluirMapa(regiao.mapaId);
        setMapas((lista) => lista.filter((m) => m.id !== regiao.mapaId));
      }
      mudar('regioes', (rs) => rs.filter((r) => r.id !== regiao.id));
      setJanela(null);
      setSelecionado(null);
    } catch (e) {
      setErro(e.message);
    }
  }

  // Depois do voo da câmera: com planta, entra nela
  function entrarRegiao(regiao) {
    if (regiao.mapaId && mapas.some((m) => m.id === regiao.mapaId)) irPara(regiao.mapaId, { tipo: 'entrar' });
  }

  // Lápis do hall: abre o formulário do mapa sem entrar nele (busca a imagem e a POV antes)
  async function editarMapaDoHall(id) {
    const mapa = mapas.find((m) => m.id === id);
    if (!mapa) return;
    try {
      const completo = await api.buscarMapa(id);
      setPesados((p) => ({ ...p, [id]: { imagem: completo.imagem ?? '', nevoa: completo.nevoa ?? '' } }));
      if (mapa.dados.temPov) carregarPov(id);
      setJanela({ modo: 'mapa', mapa: { ...mapa, imagem: completo.imagem ?? '' } });
    } catch (e) {
      setErro(e.message);
    }
  }

  async function excluirMapa(mapa) {
    const plantas = mapas.filter((m) => m.dados.paiId === mapa.id);
    const aviso = plantas.length ? ` As plantas dos ${plantas.length} cômodos dele também serão apagadas.` : '';
    if (!(await confirmar({ titulo: 'Apagar o mapa?', texto: `“${mapa.nome}” e tudo o que há nele.${aviso} Isso não pode ser desfeito.`, confirmar: 'Apagar mapa', perigo: true }))) return;
    try {
      await Promise.all(plantas.map((m) => api.excluirMapa(m.id)));
      await api.excluirMapa(mapa.id);
      setMapas((lista) => lista.filter((m) => m.id !== mapa.id && m.dados.paiId !== mapa.id));
      setJanela(null);
      setBusca(sessaoSel ? { sessao: sessaoSel } : {});
    } catch (e) {
      setErro(e.message);
    }
  }

  /* ---------- Links dos pinos ---------- */
  const base = `/campanha/${campanha.endereco}`;
  function linkDe(pino) {
    const { tipo, id } = pino.link ?? {};
    if (tipo === 'mapa') {
      const m = visiveis.find((x) => x.id === id);
      return m && { rotulo: `Entrar em ${m.nome}`, abrir: () => { irPara(m.id); if (atual) setVeioDe({ para: m.id, de: atual.id }); } };
    }
    if (tipo === 'arquivo') {
      const a = catalogo.arquivos.find((x) => x.id === id);
      return a && (mestre || a.dados.liberado) && { rotulo: `Abrir arquivo: ${a.titulo}`, abrir: () => navigate(`${base}/arquivos?abrir=${id}`) };
    }
    if (tipo === 'item') {
      const i = catalogo.itens.find((x) => x.id === id);
      return i && { rotulo: `Ver item: ${i.nome}`, abrir: () => navigate(`${base}/itens?abrir=${id}`) };
    }
    if (tipo === 'ficha') {
      // Ficha de NPC/monstro tem segredos: na visão dos jogadores só as fichas dos agentes
      const f = catalogo.fichas.find((x) => x.id === id);
      return f && (mestre || f.tipo === 'jogador') && { rotulo: `Abrir ficha: ${f.nome}`, abrir: () => navigate(`${base}/fichas/${id}`) };
    }
    if (tipo === 'puzzle') {
      // Jogador: a lista já vem só com os liberados
      const p = (catalogo.puzzles ?? []).find((x) => x.id === id);
      return p && { rotulo: `Abrir puzzle: ${p.nome}`, abrir: () => navigate(`${base}/puzzles?abrir=${id}`) };
    }
    if (tipo === 'sessao') {
      const s = catalogo.sessoes.find((x) => x.id === id);
      return s && { rotulo: `Ver Sessão ${s.numero}${s.titulo ? `: ${s.titulo}` : ''}`, abrir: () => navigate(`${base}/sessoes`) };
    }
    return null;
  }

  const TIPO_FICHA = { jogador: 'Agente', npc: 'NPC', monstro: 'Monstro' };
  const destinos = {
    mapa: (mapas ?? []).filter((m) => m.id !== atual?.id).map((m) => ({ valor: String(m.id), rotulo: m.nome, detalhe: m.dados.oculto ? 'oculto' : '' })),
    arquivo: catalogo.arquivos.map((a) => ({ valor: String(a.id), rotulo: a.titulo, detalhe: a.dados.caso })),
    item: catalogo.itens.map((i) => ({ valor: String(i.id), rotulo: i.nome })),
    ficha: catalogo.fichas.map((f) => ({ valor: String(f.id), rotulo: f.nome, detalhe: TIPO_FICHA[f.tipo] })),
    sessao: catalogo.sessoes.map((s) => ({ valor: String(s.id), rotulo: `Sessão ${s.numero}`, detalhe: s.titulo })),
    puzzle: (catalogo.puzzles ?? []).map((p) => ({ valor: String(p.id), rotulo: p.nome, detalhe: p.dados.liberado ? '' : 'rascunho' })),
  };

  /* ---------- O que vai para a tela ---------- */
  const agentes = catalogo.fichas.filter((f) => f.tipo === 'jogador');
  const pinos = atual ? atual.dados.pinos.filter((p) => mestre || !p.oculto) : [];
  const rotas = atual ? atual.dados.rotas.filter((r) => mestre || !r.oculta) : [];
  const notas = atual ? atual.dados.notas.filter((n) => mestre || !n.oculta) : [];
  const tokens = atual
    ? atual.dados.tokens.flatMap((t) => {
      const ficha = agentes.find((a) => a.id === t.fichaId);
      return ficha ? [{ id: t.fichaId, x: t.x, y: t.y, nome: ficha.nome, foto: ficha.imagem, luz: t.luz }] : [];
    })
    : [];
  const caminho = atual ? caminhoAte(atual.id, visiveis) : [];
  const usaNevoa = Boolean(atual?.dados.usarNevoa);

  // Movimentação dos jogadores neste mapa: travada (só o mestre move e conduz a visão) ou liberada
  // (cada jogador arrasta o token do próprio agente e navega o mapa como quiser)
  const meusAgentes = new Set(agentes.filter((a) => a.dono_id != null && a.dono_id === usuario?.id).map((a) => a.id));
  // Por pedido: o jogador arrasta o próprio token até onde quer ir e o mestre permite ou nega
  const porPedido = Boolean(atual?.dados.porPedido) && !jogadoresMovem;
  const turnos = atual?.dados.turnos?.ativo ? atual.dados.turnos : null;
  // Ordem da vez: a que o mestre arrumou + quem ainda não entrou nela (na ordem dos tokens)
  const ordemDaVez = turnos
    ? [...(turnos.ordem ?? []).filter((id) => tokens.some((t) => t.id === id)), ...tokens.map((t) => t.id).filter((id) => !(turnos.ordem ?? []).includes(id))]
    : [];
  const vezDe = turnos ? (ordemDaVez.includes(turnos.vez) ? turnos.vez : ordemDaVez[0]) : null;
  const podeArrastar = (tipo, obj) => mestre
    || (tipo === 'token' && meusAgentes.has(obj.id)
      && (jogadoresMovem || (porPedido && (!turnos || vezDe === obj.id))));
  const travado = !mestre && !jogadoresMovem;
  const modoMovimento = jogadoresMovem ? 'todos' : porPedido ? 'pedido' : 'mestre';
  const definirMovimento = (modo) => salvarDados(atual, { ...atual.dados, jogadoresMovem: modo === 'todos', porPedido: modo === 'pedido' });
  const salvarTurnos = (mudanca) => salvarDados(atual, { ...atual.dados, turnos: { ativo: true, ordem: ordemDaVez, vez: vezDe, ...atual.dados.turnos, ...mudanca } });
  const passarAVez = () => {
    const i = ordemDaVez.indexOf(vezDe);
    salvarTurnos({ ordem: ordemDaVez, vez: ordemDaVez[(i + 1) % ordemDaVez.length] });
  };
  const subir = (id, d) => {
    const nova = [...ordemDaVez];
    const i = nova.indexOf(id);
    const j = i + d;
    if (j < 0 || j >= nova.length) return;
    [nova[i], nova[j]] = [nova[j], nova[i]];
    salvarTurnos({ ordem: nova });
  };
  const pedidos = atual ? (atual.dados.pedidos ?? []).filter((p) => tokens.some((t) => t.id === p.fichaId)) : [];
  const nomeDe = (id) => tokens.find((t) => t.id === id)?.nome ?? 'Agente';
  // As duas vão pelo servidor (uma troca só, sem reenviar o mapa): a tela muda na hora
  const tirarDoMapa = (id, andar) => setMapas((lista) => lista.map((m) => {
    if (m.id !== atual.id) return m;
    const p = (m.dados.pedidos ?? []).find((x) => x.fichaId === id);
    return {
      ...m,
      dados: {
        ...m.dados,
        pedidos: (m.dados.pedidos ?? []).filter((x) => x.fichaId !== id),
        tokens: andar && p ? m.dados.tokens.map((t) => (t.fichaId === id ? { ...t, x: p.x, y: p.y } : t)) : m.dados.tokens,
      },
    };
  }));
  const permitir = (id) => {
    tirarDoMapa(id, true);
    api.permitirPedido(atual.id, id).catch((e) => setErro(`Não foi possível permitir: ${e.message}`));
  };
  const negar = (id) => {
    tirarDoMapa(id, false);
    api.tirarPedido(atual.id, id).catch(() => {});
  };

  function cartao(sel) {
    if (sel.tipo === 'pino') {
      const pino = atual.dados.pinos.find((p) => p.id === sel.id);
      return pino && (
        <CartaoPino
          pino={pino}
          link={linkDe(pino)}
          mestre={mestre}
          onFechar={() => setSelecionado(null)}
          onEditar={() => setJanela({ modo: 'pino', pino })}
          onAlternarOculto={() => mudar('pinos', (ps) => ps.map((p) => (p.id === pino.id ? { ...p, oculto: !p.oculto } : p)))}
          onApagar={() => apagarPino(pino)}
          onMostrarImagem={vitrine?.mostrarPino ? () => { setSelecionado(null); vitrine.mostrarPino(atual.id, pino.id).catch((e) => setErro(e.message)); } : undefined}
        />
      );
    }
    if (sel.tipo === 'token') {
      const ficha = agentes.find((a) => a.id === sel.id);
      return ficha && (
        <article className={styles.cartaoPino} style={{ '--c': 'var(--cor)' }}>
          <header>
            <span />
            <div><small>Agente</small><b>{ficha.nome}</b></div>
            <button type="button" className={styles.fecharCartao} onClick={() => setSelecionado(null)} aria-label="Fechar">✕</button>
          </header>
          <button type="button" className={styles.linkPino} onClick={() => navigate(`${base}/fichas/${ficha.id}`)}>Abrir ficha →</button>
          <footer>
            <button type="button" onClick={() => { mudar('tokens', (ts) => ts.filter((t) => t.fichaId !== ficha.id)); setSelecionado(null); }}>
              Tirar do mapa
            </button>
          </footer>
        </article>
      );
    }
    if (sel.tipo === 'regiao') {
      const regiao = atual.dados.regioes.find((r) => r.id === sel.id);
      return regiao && (
        <article className={styles.cartaoPino} style={{ '--c': '#efe3c4' }}>
          <header>
            <span />
            <div><small>Cômodo{regiao.oculta ? ' · oculto' : ''}{regiao.mapaId ? ' · com planta' : ''}</small><b>{regiao.nome || 'Sem nome'}</b></div>
            <button type="button" className={styles.fecharCartao} onClick={() => setSelecionado(null)} aria-label="Fechar">✕</button>
          </header>
          <p>Arraste os pontos brancos para ajustar o contorno.</p>
          {regiao.mapaId && (
            <button type="button" className={styles.linkPino} onClick={() => irPara(regiao.mapaId, { tipo: 'entrar' })}>Entrar no cômodo →</button>
          )}
          <footer>
            <button type="button" onClick={() => editarRegiao(regiao)}>Editar</button>
            <button type="button" className={styles.perigoTexto} onClick={() => apagarRegiao(regiao)}>Apagar</button>
          </footer>
        </article>
      );
    }
    if (sel.tipo === 'nota') {
      const nota = atual.dados.notas.find((n) => n.id === sel.id);
      return nota && (
        <article className={styles.cartaoPino} style={{ '--c': nota.cor }}>
          <header>
            <span />
            <div><small>Post-it{nota.oculta ? ' · oculto' : ''}</small><b>{nota.texto.split('\n')[0]}</b></div>
            <button type="button" className={styles.fecharCartao} onClick={() => setSelecionado(null)} aria-label="Fechar">✕</button>
          </header>
          <footer>
            <button type="button" onClick={() => setJanela({ modo: 'nota', nota })}>Editar</button>
            <button type="button" onClick={() => mudar('notas', (ns) => ns.map((n) => (n.id === nota.id ? { ...n, oculta: !n.oculta } : n)))}>
              {nota.oculta ? 'Mostrar aos jogadores' : 'Ocultar'}
            </button>
            <button type="button" className={styles.perigoTexto} onClick={() => apagarNota(nota)}>Apagar</button>
          </footer>
        </article>
      );
    }
    const rota = atual.dados.rotas.find((r) => r.id === sel.id);
    return rota && (
      <article className={styles.cartaoPino} style={{ '--c': rota.cor }}>
        <header>
          <span />
          <div><small>Rota{rota.oculta ? ' · oculta' : ''}</small><b>{rota.nome || 'Sem nome'}</b></div>
          <button type="button" className={styles.fecharCartao} onClick={() => setSelecionado(null)} aria-label="Fechar">✕</button>
        </header>
        {mestre && (
          <footer>
            <button type="button" onClick={() => setJanela({ modo: 'rota', rota })}>Editar</button>
            <button type="button" onClick={() => mudar('rotas', (rs) => rs.map((r) => (r.id === rota.id ? { ...r, oculta: !r.oculta } : r)))}>
              {rota.oculta ? 'Mostrar aos jogadores' : 'Ocultar'}
            </button>
            <button type="button" className={styles.perigoTexto} onClick={() => apagarRota(rota)}>Apagar</button>
          </footer>
        )}
      </article>
    );
  }

  // Ferramentas do mestre (dentro do mapa: funcionam também em tela cheia).
  // Uma coluna de ícones (no celular, barra embaixo); a ferramenta aberta mostra as opções num painel.
  const GRUPOS = [
    { id: 'desenhar', rotulo: 'Desenhar', ferramentas: ['desenhar', 'borracha'], dica: 'Desenhar no mapa: todos veem, e some sozinho' },
    { id: 'pino', rotulo: 'Pino', ferramentas: ['pino'], dica: 'Pôr um pino no mapa' },
    { id: 'rota', rotulo: 'Rota', ferramentas: ['rota'], dica: 'Marcar um caminho ponto a ponto' },
    { id: 'postit', rotulo: 'Post-it', ferramentas: ['texto'], dica: 'Colar um post-it no mapa' },
    { id: 'comodo', rotulo: 'Cômodos', ferramentas: ['comodo'], dica: 'Marcar cômodos: clicar num cômodo aproxima (ou abre a planta dele)' },
    ...(usaNevoa ? [{ id: 'nevoa', rotulo: 'Névoa', ferramentas: ['revelar', 'cobrir'], dica: 'Revelar e cobrir partes do mapa' }] : []),
    { id: 'luz', rotulo: 'Luz', ferramentas: ['luz'], dica: 'Escurecer o mapa e pôr tochas e lanternas' },
    { id: 'medir', rotulo: 'Medir', ferramentas: ['regua', 'escala'], dica: 'Régua e escala do mapa' },
    { id: 'mapa', rotulo: 'Mapa', ferramentas: [], dica: 'Mapa atual e editar o mapa' },
  ];
  const ICONE_DO_GRUPO = { desenhar: 'desenhar', pino: 'pino', rota: 'rota', postit: 'postit', comodo: 'comodo', luz: 'luz', nevoa: 'nevoa', medir: 'medir', mapa: 'mapa' };
  const grupoAberto = menuMapa ? 'mapa' : GRUPOS.find((g) => g.ferramentas.includes(ferramenta))?.id ?? null;

  function fecharGrupo() {
    setMenuMapa(false);
    setRascunho(null);
    setRascunhoRegiao([]);
    setFerramenta('mover');
  }

  function abrirGrupo(id) {
    if (grupoAberto === id) { fecharGrupo(); return; }
    setMenuMapa(id === 'mapa');
    const primeira = { desenhar: 'desenhar', pino: 'pino', rota: 'rota', postit: 'texto', comodo: 'comodo', luz: 'luz', nevoa: 'revelar', medir: 'regua', mapa: 'mover' }[id];
    setSelecionado(null);
    setRascunhoRegiao([]);
    setAgenteEscolhido(null);
    setRascunho(id === 'rota' ? [] : null);
    setFerramenta(primeira);
  }

  // Opções da ferramenta aberta
  const opcoesDoGrupo = {
    desenhar: (
      <>
        <div className={styles.coresCaneta} role="radiogroup" aria-label="Cor da caneta">
          {CORES_CANETA.map((c) => (
            <button
              key={c.cor}
              type="button"
              role="radio"
              aria-checked={ferramenta === 'desenhar' && caneta.cor === c.cor}
              style={{ '--amostra': c.cor }}
              onClick={() => { setCaneta((x) => ({ ...x, cor: c.cor })); setFerramenta('desenhar'); }}
              title={c.nome}
              aria-label={c.nome}
            />
          ))}
        </div>
        <div className={styles.formaComodo} role="radiogroup" aria-label="Espessura">
          {ESPESSURAS.map((e) => (
            <button
              key={e.esp}
              type="button"
              role="radio"
              aria-checked={caneta.esp === e.esp}
              onClick={() => { setCaneta((x) => ({ ...x, esp: e.esp })); setFerramenta('desenhar'); }}
            >
              {e.rotulo}
            </button>
          ))}
        </div>
        <div className={styles.linhaBotoes}>
          <button type="button" aria-pressed={ferramenta === 'borracha'} onClick={() => setFerramenta((f) => (f === 'borracha' ? 'desenhar' : 'borracha'))} title="Passe por cima de um traço para apagar">
            Borracha
          </button>
          <button type="button" onClick={rabiscos.desfazer} disabled={!rabiscos.tracos.length}>Desfazer</button>
          <button type="button" onClick={rabiscos.limpar} disabled={!rabiscos.tracos.length}>Limpar</button>
        </div>
        <span className={styles.aviso}>Todos veem o que você desenha. Os traços somem sozinhos alguns segundos depois.</span>
      </>
    ),
    pino: <span className={styles.aviso}>Toque no mapa onde vai o pino.</span>,
    postit: <span className={styles.aviso}>Toque no mapa onde vai o post-it.</span>,
    rota: (
      <>
        <span className={styles.aviso}>Toque no mapa para marcar os pontos da rota ({rascunho?.length ?? 0}).</span>
        <div className={styles.linhaBotoes}>
          <button type="button" onClick={() => setRascunho((r) => (r ?? []).slice(0, -1))} disabled={!rascunho?.length}>Desfazer ponto</button>
          <button type="button" aria-pressed="true" disabled={(rascunho?.length ?? 0) < 2} onClick={() => setJanela({ modo: 'rota', rota: novaRota(rascunho) })}>
            Concluir rota
          </button>
        </div>
      </>
    ),
    comodo: (
      <>
        {/* Forma do cômodo novo: retângulo (arrastando) ou livre (ponto a ponto) */}
        {!rascunhoRegiao.length && (
          <div className={styles.formaComodo} role="radiogroup" aria-label="Forma do cômodo">
            <button type="button" role="radio" aria-checked={formaComodo === 'retangulo'} onClick={() => setFormaComodo('retangulo')}><IconeMapa nome="retangulo" tamanho={18} /><span>Retângulo</span></button>
            <button type="button" role="radio" aria-checked={formaComodo === 'livre'} onClick={() => setFormaComodo('livre')}><IconeMapa nome="livre" tamanho={18} /><span>Livre</span></button>
          </div>
        )}
        <span className={styles.aviso}>
          {rascunhoRegiao.length
            ? `Toque nos cantos do cômodo; toque no 1º ponto para fechar (${rascunhoRegiao.length}).`
            : formaComodo === 'retangulo'
              ? 'Arraste no mapa de um canto ao outro do cômodo. Toque num cômodo para editar.'
              : 'Toque nos cantos, um por um; toque no 1º ponto para fechar. Toque num cômodo para editar.'}
        </span>
        {rascunhoRegiao.length > 0 && (
          <div className={styles.linhaBotoes}>
            <button type="button" onClick={() => setRascunhoRegiao((r) => r.slice(0, -1))}>Desfazer ponto</button>
            <button type="button" aria-pressed="true" disabled={rascunhoRegiao.length < 3} onClick={() => setJanela({ modo: 'regiao', regiao: novaRegiao(rascunhoRegiao) })}>
              Fechar cômodo
            </button>
          </div>
        )}
      </>
    ),
    luz: (() => {
      const d = atual?.dados ?? {};
      const luzes = d.luzes ?? [];
      const unidade = d.escala?.unidade ?? '%';
      const escolhida = selecionado?.tipo === 'luz' ? luzes.find((l) => l.id === selecionado.id) : null;
      const trocarLuz = (id, parte) => mudar('luzes', (ls) => ls.map((l) => (l.id === id ? { ...l, ...parte } : l)));
      const trocarAgente = (fichaId, parte) => mudar('tokens', (ts) => ts.map((t) => (t.fichaId === fichaId ? { ...t, luz: { ...LUZ_DO_AGENTE, ...t.luz, ...parte } } : t)));
      return (
        <>
          <button type="button" className={styles.puxarLuz} onPointerDown={puxarLuz} title="Arraste este ícone até o mapa para pôr uma luz">
            <IconeMapa nome="luz" tamanho={26} />
            <span>Arraste para o mapa</span>
          </button>
          <div className={styles.formaComodo} role="radiogroup" aria-label="Escuridão do mapa">
            <button type="button" role="radio" aria-checked={!d.luzAtiva} onClick={() => salvarDados(atual, { ...d, luzAtiva: false })} title="O mapa fica claro, como sempre">
              <IconeMapa nome="olho" tamanho={18} /><span>Claro</span>
            </button>
            <button type="button" role="radio" aria-checked={Boolean(d.luzAtiva)} onClick={() => salvarDados(atual, { ...d, luzAtiva: true })} title="Os jogadores só veem o que está perto de uma luz">
              <IconeMapa nome="luz" tamanho={18} /><span>No escuro</span>
            </button>
          </div>
          <span className={styles.aviso}>
            {d.luzAtiva
              ? 'Os jogadores só veem perto das luzes. Você vê tudo, mais apagado. Toque no mapa para pôr uma luz; arraste para mover.'
              : 'Toque no mapa para pôr uma luz (isso já liga o escuro).'}
          </span>

          {escolhida && (
            <div className={styles.luzEditor} role="group" aria-label="Luz escolhida">
              <div className={styles.cores} role="radiogroup" aria-label="Cor da luz">
                {CORES_LUZ.map((c) => (
                  <button key={c} type="button" role="radio" aria-checked={escolhida.cor === c} style={{ '--c': c }} onClick={() => trocarLuz(escolhida.id, { cor: c })} aria-label={`Cor ${c}`} />
                ))}
              </div>
              <label className={styles.raio}>
                <span>Alcance: {escolhida.raio} {unidade}</span>
                <input type="range" min="1" max="40" step="1" value={escolhida.raio} onChange={(e) => trocarLuz(escolhida.id, { raio: Number(e.target.value) })} />
              </label>
              <div className={styles.formaComodo}>
                <button type="button" aria-pressed={escolhida.tremer} onClick={() => trocarLuz(escolhida.id, { tremer: !escolhida.tremer })}>Tremer (chama)</button>
                <button type="button" aria-pressed={escolhida.ligada !== false} onClick={() => trocarLuz(escolhida.id, { ligada: escolhida.ligada === false })}>{escolhida.ligada === false ? 'Acender' : 'Apagar'}</button>
              </div>
              <button type="button" className={styles.apagarLuz} onClick={() => { mudar('luzes', (ls) => ls.filter((l) => l.id !== escolhida.id)); setSelecionado(null); }}>Remover esta luz</button>
            </div>
          )}

          {luzes.length > 0 && !escolhida && (
            <span className={styles.aviso}>{luzes.length} {luzes.length === 1 ? 'luz' : 'luzes'} no mapa. Toque numa para ajustar.</span>
          )}

          {tokens.length > 0 && (
            <div className={styles.luzAgentes} role="group" aria-label="Luz dos agentes">
              <b>Luz dos agentes</b>
              {tokens.map((t) => (
                <div key={t.id} className={styles.luzAgente}>
                  <button type="button" aria-pressed={Boolean(t.luz?.ligada)} onClick={() => trocarAgente(t.id, { ligada: !t.luz?.ligada })}>
                    <IconeMapa nome="luz" tamanho={18} /><span>{t.nome}</span>
                  </button>
                  {t.luz?.ligada && (
                    <label className={styles.raio}>
                      <span>{t.luz.raio} {unidade}</span>
                      <input type="range" min="1" max="20" step="1" value={t.luz.raio} onChange={(e) => trocarAgente(t.id, { raio: Number(e.target.value) })} aria-label={`Alcance da luz de ${t.nome}`} />
                    </label>
                  )}
                </div>
              ))}
            </div>
          )}
        </>
      );
    })(),
    nevoa: (
      <>
        {/* Revelar ou cobrir */}
        <div className={styles.formaComodo} role="radiogroup" aria-label="Revelar ou cobrir">
          <button type="button" role="radio" aria-checked={ferramenta === 'revelar'} onClick={() => setFerramenta('revelar')} title="Apaga a névoa (os jogadores passam a ver)">
            <IconeMapa nome="olho" tamanho={18} /><span>Revelar</span>
          </button>
          <button type="button" role="radio" aria-checked={ferramenta === 'cobrir'} onClick={() => setFerramenta('cobrir')} title="Pinta a névoa de volta">
            <IconeMapa nome="nevoa" tamanho={18} /><span>Cobrir</span>
          </button>
        </div>
        {/* Como: pincel (pintar à mão) ou uma forma (arrastar no mapa) */}
        <div className={`${styles.formaComodo} ${styles.soIcones}`} role="radiogroup" aria-label="Pincel ou forma">
          {FORMAS_NEVOA.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={formaNevoa === f.id} onClick={() => setFormaNevoa(f.id)} title={f.dica} aria-label={f.rotulo}>
              <IconeMapa nome={f.id} tamanho={18} /><span>{f.rotulo}</span>
            </button>
          ))}
        </div>
        {formaNevoa === 'pincel' ? (
          <div className={styles.formaComodo} role="radiogroup" aria-label="Tamanho do pincel">
            {PINCEIS.map((p) => (
              <button key={p.rotulo} type="button" role="radio" aria-checked={pincel === p.raio} onClick={() => setPincel(p.raio)} title={`Pincel ${p.nome}`}>
                {p.nome}
              </button>
            ))}
          </div>
        ) : (
          <span className={styles.aviso}>{FORMAS_NEVOA.find((f) => f.id === formaNevoa)?.dica}</span>
        )}
        {/* A luz dos agentes abre a névoa por onde passa (o servidor faz; fica revelado para todos) */}
        <div className={styles.linhaBotoes}>
          <button
            type="button"
            aria-pressed={Boolean(atual?.dados.luzLimpaNevoa)}
            onClick={() => atual && salvarDados(atual, { ...atual.dados, luzLimpaNevoa: !atual.dados.luzLimpaNevoa })}
            title="Agentes com a luz ligada vão limpando a névoa por onde andam. O que abriram fica aberto para todos"
          >
            <IconeMapa nome="luz" tamanho={18} /><span>{atual?.dados.luzLimpaNevoa ? 'Luz limpa a névoa: ligado' : 'Luz limpa a névoa: desligado'}</span>
          </button>
        </div>
        <div className={`${styles.linhaBotoes} ${styles.linhaDividida}`}>
          <button type="button" onClick={() => salvarNevoa('limpa')}><IconeMapa nome="olho" tamanho={18} /><span>Revelar tudo</span></button>
          <button type="button" onClick={async () => (await confirmar({ titulo: 'Cobrir o mapa inteiro?', texto: 'Todo o mapa volta a ficar coberto de névoa para os jogadores.', confirmar: 'Cobrir tudo' })) && salvarNevoa('')}><IconeMapa nome="nevoa" tamanho={18} /><span>Cobrir tudo</span></button>
        </div>
      </>
    ),
    medir: (
      <>
        <div className={styles.formaComodo} role="radiogroup" aria-label="Medir">
          <button type="button" role="radio" aria-checked={ferramenta === 'regua'} onClick={() => setFerramenta('regua')}>Régua</button>
          <button type="button" role="radio" aria-checked={ferramenta === 'escala'} onClick={() => setFerramenta('escala')}>Escala</button>
        </div>
        <span className={styles.aviso}>
          {ferramenta === 'escala'
            ? 'Toque em dois pontos cuja distância você sabe (ex.: o começo e o fim de uma rua).'
            : 'Toque em dois pontos para medir. Tocar fora do mapa limpa.'}
        </span>
      </>
    ),
    mapa: (
      <>
      {/* Movimentação dos jogadores neste mapa */}
      <div className={`${styles.formaComodo} ${styles.emColuna}`} role="radiogroup" aria-label="Quem movimenta neste mapa">
        <button type="button" role="radio" aria-checked={modoMovimento === 'mestre'} onClick={() => definirMovimento('mestre')}><IconeMapa nome="cadeado" tamanho={18} /><span>Só o mestre</span></button>
        <button type="button" role="radio" aria-checked={modoMovimento === 'pedido'} onClick={() => definirMovimento('pedido')} title="O jogador arrasta o próprio token e você permite ou nega"><IconeMapa nome="olho" tamanho={18} /><span>Por pedido</span></button>
        <button type="button" role="radio" aria-checked={modoMovimento === 'todos'} onClick={() => definirMovimento('todos')} title="Jogadores também movem"><IconeMapa nome="cadeadoAberto" tamanho={18} /><span>Todos movem</span></button>
      </div>
      <span className={styles.aviso}>
        {jogadoresMovem
          ? 'Cada jogador arrasta o token do próprio agente e navega o mapa (arrastar e zoom) como quiser.'
          : porPedido
            ? 'O jogador arrasta o token do próprio agente até onde quer ir; o pedido chega para você, que permite (o token faz o trajeto) ou nega.'
          : cameraAcompanha
            ? 'Só você move os tokens. A tela dos jogadores acompanha a sua câmera (arrastar e zoom) ao vivo.'
            : 'Só você move os tokens. A tela dos jogadores fica parada no mapa inteiro e segue você quando troca de mapa ou entra num cômodo.'}
      </span>
      {/* Vez: só o agente da vez pode pedir para andar */}
      {porPedido && (
        <>
          <div className={styles.formaComodo} role="radiogroup" aria-label="Ordem dos pedidos">
            <button type="button" role="radio" aria-checked={!turnos} onClick={() => turnos && salvarDados(atual, { ...atual.dados, turnos: { ...atual.dados.turnos, ativo: false } })} title="Qualquer jogador pede quando quiser">
              <span>Pedidos livres</span>
            </button>
            <button type="button" role="radio" aria-checked={Boolean(turnos)} onClick={() => !turnos && salvarTurnos({ ativo: true })} title="Só o jogador da vez pode pedir; você passa a vez">
              <span>Por vez</span>
            </button>
          </div>
          {turnos && (
            <ol className={styles.ordemDaVez}>
              {ordemDaVez.map((id) => (
                <li key={id} data-vez={id === vezDe || undefined}>
                  <button type="button" className={styles.nomeDaVez} onClick={() => salvarTurnos({ vez: id })} aria-pressed={id === vezDe} title="Dar a vez a este agente">{nomeDe(id)}</button>
                  <button type="button" onClick={() => subir(id, -1)} aria-label={`Subir ${nomeDe(id)}`}>▲</button>
                  <button type="button" onClick={() => subir(id, 1)} aria-label={`Descer ${nomeDe(id)}`}>▼</button>
                </li>
              ))}
              <li><button type="button" className={styles.passarVez} onClick={passarAVez}>Passar a vez →</button></li>
            </ol>
          )}
        </>
      )}
      {/* Câmera: com o mapa travado, os jogadores podem acompanhar a sua vista ao vivo */}
      {!jogadoresMovem && (
        <div className={styles.formaComodo} role="radiogroup" aria-label="Câmera dos jogadores">
          <button type="button" role="radio" aria-checked={cameraAcompanha} onClick={() => !cameraAcompanha && salvarDados(atual, { ...atual.dados, cameraAcompanha: true })} title="A tela dos jogadores acompanha o seu arrastar e zoom">
            <IconeMapa nome="olho" tamanho={18} /><span>Acompanham</span>
          </button>
          <button type="button" role="radio" aria-checked={!cameraAcompanha} onClick={() => cameraAcompanha && salvarDados(atual, { ...atual.dados, cameraAcompanha: false })} title="A tela dos jogadores fica no mapa inteiro">
            <IconeMapa nome="enquadrar" tamanho={18} /><span>Mapa inteiro</span>
          </button>
        </div>
      )}
      <div className={`${styles.linhaBotoes} ${styles.linhaDividida}`}>
        <button type="button" aria-pressed={Boolean(atual?.dados.atual)} onClick={marcarAtual} title={atual?.dados.atual ? 'Este é o mapa atual (aparece na Visão geral). Toque para desmarcar' : 'Marcar como mapa atual: o mapa onde o grupo está aparece na Visão geral'}>
          <IconeMapa nome="estrela" cheio={Boolean(atual?.dados.atual)} tamanho={18} />
          <span>Mapa atual</span>
        </button>
        <button type="button" onClick={() => { setMenuMapa(false); setJanela({ modo: 'mapa', mapa: { ...atual, imagem: carregado?.imagem } }); }}><IconeMapa nome="editar" tamanho={18} /><span>Editar mapa</span></button>
      </div>
      </>
    ),
  };

  // Abrir/fechar a lista (menu que desce). Fechada, o mapa fica livre.
  function alternarLista() {
    const abrir = barraEscondida;
    setBarraEscondida(!abrir);
    localStorage.setItem('hubrpg:mapa-barra-escondida', abrir ? '0' : '1');
    if (!abrir) fecharGrupo();
  }
  const listaAberta = !barraEscondida;
  const nomeDoGrupo = GRUPOS.find((g) => g.id === grupoAberto)?.rotulo;

  const ferramentas = mestre && (
    <div className={styles.ferramentasMapa} data-lista={listaAberta || undefined} data-grupo={grupoAberto || undefined}>
      <button
        type="button"
        className={styles.cabecaMenu}
        onClick={alternarLista}
        aria-expanded={listaAberta}
        title={listaAberta ? 'Recolher as ferramentas' : 'Abrir as ferramentas'}
      >
        <IconeMapa nome="ferramentas" />
        <span>{nomeDoGrupo && !listaAberta ? nomeDoGrupo : 'Ferramentas'}</span>
        <i aria-hidden="true">{listaAberta ? '▴' : '▾'}</i>
      </button>

      {listaAberta && (
        <nav className={styles.trilho} aria-label="Ferramentas do mapa">
          {GRUPOS.map((g) => (
            <button
              key={g.id}
              type="button"
              aria-pressed={grupoAberto === g.id}
              onClick={() => abrirGrupo(g.id)}
              title={g.dica}
            >
              <IconeMapa nome={ICONE_DO_GRUPO[g.id]} />
              <span>{g.rotulo}</span>
            </button>
          ))}
        </nav>
      )}

      {grupoAberto && (
        <section className={styles.painel} data-puxando={puxando || undefined} aria-label={`Opções: ${nomeDoGrupo}`}>
          <header>
            <b>{nomeDoGrupo}</b>
            <button type="button" className={styles.fecharPainel} onClick={fecharGrupo} aria-label="Fechar a ferramenta" title="Fechar">✕</button>
          </header>
          {opcoesDoGrupo[grupoAberto]}
        </section>
      )}
    </div>
  );

  // Régua: todos usam (só mostra, não salva); sem escala, só o mestre vê o botão (para lembrar de definir)
  const temEscala = Boolean(atual?.dados.escala);
  // (o mestre mede pela coluna de ferramentas: "Medir")
  const botaoRegua = !mestre && temEscala && (
    <button type="button" aria-pressed={ferramenta === 'regua'} onClick={() => trocarFerramenta('regua')} title="Toque em dois pontos para medir; fora do mapa limpa">
      Régua
    </button>
  );

  // Dentro de um cômodo: volta para o mapa de fora (na barra do mapa, aparece também na tela cheia)
  const mapaDeFora = caminho.length > 1 ? caminho[caminho.length - 2] : null;
  const botaoSair = mapaDeFora && (
    <button type="button" onClick={() => voltarPara(mapaDeFora)} title={`Voltar para ${mapaDeFora.nome}`}>
      ← Sair do cômodo
    </button>
  );

  // Chegou por um pino de outro mapa: dá para voltar para onde estava (o destino é o mapa principal, sem hierarquia)
  const origem = veioDe && veioDe.para === atual?.id && !mapaDeFora ? visiveis.find((m) => m.id === veioDe.de) : null;
  const botaoVoltar = origem && (
    <button type="button" onClick={() => voltarPara(origem)} title={`Voltar para ${origem.nome}`}>
      ← Voltar para {origem.nome}
    </button>
  );

  // Planta ↔ Primeira pessoa: o mestre troca e a tela dos jogadores troca junto
  const botaoVista = mestre && atual?.dados.temPov && (
    <button
      type="button"
      className={styles.botaoVista}
      onClick={() => { fecharGrupo(); setSelecionado(null); alternarVista(); }}
      title={emPov ? 'Voltar à planta baixa (os jogadores voltam junto)' : 'Mostrar a primeira pessoa a todos'}
    >
      <IconeMapa nome={emPov ? 'planta' : 'pov'} tamanho={16} />
      <span>{emPov ? 'Planta' : 'Primeira pessoa'}</span>
    </button>
  );

  // Bandeja de agentes: escolher um e clicar no mapa
  const bandeja = mestre && agentes.length > 0 && (
    <div className={styles.bandeja} role="group" aria-label="Agentes">
      {agentes.map((a) => {
        const noMapa = atual?.dados.tokens.some((t) => t.fichaId === a.id);
        return (
          <button
            key={a.id}
            type="button"
            className={styles.agente}
            aria-pressed={agenteEscolhido === a.id}
            onClick={() => {
              const escolher = agenteEscolhido !== a.id;
              setAgenteEscolhido(escolher ? a.id : null);
              setMenuMapa(false);
              setFerramenta(escolher ? 'token' : 'mover');
              setRascunho(null);
            }}
            title={noMapa ? `${a.nome} (no mapa: clique e depois no mapa para mudar de lugar)` : `${a.nome}: clique e depois no mapa`}
          >
            {a.imagem ? <img src={a.imagem} alt="" /> : <span>{a.nome.slice(0, 1)}</span>}
            {noMapa && <i aria-hidden="true">✓</i>}
          </button>
        );
      })}
    </div>
  );

  return (
    <section className={styles.pagina}>
      <header className={styles.topo}>
        <h1>Mapas</h1>
        <div className={styles.acoesTopo}>
          {podeTrocarVisao && <div className={styles.visao} role="radiogroup" aria-label="Visão">
            <button type="button" role="radio" aria-checked={mestre} onClick={() => trocarVisao('mestre')}>Mestre</button>
            <button
              type="button"
              role="radio"
              aria-checked={!mestre}
              onClick={() => { trocarVisao('jogadores'); setFerramenta('mover'); setRascunho(null); setAgenteEscolhido(null); setSelecionado(null); }}
            >
              Jogadores
            </button>
          </div>}
          {mestre && (
            <button type="button" className={styles.novo} onClick={() => setJanela({ modo: 'mapa', mapa: MAPA_NOVO })}>+ Novo mapa</button>
          )}
        </div>
      </header>

      {erro && <p className="erro">{erro}</p>}
      {!mapas && !erro && <p className={styles.dica}>Carregando…</p>}

      {mapas && noHall && (
        <HallSessoes
          campanhaId={campanha.id}
          sessoes={sessoesCampanha}
          mapas={visiveis}
          relatorios={relatorios}
          agentes={Object.fromEntries(agentes.map((a) => [a.id, a.nome]))}
          onAbrir={(sel) => setBusca({ sessao: sel })}
          onAbrirMapa={(sel, id) => setBusca({ sessao: sel, mapa: String(id) })}
          onEditarMapa={editarMapaDoHall}
          onSessao={(sessao) => { trocarSessao(sessao); api.listarMapas(campanha.id).then((m) => setMapas(m.map(comPadroes))).catch(() => {}); }}
          onRelatorios={carregarRelatorios}
        />
      )}

      {/* Mestre dentro de uma sessão: de onde são estes mapas e a volta para o hall */}
      {mapas && mestre && !noHall && (
        <div className={styles.sessaoAtual}>
          <button type="button" onClick={() => setBusca({})}>← Sessões</button>
          <span>
            {sessaoSel === 'sem' ? 'Mapas sem sessão'
              : sessaoEscolhida ? <>Sessão {sessaoEscolhida.numero}{sessaoEscolhida.titulo ? ` · ${sessaoEscolhida.titulo}` : ''}</>
                : 'Todos os mapas'}
          </span>
        </div>
      )}

      {mapas && !noHall && visiveis.length === 0 && (
        <p className={styles.vazio}>
          {mestre ? 'Nenhum mapa ainda. Crie o primeiro: com uma imagem ou um pergaminho em branco.' : 'Nenhum mapa revelado ainda.'}
        </p>
      )}

      {!noHall && visiveis.length > 0 && filtrados.length === 0 && (
        <p className={styles.vazio}>Nenhum mapa nesta sessão. Ligue um no hall (← Sessões) ou crie um novo (+ Novo mapa).</p>
      )}

      {/* A lista de mapas é do mestre: os jogadores veem só o mapa em que estão (o mestre conduz) */}
      {mestre && !noHall && filtrados.length > 0 && (() => {
        const raizes = filtrados.filter((m) => !m.dados.paiId);
        const idsDaTela = raizes.map((m) => m.id);
        const naOrdem = arrasto ? arrasto.ids.map((id) => raizes.find((m) => m.id === id)).filter(Boolean) : raizes;
        return (
          <div className={styles.linhaMapas}>
            <nav ref={listaRef} className={`${styles.mapas} ${organizando ? styles.organizando : ''}`} aria-label="Mapas da campanha">
              {naOrdem.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  data-mapa={m.id}
                  data-arrastando={arrasto?.id === m.id || undefined}
                  aria-current={m.id === caminho[0]?.id ? 'page' : undefined}
                  className={m.dados.oculto ? styles.mapaOculto : ''}
                  onClick={() => !organizando && irPara(m.id)}
                  title={organizando ? 'Arraste para mudar de lugar (ou use as setas do teclado)' : undefined}
                  {...(organizando && {
                    onPointerDown: (e) => {
                      if (e.button !== 0) return;
                      e.currentTarget.setPointerCapture(e.pointerId);
                      setArrasto({ id: m.id, ids: idsDaTela });
                    },
                    onPointerMove: moverArrasto,
                    onPointerUp: () => { if (arrasto) soltarOrdem(arrasto.ids); setArrasto(null); },
                    onPointerCancel: () => setArrasto(null),
                    onKeyDown: (e) => andarComTeclado(e, m.id, idsDaTela),
                  })}
                >
                  {organizando && <IconeMapa nome="arrastar" tamanho={14} />}
                  {m.nome}
                </button>
              ))}
            </nav>
            {raizes.length > 1 && (
              <button
                type="button"
                className={styles.organizar}
                aria-pressed={organizando}
                onClick={() => { setOrganizando((o) => !o); setArrasto(null); }}
                title={organizando ? 'Terminar de organizar' : 'Mudar a ordem dos mapas (arrastando)'}
              >
                {organizando ? 'Pronto' : 'Organizar'}
              </button>
            )}
          </div>
        );
      })()}

      {atual && (
        <>
          {/* Caminho de volta: Cidade › Hospital › Porão */}
          {caminho.length > 1 && (
            <ol className={styles.caminho} aria-label="Caminho">
              {caminho.map((m) => (
                <li key={m.id}>
                  {m.id === atual.id ? <b>{m.nome}</b> : <button type="button" onClick={() => voltarPara(m)}>{m.nome}</button>}
                </li>
              ))}
            </ol>
          )}

          {/* Pedidos de movimento: o mestre permite ou nega; o jogador vê a vez e o que aguarda */}
          {porPedido && (pedidos.length > 0 || turnos || (!mestre && meusAgentes.size > 0)) && (
            <div className={styles.pedidos} role="status">
              {turnos && <span className={styles.vezDe}>Vez de <b>{nomeDe(vezDe)}</b></span>}
              {pedidos.filter((p) => mestre || meusAgentes.has(p.fichaId)).map((p) => (
                <span key={p.fichaId} className={styles.pedido}>
                  {mestre ? <><b>{nomeDe(p.fichaId)}</b> quer ir até o ponto marcado</> : <>Pedido enviado, aguardando o mestre…</>}
                  {mestre && <button type="button" className={styles.permitir} onClick={() => permitir(p.fichaId)}>Permitir</button>}
                  <button type="button" onClick={() => negar(p.fichaId)}>{mestre ? 'Negar' : 'Cancelar'}</button>
                </span>
              ))}
              {!mestre && !pedidos.some((p) => meusAgentes.has(p.fichaId)) && [...meusAgentes].some((id) => tokens.some((t) => t.id === id)) && (
                <span className={styles.dicaPedido}>
                  {!turnos || meusAgentes.has(vezDe) ? 'Arraste o seu token até onde quer ir.' : 'Aguarde a sua vez.'}
                </span>
              )}
            </div>
          )}

          {/* Jogadores: a dica da régua (o mestre vê no painel da ferramenta) */}
          {!mestre && ferramenta === 'regua' && (
            <p className={styles.dica}>
              {temEscala ? 'Toque em dois pontos para medir; tocar fora do mapa limpa.' : 'Este mapa ainda não tem escala: use “Escala” e marque dois pontos de distância conhecida.'}
            </p>
          )}

          {emPov ? (
            imagemPov === undefined ? (
              <p className={styles.dica}>Abrindo a primeira pessoa…</p>
            ) : (
              // Primeira pessoa: só a imagem (zoom e arrastar); pinos, tokens, névoa e ferramentas voltam na planta
              <Visualizador
                key={`${atual.id}-pov`}
                preencher
                imagem={imagemPov}
                pergaminho={false}
                mestre={mestre}
                ferramenta="mover"
                barra={<>{botaoSair}{botaoVoltar}{botaoVista}</>}
                selecionado={null}
                onSelecionar={() => {}}
                onClicarMapa={() => {}}
                onMover={() => {}}
                podeArrastar={() => false}
                travado={travado}
                cartao={() => null}
              />
            )
          ) : carregado === undefined ? (
            <p className={styles.dica}>Abrindo o mapa…</p>
          ) : (
            <Visualizador
              key={atual.id}
              preencher
              imagem={carregado.imagem}
              pergaminho={atual.dados.pergaminho}
              mestre={mestre}
              ferramenta={ferramenta}
              pinos={pinos}
              tokens={tokens}
              rotas={rotas}
              notas={notas}
              escala={atual.dados.escala}
              onMedirEscala={(px) => setJanela({ modo: 'escala', px })}
              barra={<>{botaoSair}{botaoVoltar}{botaoVista}{botaoRegua}</>}
              rascunhoRota={rascunho}
              regioes={atual.dados.regioes}
              rascunhoRegiao={ferramenta === 'comodo' ? rascunhoRegiao : null}
              formaComodo={formaComodo}
              onDesenharRegiao={(pontos) => setJanela({ modo: 'regiao', regiao: novaRegiao(pontos) })}
              onFecharRegiao={() => setJanela({ modo: 'regiao', regiao: novaRegiao(rascunhoRegiao) })}
              onEntrarRegiao={entrarRegiao}
              entrada={transicao?.tipo === 'entrar'}
              focoInicial={transicao?.tipo === 'sair' ? transicao.foco : null}
              luzSolta={luzSolta}
              onSoltarLuz={porLuzEm}
              luz={atual.dados.luzAtiva ? { ativa: true, luzes: atual.dados.luzes ?? [] } : (mestre && ferramenta === 'luz' ? { ativa: false, luzes: atual.dados.luzes ?? [] } : null)}
              nevoa={usaNevoa ? { ativa: true, mascara: carregado.nevoa, onMudar: salvarNevoa } : null}
              pincel={pincel}
              selecionado={selecionado}
              onSelecionar={setSelecionado}
              onClicarMapa={clicarMapa}
              onMover={mover}
              podeArrastar={podeArrastar}
              travado={travado}
              formaNevoa={formaNevoa}
              pedidos={pedidos}
              arrastosAoVivo={aoVivo.arrastos}
              onArrastando={(tipo, id, pos) => { if (tipo === 'token') aoVivo.enviarArrasto(id, pos); }}
              onVista={mestre && cameraAcompanha && !jogadoresMovem ? aoVivo.enviarCamera : null}
              cameraSeguir={!mestre && cameraAcompanha ? aoVivo.camera : null}
              cartao={cartao}
              ferramentas={ferramentas}
              rodape={bandeja}
              rabiscos={rabiscos}
              caneta={caneta}
            />
          )}
        </>
      )}

      {puxando && createPortal(<span className={styles.luzFantasma} style={{ left: puxando.x, top: puxando.y }} aria-hidden="true"><IconeMapa nome="luz" tamanho={28} /></span>, document.body)}

      <Modal
        aberto={Boolean(janela)}
        onFechar={() => setJanela(null)}
        largura={janela?.modo === 'mapa' ? '600px' : '560px'}
        classeCaixa={styles.caixa}
        titulo={{
          pino: atual?.dados.pinos.some((p) => p.id === janela?.pino?.id) ? 'Editar pino' : 'Novo pino',
          rota: atual?.dados.rotas.some((r) => r.id === janela?.rota?.id) ? 'Editar rota' : 'Nova rota',
          nota: atual?.dados.notas.some((n) => n.id === janela?.nota?.id) ? 'Editar post-it' : 'Novo post-it',
          escala: 'Escala do mapa',
          regiao: atual?.dados.regioes.some((r) => r.id === janela?.regiao?.id) ? 'Editar cômodo' : 'Novo cômodo',
          mapa: janela?.mapa?.id ? 'Editar mapa' : 'Novo mapa',
        }[janela?.modo]}
      >
        {janela?.modo === 'pino' && (
          <FormPino key={janela.pino.id} inicial={janela.pino} mapaId={atual.id} destinos={destinos} onSalvar={salvarPino} onCancelar={() => setJanela(null)} />
        )}
        {janela?.modo === 'rota' && (
          <FormRota
            key={janela.rota.id}
            inicial={janela.rota}
            onSalvar={salvarRota}
            onCancelar={() => setJanela(null)}
            onExcluir={atual?.dados.rotas.some((r) => r.id === janela.rota.id) ? () => apagarRota(janela.rota) : undefined}
          />
        )}
        {janela?.modo === 'nota' && (
          <FormNota
            key={janela.nota.id}
            inicial={janela.nota}
            onSalvar={salvarNota}
            onCancelar={() => setJanela(null)}
            onExcluir={atual?.dados.notas.some((n) => n.id === janela.nota.id) ? () => apagarNota(janela.nota) : undefined}
          />
        )}
        {janela?.modo === 'regiao' && (
          <FormRegiao
            key={janela.regiao.id}
            inicial={janela.regiao}
            imagemAtual={janela.regiao.mapaId ? pesados[janela.regiao.mapaId]?.imagem : ''}
            povAtual={povDe(janela.regiao.mapaId)}
            onSalvar={salvarRegiao}
            onCancelar={() => setJanela(null)}
            onExcluir={atual?.dados.regioes.some((r) => r.id === janela.regiao.id) ? () => apagarRegiao(janela.regiao) : undefined}
          />
        )}
        {janela?.modo === 'escala' && (
          <FormEscala px={janela.px} atual={atual?.dados.escala} onSalvar={salvarEscala} onCancelar={() => setJanela(null)} />
        )}
        {janela?.modo === 'mapa' && (
          <FormMapa
            key={janela.mapa.id ?? 'novo'}
            inicial={janela.mapa}
            povAtual={povDe(janela.mapa.id)}
            onSalvar={salvarMapa}
            onCancelar={() => setJanela(null)}
            onExcluir={janela.mapa.id ? () => excluirMapa(janela.mapa) : undefined}
          />
        )}
      </Modal>
    </section>
  );
}
