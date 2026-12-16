import { useEffect, useMemo, useRef, useState } from 'react';
import Modal from '../../../../components/Modal/Modal';
import { definirContagem } from '../../../../sistemas/ordemParanormal/regras';
import AdicionarParticipantes from './AdicionarParticipantes';
import CaixaEncerrar from './CaixaEncerrar';
import Hud from './Hud';
import Inspecao from './Inspecao';
import LogCombate from './LogCombate';
import MinhaFicha from './MinhaFicha';
import Puxador from './Puxador';
import AvisosDoCombate from './AvisosDoCombate';
import PainelAcao from './PainelAcao';
import IconeArma from './IconeArma';
import PedidoDeReacao from './PedidoDeReacao';
import PedidoDeResistencia from './PedidoDeResistencia';
import { nomeDaPericia, semPedido } from './resistenciaDoMestre';
import EscolherFundoDoCombate from './EscolherFundoDoCombate';
import { cenarioDe } from './cenarios';
import { pagar, podePagar, semAcoes } from './economia';
import { BarraDoAgente, IscaNoMapa, MedidorDeRuido, VigiaDosGuardas } from './Furtividade';
import Planta from './Planta';
import { alcancavel, ataqueFurtivo, corposAoLado, criarPlanta, ehFurtivo, esconderijosParaCorpo, ligarFurtivo, mudarRuido, registrarQuedas, ruidoDoAtaque, temSilenciador } from './ruido';
import { pedidoVivo } from './reacao';
import OrdemLateral from './OrdemLateral';
import Palco from './Palco';
import RelatorioCombate from './RelatorioCombate';
import { avisar, useTelaAcesa } from '../../../../pwa/pwa';
import NovoEspolio from './NovoEspolio';
import RolagemIniciativa from './RolagemIniciativa';
import { ChaveDosDados, ehFisico } from './DadosFisicos';
import { useModoDosDados } from '../../../../components/Dados/modoDosDados';
import Timeline from './Timeline';
import FiltroTraco from '../../../../sistemas/ordemParanormal/FichaOrdemParanormal/partes/FiltroTraco/FiltroTraco';
import { usePresencaNoCampo } from './presencaNoCampo';
import { montarRelatorio, relatorioPara, textoDaQueda } from './relatorio';
import { baseDe, carregarLivros, cartasDaMao, miraDaCarta } from './acoesCombate';
import { condicaoPorId, venceu } from './condicoes';
import {
  agentesCaidos, ameacasDerrotadas, comecar, comoCaiu, estadoAproximado, sortearDerrota, sortearVitoria, inserirNaOrdem, mover, mudarPvDaCopia, mudarRecursoDaFicha, novoId,
  ordenarPorIniciativa, passarVez, remover, rolarIniciativaCompleta, verParticipante,
  mudarIniciativaDoGrupo, pvNoParticipante, rolarIniciativas,
} from './regrasCombate';
import styles from './Combate.module.scss';
import estilo from './Arena.module.scss';
import { confirmar } from '../../../../components/Confirmar/Confirmar';

const LIMITE_LOG = 150;

/**
 * A arena como um campo de duelo, numa tela só: timeline de iniciativa (topo), campo com as cartas
 * (ameaças em cima, agentes embaixo) e, na base, quem age com a mão de cartas de ação. O registro
 * da missão abre numa gaveta. Fluxo: jogar uma carta da mão → clicar no alvo no campo → ver o
 * golpe, o banner e o registro.
 * mestre: vê os números de tudo e tem os controles. Jogadores (tela cheia): ameaças só pela cor do
 * estado, ocultos não aparecem; agem com os próprios agentes.
 */
const SEGUNDOS_DO_RELATORIO = 15;

export default function Arena({
  combate, fichas, sessao, mestre, chaveVisao, erro, onSalvar, onMudarFicha, onVoltar, onExcluir, meuUsuarioId = null,
}) {
  const [adicionando, setAdicionando] = useState(false);
  const [escolhendoFundo, setEscolhendoFundo] = useState(false);
  const [atorId, setAtorId] = useState(null);       // quem está na barra de turno (null = o da vez)
  const [inspecionado, setInspecionado] = useState(null);   // ficha rápida aberta no palco
  const [logAberto, setLogAberto] = useState(false);        // gaveta do registro
  const [alturaPainel, setAlturaPainel] = useState(null);   // celular: altura do painel da carta (arrastada)
  const centroRef = useRef(null);
  const [carta, setCarta] = useState(null);         // carta da mão em jogo ({ id, aba, escolha… })
  const [anuncio, setAnuncio] = useState(null);     // faixa de turno / abertura cruzando a tela
  const [dadosIniciativa, setDadosIniciativa] = useState(null);   // jogadores: dados rolando na abertura
  const [alvoIds, setAlvoIds] = useState([]);       // alvos da ação (o palco também escolhe)
  const [encerrando, setEncerrando] = useState(false);
  const [esperandoFisicos, setEsperandoFisicos] = useState(false);   // "Começar!" com jogador sem iniciativa física
  const [verPalco, setVerPalco] = useState(false);  // combate encerrado: relatório (padrão) ou o palco
  const [livro, setLivro] = useState(null);         // bestiário e rituais (chegam depois)
  // Último golpe de cada participante (anima o número saltando e a tremida)
  const [golpes, setGolpes] = useState({});
  // Rolagens resolvidas no campo: o que aparece em cima de cada carta (só nesta tela), por id
  const [resolucoes, setResolucoes] = useState({});
  const respostaNoCampo = useRef(null);
  const noCampo = useMemo(() => ({
    // Ataque: o campo inteiro passa a ser este resultado (um alvo só; null limpa)
    mostrar: (r) => setResolucoes((m) => {
      const novo = typeof r === 'function' ? r(Object.values(m)[0] ?? null) : r;
      return novo ? { [novo.alvoId]: novo } : {};
    }),
    // Uma carta só, sem mexer nas outras (resistências, perícia, dano de ritual); null tira
    marcar: (id, r) => setResolucoes((m) => {
      const novo = typeof r === 'function' ? r(m[id] ?? null) : r;
      if (novo) return { ...m, [id]: { chave: novoId(), ...novo, alvoId: id } };
      const { [id]: _tirado, ...resto } = m;
      return resto;
    }),
    limpar: () => setResolucoes({}),
    // Dados físicos: pede os valores no teclado embaixo do campo; a carta avisa que espera (null = desistiu)
    pedir: (alvoId, pedido) => new Promise((resolve) => {
      respostaNoCampo.current?.(null);
      respostaNoCampo.current = resolve;
      setResolucoes((m) => ({
        ...m,
        [alvoId]: { ...(m[alvoId] ?? { chave: novoId() }), alvoId, pedido: { ...pedido, chave: novoId() } },
      }));
    }),
  }), []);
  function responderNoCampo(resultado) {
    const resolver = respostaNoCampo.current;
    respostaNoCampo.current = null;
    setResolucoes((m) => Object.fromEntries(Object.entries(m).map(([id, r]) => [id, { ...r, pedido: null }])));
    resolver?.(resultado);
  }
  const [queda, setQueda] = useState(0);
  const dados = combate.dados;
  // O combate mais recente desta tela: quem salva depois de esperar (dados rolando, pausa do carimbo)
  // parte dele, e não do que havia quando a ação começou (senão apagaria o que entrou no meio)
  const ultimosDados = useRef(dados);
  ultimosDados.current = dados;
  const { participantes, estado } = dados;
  const preparando = estado === 'preparando';
  // Iniciativa: o mestre marca ao criar o combate se ela é rolada na mesa de verdade
  const fisico = ehFisico(dados);
  // As outras rolagens: cada tela escolhe 🎲/✋ (quem nunca escolheu segue o combate)
  const modoDosDados = useModoDosDados();
  const meusDadosFisicos = modoDosDados.fisico ?? fisico;
  const andamento = estado === 'andamento';
  const encerrado = estado === 'encerrado';

  // O relatório do fim do combate fecha sozinho em 15 s (volta para o palco) para quem estava vendo a
  // luta acabar. Quem abre um combate que já estava encerrado lê o relatório com calma.
  const estavaEncerrado = useRef(encerrado);
  const [fechaEm, setFechaEm] = useState(null);   // segundos que faltam; null = sem contagem
  const temRelatorio = Boolean(dados.relatorio);
  useEffect(() => {
    if (!encerrado) { estavaEncerrado.current = false; setFechaEm(null); return; }
    if (!estavaEncerrado.current && temRelatorio) {
      estavaEncerrado.current = true;
      setFechaEm(SEGUNDOS_DO_RELATORIO);
    }
  }, [encerrado, temRelatorio]);
  useEffect(() => {
    if (fechaEm === null) return undefined;
    if (fechaEm <= 0) { setVerPalco(true); setFechaEm(null); return undefined; }
    const t = setTimeout(() => setFechaEm((n) => (n === null ? null : n - 1)), 1000);
    return () => clearTimeout(t);
  }, [fechaEm]);

  useEffect(() => {
    const vivo = { ok: true };
    carregarLivros().then((l) => vivo.ok && setLivro(l));
    return () => { vivo.ok = false; };
  }, []);

  const vistos = participantes.map((p) => ({
    ...p,
    ver: verParticipante(p, fichas),
    // Na preparação, o agente que rola no físico espera o jogador digitar a iniciativa
    // (combate nos dados físicos: agentes esperam o jogador; ameaças, o mestre digitar no campo INI)
    aguardaFisico: preparando && fisico && p.iniciativa == null,
  }));
  const faltamFisicos = vistos.filter((p) => p.aguardaFisico);
  const visiveis = mestre ? vistos : vistos.filter((p) => !p.oculto);
  const daVez = vistos.find((p) => p.id === dados.vez);
  const aba = carta?.aba ?? null;

  // A carta da ação fechou (ou mudou quem age): o que estava em cima do alvo some
  useEffect(() => {
    if (aba) return;
    respostaNoCampo.current?.(null);
    respostaNoCampo.current = null;
    setResolucoes({});
  }, [aba, atorId]);
  // Terminado tudo (ninguém esperando dados), os resultados ficam um pouco em cima das cartas e somem
  useEffect(() => {
    const lista = Object.values(resolucoes);
    if (!lista.length || lista.some((r) => r.pedido)) return undefined;
    const t = setTimeout(() => setResolucoes({}), 5000);
    return () => clearTimeout(t);
  }, [resolucoes]);

  // Faixa de turno: cruza a tela quando a vez muda; "Combate!" quando a luta começa
  const antes = useRef({ estado, vez: dados.vez, rodada: dados.rodada });
  const nomeDaVez = daVez && (mestre || !daVez.oculto) ? daVez.ver.nome : null;
  const ladoDaVez = daVez?.lado;
  useEffect(() => {
    const a = antes.current;
    antes.current = { estado, vez: dados.vez, rodada: dados.rodada };
    if (estado !== 'andamento' || (a.estado === estado && a.vez === dados.vez)) return;
    const abertura = a.estado === 'preparando';
    const rodadaNova = !abertura && a.rodada !== dados.rodada;
    if (!nomeDaVez && !abertura && !rodadaNova) return;
    const faixa = {
      chave: novoId(),
      titulo: abertura ? 'Combate!' : rodadaNova ? `Rodada ${dados.rodada}` : null,
      nome: nomeDaVez,
      lado: ladoDaVez,
    };
    // Abertura: a tela dos Jogadores ainda vai ver os dados de iniciativa rolando (o mestre vai direto)
    // (chave própria: os dois ficam lado a lado na arena e não podem ter a mesma)
    if (abertura) setDadosIniciativa({ chave: novoId(), depois: faixa });
    if (!abertura || mestre) setAnuncio(faixa);
  }, [estado, dados.vez, dados.rodada, nomeDaVez, ladoDaVez, mestre]);

  // Os dados aparecem quando a visão está em Jogadores (na hora, ou quando o mestre trocar para ela)
  // Tela acesa durante o combate em andamento; e, se o app estiver em segundo plano, avisa quando chega a vez do agente da conta
  useTelaAcesa(andamento);
  const suaVez = Boolean(daVez && !mestre && meuUsuarioId != null && fichas[daVez.fichaId]?.dono_id === meuUsuarioId);
  const eraSuaVez = useRef(false);
  useEffect(() => {
    if (suaVez && !eraSuaVez.current) avisar('É a sua vez', `${nomeDaVez ?? 'Seu agente'} · ${combate.nome}`, window.location.pathname, `vez-${combate.id}`);
    eraSuaVez.current = suaVez;
  }, [suaVez, nomeDaVez, combate.nome, combate.id]);

  const verDadosIniciativa = Boolean(dadosIniciativa && !mestre && andamento);
  function fimDosDados() {
    if (dadosIniciativa) setAnuncio({ ...dadosIniciativa.depois, chave: novoId() });
    setDadosIniciativa(null);
  }

  // Vitória ou derrota: o carimbo bate na tela de todos; depois o mestre recebe a caixa de encerrar
  // (o desfecho que já estava salvo ao abrir a arena não carimba de novo)
  const desfecho = dados.vitoria
    ? { ...dados.vitoria, derrota: false }
    : dados.derrota ? { ...dados.derrota, derrota: true } : null;
  const desfechoId = desfecho?.id ?? null;
  const [carimboVisto, setCarimboVisto] = useState(desfechoId);
  const carimbo = andamento && desfechoId && desfechoId !== carimboVisto ? desfecho : null;
  const caixaAberta = useRef(desfechoId);
  useEffect(() => {
    if (!mestre || !andamento || !desfechoId || caixaAberta.current === desfechoId) return undefined;
    const espera = setTimeout(() => {
      caixaAberta.current = desfechoId;
      setEncerrando(true);
    }, desfecho?.derrota ? 5200 : 2600);   // a derrota fica mais tempo: tem a lista dos caídos
    return () => clearTimeout(espera);
  }, [desfechoId, desfecho?.derrota, mestre, andamento]);

  /*
   * Registro: cada entrada é [texto do mestre, texto dos jogadores (null = não veem), tipo, carimbo, dados]
   * carimbo: 'acerto' | 'falha' | 'critico' | 'sucesso' | 'fracasso'
   * dados: o que o relatório conta ({ alvo, autor, rid, valor } no dano/cura; { autor, alvo, resultado } no ataque)
   */
  const comLog = (novo, ...entradas) => ({
    ...novo,
    log: [
      ...(novo.log ?? []),
      ...entradas.filter(Boolean).map(([texto, textoJogadores = texto, tipo = 'acao', carimbo = null, extra = null]) => (
        { id: novoId(), rodada: novo.rodada, tipo, texto, textoJogadores, carimbo, ...(extra && { dados: extra }) })),
    ].slice(-LIMITE_LOG),
  });

  // Entradas do registro que esta tela já conhece (as que ela mesma fez ou que já estavam ao abrir)
  const logVisto = useRef(new Set((dados.log ?? []).map((e) => e.id)));
  const salvar = (novo) => {
    (novo.log ?? []).forEach((e) => logVisto.current.add(e.id));
    ultimosDados.current = novo;
    onSalvar({ dados: novo });
  };

  // Tempo real: o que chegou de outra tela (dano, cura, queda) anima aqui também
  useEffect(() => {
    const novas = (dados.log ?? []).filter((e) => !logVisto.current.has(e.id));
    if (!novas.length) return;
    novas.forEach((e) => logVisto.current.add(e.id));
    const remotos = {};
    for (const e of novas) {
      if (!['dano', 'cura'].includes(e.tipo) || !e.dados?.alvo) continue;
      const p = participantes.find((x) => x.id === e.dados.alvo);
      if (!p || (!mestre && p.oculto)) continue;
      const recurso = verParticipante(p, fichas).recursos.find((r) => r.id === e.dados.rid);
      const delta = (e.tipo === 'dano' ? -1 : 1) * (e.dados.valor ?? 0);
      remotos[p.id] = { chave: novoId(), delta: (remotos[p.id]?.delta ?? 0) + delta, sigla: recurso?.sigla, cor: recurso?.cor };
    }
    const caiu = novas.some((e) => e.tipo === 'queda');
    if (!Object.keys(remotos).length && !caiu) return;
    // No próximo quadro (a arena já desenhou o combate novo; daí os números saltam)
    requestAnimationFrame(() => {
      if (Object.keys(remotos).length) setGolpes((g) => ({ ...g, ...remotos }));
      if (caiu) setQueda((q) => q + 1);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage só ao registro novo
  }, [dados.log]);

  /*
   * Aplica mudanças de PV/SAN/PE (efeitos: [{ id, deltas: { pv: −7, san: −2 } }]) num salvamento só,
   * mais as entradas do registro e outra mudança qualquer no combate (mudarDados).
   */
  function aplicar({ efeitos = [], entradas = [], mudarDados = (d) => d }) {
    const atual = ultimosDados.current;
    let lista = atual.participantes;
    let fichasDepois = fichas;
    const novosGolpes = {};
    const quedas = [];

    for (const { id, deltas } of efeitos) {
      const p = lista.find((x) => x.id === id);
      if (!p) continue;
      const mudancas = Object.entries(deltas).filter(([, d]) => d);
      if (!mudancas.length) continue;
      const verAntes = verParticipante(p, fichas);
      const pvAntes = verAntes.recursos.find((r) => r.id === 'pv')?.atual;
      let verDepois;

      if (pvNoParticipante(p)) {
        const copia = mudancas.reduce((c, [rid, d]) => (rid === 'pv' ? mudarPvDaCopia(c, d) : c), p);
        lista = lista.map((x) => (x.id === id ? copia : x));
        verDepois = verParticipante(copia, fichas);
      } else {
        const ficha = fichas[p.fichaId];
        if (!ficha) continue;
        let atual = ficha.dados;
        let parcial = {};
        for (const [rid, d] of mudancas) {
          const mud = mudarRecursoDaFicha(atual, rid, d);
          atual = { ...atual, ...mud };
          parcial = { ...parcial, ...mud };
        }
        onMudarFicha(p.fichaId, parcial);
        fichasDepois = { ...fichasDepois, [p.fichaId]: { ...ficha, dados: atual } };
        verDepois = verParticipante(p, fichasDepois);
      }

      const [rid, delta] = mudancas.find(([r]) => r === 'pv') ?? mudancas[0];
      const recurso = verAntes.recursos.find((r) => r.id === rid);
      const total = mudancas.reduce((s, [, d]) => s + d, 0);
      novosGolpes[id] = { chave: novoId(), delta: Math.sign(delta) * Math.abs(total), sigla: recurso?.sigla, cor: recurso?.cor };
      const pvDepois = verDepois.recursos.find((r) => r.id === 'pv')?.atual;
      if (pvAntes > 0 && pvDepois === 0) {
        const nome = verAntes.nome;
        const jogadores = p.oculto ? null : `${nome} ${p.lado === 'ameacas' ? 'foi derrotado' : 'caiu'}!`;
        quedas.push([`${nome} ${p.lado === 'ameacas' ? 'foi derrotado' : 'caiu'}.`, jogadores, 'queda', 'falha', { alvo: id }]);
      }
    }

    // Vitória: a última ameaça caiu (ou, se alguém voltou a ficar de pé, o carimbo sai)
    let novo = mudarDados({ ...atual, participantes: lista });
    const fim = [];
    if (andamento) {
      const vistosDepois = novo.participantes.map((p) => ({ ...p, ver: verParticipante(p, fichasDepois) }));
      const venceu = ameacasDerrotadas(vistosDepois);
      if (venceu && !novo.vitoria) {
        const palavra = sortearVitoria();
        novo = { ...novo, vitoria: { id: novoId(), palavra, rodada: novo.rodada } };
        fim.push([`${palavra}! Todas as ameaças caíram.`, `${palavra}!`, 'vitoria', 'sucesso']);
      } else if (!venceu && novo.vitoria) {
        const { vitoria: _vitoria, ...resto } = novo;
        novo = resto;
      }

      // Derrota: o último agente caiu (ou, se alguém levantou, o carimbo sai)
      const perdeu = !venceu && agentesCaidos(vistosDepois);
      if (perdeu && !novo.derrota) {
        const palavra = sortearDerrota();
        const caidos = quemCaiuEComo(vistosDepois, [...(novo.log ?? []), ...entradas.filter(Boolean).map(([, , tipo, , extra]) => ({ tipo, dados: extra }))]);
        novo = { ...novo, derrota: { id: novoId(), palavra, rodada: novo.rodada, caidos } };
        fim.push([`${palavra}. Todos os agentes caíram.`, `${palavra}.`, 'derrota', 'fracasso']);
      } else if (!perdeu && novo.derrota) {
        const { derrota: _derrota, ...resto } = novo;
        novo = resto;
      }
    }
    salvar(comLog(novo, ...entradas, ...quedas, ...fim));
    if (Object.keys(novosGolpes).length) setGolpes((g) => ({ ...g, ...novosGolpes }));
    if (quedas.length) setQueda((q) => q + 1);
  }

  // Texto do registro para uma mudança de PV/SAN (o dos jogadores esconde os números das ameaças)
  function entradaDeRecurso(p, rid, delta, depois, detalhe = '', autor = null) {
    const recurso = p.ver.recursos.find((r) => r.id === rid);
    const nome = p.ver.nome;
    const verbo = delta < 0 ? `perdeu ${-delta} ${recurso.sigla}` : `recuperou ${delta} ${recurso.sigla}`;
    const texto = `${nome} ${verbo} (${depois}/${recurso.maximo})${detalhe ? ` · ${detalhe}` : ''}.`;
    let paraJogadores = texto;
    if (p.oculto) paraJogadores = null;
    else if (p.lado === 'ameacas') {
      const aprox = estadoAproximado({ atual: depois, maximo: recurso.maximo });
      paraJogadores = delta < 0 ? `${nome} foi atingido: ${aprox.rotulo.toLowerCase()}.` : `${nome} se recuperou.`;
    }
    return [texto, paraJogadores, delta < 0 ? 'dano' : 'cura', null, { alvo: p.id, autor, rid, valor: Math.abs(delta) }];
  }

  // Dano/cura de um recurso (à mão ou vindo de uma ação; "autor" = quem causou, para o relatório)
  function mudarRecursos(p, deltas, detalhe = '', autor = null) {
    const entradas = Object.entries(deltas).filter(([, d]) => d).map(([rid, d]) => {
      const r = p.ver.recursos.find((x) => x.id === rid);
      const atual = r?.atual ?? 0;
      // O que de fato saiu/entrou: não passa de zero (temporários gastam primeiro) nem do máximo
      const efetivo = d < 0 ? -Math.min(-d, atual + (r?.temporario ?? 0)) : Math.min(d, Math.max(0, (r?.maximo ?? 0) - atual));
      const depois = d < 0 ? Math.max(0, atual - Math.max(0, -d - (r?.temporario ?? 0))) : atual + efetivo;
      return entradaDeRecurso(p, rid, efetivo || d, depois, detalhe, autor);
    });
    // Golpe que as resistências zeraram: registra mesmo assim
    if (!entradas.length && detalhe) {
      entradas.push([`${p.ver.nome} não sofreu dano · ${detalhe}.`, p.oculto ? null : `${p.ver.nome} não parece afetado.`, 'acao']);
    }
    return { efeitos: [{ id: p.id, deltas }], entradas };
  }

  /* ---------- Turnos ---------- */
  // base: o combate a começar; virtuais: as iniciativas que o mestre mandou rolar no lugar dos jogadores
  async function iniciar(base = dados, virtuais = null) {
    // Algum jogador que rola no físico ainda não digitou: o mestre escolhe (esperar, rolar por ele ou digitar)
    if (!virtuais && faltamFisicos.length) {
      setEsperandoFisicos(true);
      return;
    }
    const semIniciativa = base.participantes.filter((p) => p.iniciativa == null);
    if (semIniciativa.length && !(await confirmar({ titulo: 'Começar o combate?', texto: `${semIniciativa.length} participante(s) sem iniciativa vão para o fim da ordem.`, confirmar: 'Começar mesmo assim' }))) return;
    const novo = comecar(base);
    const primeiro = vistos.find((p) => p.id === novo.vez);
    salvar(comLog(novo, virtuais, ['O combate começou.', 'O combate começou.', 'sistema'], textoDeTurno(primeiro)));
  }

  // Virtual ↔ físico (só na preparação). Passando para o físico, quem ainda não começou fica como está
  const trocarFisico = (v) => salvar(comLog({ ...dados, dadosFisicos: v }, [`Dados do combate: ${v ? 'físicos' : 'virtuais'}.`, `Dados do combate: ${v ? 'físicos' : 'virtuais'}.`, 'sistema']));

  // "Rolar no virtual por eles": quem não digitou recebe a iniciativa rolada pelo app, e o combate começa
  function rolarFisicosEComecar() {
    setEsperandoFisicos(false);
    const faltam = new Set(faltamFisicos.map((f) => f.id));
    const lista = rolarIniciativas(participantes, fichas, (p) => faltam.has(p.id));
    const rolados = Object.fromEntries(lista.filter((p) => faltam.has(p.id)).map((p) => [p.id, p]));
    const texto = faltamFisicos
      .map((p) => `${p.ver.nome} ${rolados[p.id].iniciativa} (${rolados[p.id].iniRolagem.formula}, d20 ${rolados[p.id].iniRolagem.natural})`)
      .join(' · ');
    iniciar({ ...dados, participantes: ordenarPorIniciativa(lista) }, [`Iniciativa rolada pelo mestre no virtual: ${texto}.`, null, 'sistema']);
  }

  function passar(passo) {
    let novo = passarVez(dados, fichas, passo);
    const proximo = vistos.find((p) => p.id === novo.vez);
    const entradas = [];
    if (novo.rodada !== dados.rodada && passo > 0) entradas.push([`Rodada ${novo.rodada}`, `Rodada ${novo.rodada}`, 'rodada']);

    // Condições que venceram agora (só andando para a frente)
    if (passo > 0) {
      const presentes = new Set(participantes.map((p) => p.id));
      novo = {
        ...novo,
        participantes: novo.participantes.map((p) => {
          const sairam = (p.condicoes ?? []).filter((c) => venceu(c, { vez: novo.vez, rodada: novo.rodada, presentes }));
          if (!sairam.length) return p;
          const nome = verParticipante(p, fichas).nome;
          for (const c of sairam) {
            const texto = `${nome} não está mais ${condicaoPorId(c.id)?.nome.toLowerCase() ?? c.id}.`;
            entradas.push([texto, p.oculto ? null : texto, 'sistema']);
          }
          return { ...p, condicoes: p.condicoes.filter((c) => !sairam.includes(c)) };
        }),
      };
    }

    if (passo > 0 && proximo) entradas.push(textoDeTurno(proximo));
    // Turno novo: a economia de ação volta a ficar livre
    // Turno novo: a economia zera e a mira (se ficou) sai
    const { mira: _mira, ...semMira } = novo;
    salvar(comLog({ ...semMira, economia: {} }, ...entradas));
  }

  // [texto do mestre, texto dos jogadores (null se oculto), tipo]
  const textoDeTurno = (p) => (p.oculto
    ? [`Turno de ${p.ver.nome} (oculto).`, null, 'turno']
    : [`Turno de ${p.ver.nome}.`, `Turno de ${p.ver.nome}.`, 'turno']);

  /*
   * Encerrar: zera as contagens escolhidas na caixa (quem se estabilizou), tira as condições
   * (elas valem só nesta cena) e guarda o relatório da missão.
   */
  function encerrar(zerar) {
    for (const fichaId of zerar) {
      const ficha = fichas[fichaId];
      if (ficha) onMudarFicha(fichaId, { contagens: {} });
    }
    const final = comLog({ ...dados }, ['Combate encerrado.', 'Combate encerrado.', 'sistema']);
    const relatorio = montarRelatorio(final, vistos);
    salvar({
      ...final,
      estado: 'encerrado',
      participantes: final.participantes.map((p) => ({ ...p, condicoes: [] })),
      relatorio,
    });
    setEncerrando(false);
    setInspecionado(null);
    setAtorId(null);
    setCarta(null);
    setVerPalco(false);
  }

  const reabrir = () => {
    const { relatorio: _relatorio, ...resto } = dados;
    salvar({ ...resto, estado: dados.rodada ? 'andamento' : 'preparando' });
  };

  // Morrendo / Enlouquecendo: o mestre avança a contagem na vez do agente
  function avancarContagem(p, recursoId) {
    const contagem = p.ver.contagens?.[recursoId];
    const ficha = fichas[p.fichaId];
    if (!contagem || !ficha) return;
    const valor = Math.min(contagem.valor + 1, contagem.limite);
    onMudarFicha(p.fichaId, definirContagem(ficha.dados, contagem.id, valor));
    const fim = valor >= contagem.limite;
    const texto = fim
      ? `${p.ver.nome} ficou ${contagem.final.toLowerCase()}.`
      : `${p.ver.nome}: ${contagem.rotulo.toLowerCase()} ${valor}/${contagem.limite}.`;
    salvar(comLog(dados, [texto, p.oculto ? null : texto, 'dano', fim ? 'falha' : null]));
  }

  /* ---------- Participantes ---------- */
  // Quem entra na luta já rola a iniciativa e cai no lugar certo da ordem
  function adicionar(entrando) {
    setAdicionando(false);
    if (!entrando.length) return;
    // Combate nos dados físicos, na preparação: ninguém rola sozinho (o jogador digita o do agente na
    // tela dele; o mestre, o das ameaças no campo INI)
    // Cópias de uma ficha rolam uma vez por grupo (e entram junto com o grupo que já estiver na luta)
    const novos = preparando && fisico
      ? entrando.map((n) => ({ ...n, iniciativa: null }))
      : rolarIniciativas(entrando, fichas, (p) => p.iniciativa == null, participantes);
    const lista = andamento ? inserirNaOrdem(participantes, novos) : ordenarPorIniciativa([...participantes, ...novos]);
    const nomes = novos.map((n) => verParticipante(n, fichas).nome).join(', ');
    const visiveisNovos = novos.filter((n) => !n.oculto).map((n) => verParticipante(n, fichas).nome).join(', ');
    // Na preparação só o mestre vê quem entrou (ele ainda pode esconder alguém antes de começar)
    const paraJogadores = andamento && visiveisNovos ? `Entrou na luta: ${visiveisNovos}.` : null;
    const rolagens = novos.map((n) => {
      const r = n.iniRolagem;
      if (n.iniciativa == null) return `${verParticipante(n, fichas).nome} ⌛ (dados físicos)`;
      return `${verParticipante(n, fichas).nome} ${n.iniciativa}${r ? ` (${r.formula}, d20 ${r.natural})` : ''}`;
    }).join(' · ');
    salvar(comLog(
      { ...dados, participantes: lista },
      [`Entrou na luta: ${nomes}.`, paraJogadores, 'sistema'],
      [`Iniciativa: ${rolagens}.`, null, 'sistema'],
    ));
  }

  // Rola para quem ficou sem iniciativa (combates antigos) e arruma a ordem
  // (os agentes de um combate nos dados físicos continuam esperando o jogador)
  function rolarQuemFalta() {
    const esperam = new Set(faltamFisicos.filter((p) => p.lado === 'agentes').map((p) => p.id));
    salvar({ ...dados, participantes: ordenarPorIniciativa(rolarIniciativas(participantes, fichas, (p) => p.iniciativa == null && !esperam.has(p.id))) });
  }

  // Valor digitado pelo mestre: substitui o rolado (o bônus continua valendo no desempate)
  // Num grupo de cópias, vale para o grupo inteiro (continuam agindo em sequência)
  const mudarIniciativa = (p, v) => salvar({
    ...dados,
    participantes: mudarIniciativaDoGrupo(participantes, p, { iniciativa: v, iniRolagem: p.iniRolagem ? { ...p.iniRolagem, manual: true } : null }),
  });

  function rolarDeNovo(p) {
    const nova = rolarIniciativaCompleta(p.ver.formula);
    const lista = mudarIniciativaDoGrupo(participantes, p, nova);
    salvar(comLog(
      { ...dados, participantes: preparando ? ordenarPorIniciativa(lista) : lista },
      [`${p.ver.nome} rolou a iniciativa de novo: ${nova.iniciativa} (${nova.iniRolagem.formula}, d20 ${nova.iniRolagem.natural}).`, null, 'sistema'],
    ));
  }

  function revelar(p) {
    const novo = { ...dados, participantes: participantes.map((x) => (x.id === p.id ? { ...x, oculto: !x.oculto } : x)) };
    salvar(p.oculto ? comLog(novo, [`${p.ver.nome} foi revelado.`, `${p.ver.nome} surge!`, 'sistema']) : novo);
  }

  // Ameaça às claras: os jogadores passam a ver o PV exato, a Defesa e as resistências dela
  function abrirFicha(p) {
    const aberto = !p.aberto;
    const texto = aberto ? `Os agentes agora sabem os números de ${p.ver.nome}.` : `Os números de ${p.ver.nome} voltaram a ficar ocultos.`;
    salvar(comLog(
      { ...dados, participantes: participantes.map((x) => (x.id === p.id ? { ...x, aberto } : x)) },
      [texto, aberto && !p.oculto ? `${p.ver.nome} foi analisado: PV e Defesa à vista.` : null, 'sistema'],
    ));
  }

  // RD, vulnerabilidades e imunidades de quem tem (ameaças e fichas de monstro)
  function defesasDe(p) {
    const base = baseDe(p, fichas, livro);
    if (base.tipo !== 'monstro' || !base.dados) return null;
    const { resistencias, vulnerabilidades, imunidades } = base.dados;
    const linhas = [['RD', resistencias], ['Vulnerável', vulnerabilidades], ['Imune', imunidades]].filter(([, v]) => v && String(v).trim());
    return linhas.length ? linhas : [];
  }

  async function tirar(p) {
    if (!(await confirmar({ titulo: 'Tirar do combate?', texto: `${p.ver.nome} sai da luta.`, confirmar: 'Tirar', perigo: true }))) return;
    salvar(remover(dados, p.id, fichas));
  }

  function tirarCondicao(p, c) {
    const texto = `${p.ver.nome} não está mais ${condicaoPorId(c.id)?.nome.toLowerCase() ?? c.id}.`;
    salvar(comLog(
      { ...dados, participantes: participantes.map((x) => (x.id === p.id ? { ...x, condicoes: x.condicoes.filter((y) => y.uid !== c.uid) } : x)) },
      [texto, p.oculto ? null : texto, 'sistema'],
    ));
  }

  const reordenar = (de, para) => salvar({ ...dados, participantes: mover(participantes, de, para) });

  /* ---------- Quem age, ações e mira ---------- */
  // O mestre controla só as ameaças (e monitora os agentes); os jogadores, só os agentes à vista
  // (meuUsuarioId: conta do jogador da campanha, que só age com o agente dele; null = a tela da mesa, qualquer agente)
  const podeControlar = (p) => andamento && (mestre ? p.lado === 'ameacas' : p.lado === 'agentes' && !p.oculto
    && (meuUsuarioId == null || fichas[p.fichaId]?.dono_id === meuUsuarioId));
  // Reação na hora: uma ameaça atacou um agente desta tela (a do jogador dono, ou a da mesa)
  const pedido = dados.pedidoReacao;
  const alvoDoPedido = pedido && vistos.find((p) => p.id === pedido.alvo);
  const autorDoPedido = pedido && vistos.find((p) => p.id === pedido.autor);
  const reagirAqui = Boolean(!mestre && pedidoVivo(pedido) && alvoDoPedido && podeControlar(alvoDoPedido));
  function responderReacao(tipo) {
    aplicar({
      mudarDados: (d) => (d.pedidoReacao?.id === pedido.id && !d.pedidoReacao.escolha
        ? { ...d, pedidoReacao: { ...d.pedidoReacao, escolha: tipo } }
        : d),
    });
  }

  // Resistência de uma ameaça que o jogador pediu: o mestre responde (o jogador só vê Resistiu/Falhou)
  function responderResistencia(p, total) {
    const pedido = dados.pedidoResistencia;
    if (!pedido) return;
    const passou = total >= pedido.dt;
    const texto = `${p.ver.nome} ${passou ? 'resistiu' : 'não resistiu'} a ${pedido.nome}: ${nomeDaPericia(pedido.pericia)} ${total} contra DT ${pedido.dt}.`;
    const jogadores = p.oculto ? null : `${p.ver.nome} ${passou ? 'resistiu' : 'não resistiu'} a ${pedido.nome}.`;
    aplicar({
      entradas: [[texto, jogadores, 'acao', passou ? 'sucesso' : 'fracasso']],
      mudarDados: (d) => (d.pedidoResistencia?.id === pedido.id
        ? { ...d, pedidoResistencia: { ...d.pedidoResistencia, respostas: { ...d.pedidoResistencia.respostas, [p.id]: { total, passou } } } }
        : d),
    });
  }

  // Só quem está de pé age: ameaça derrotada (PV 0) e agente caído (PV 0 ou SAN 0) só passam a vez
  const podeAgirCom = (p) => podeControlar(p) && !foraDeCombate(p);
  // Quem está na barra de turno: o da vez, ou outro que o mestre (ou o jogador) escolheu
  const ator = vistos.find((p) => p.id === atorId && (mestre || !p.oculto)) ?? daVez ?? null;
  const agindo = Boolean(ator && podeAgirCom(ator));
  const atorCaido = Boolean(ator && foraDeCombate(ator));
  // Mestre na vez de um agente, ou a vez de quem caiu: a mão aparece apagada, só para ver
  const soVer = Boolean(andamento && ator && !agindo && (mestre || (atorCaido && podeControlar(ator))));
  // Economia do turno: só vale para quem está na vez (o mestre agindo com outro não gasta nada)
  const naVez = Boolean(ator && ator.id === dados.vez);
  const economia = dados.economia ?? {};
  const cartas = (agindo || soVer ? cartasDaMao(ator, fichas, livro, agindo && mestre) : [])
    .map((c) => ({ ...c, semAcao: agindo && naVez && !podePagar(economia, c.custo) }));
  const turnoEsgotado = andamento && naVez && agindo && semAcoes(economia);

  // Furtividade: o ruído chegou a 3 e o mestre abre o combate (o modo se desliga); ou um guarda descobre quem estava escondido
  const furtivo = ehFurtivo(dados) && !encerrado;
  // A planta: no lugar das cartas, a menos que haja uma carta em jogo ou o mestre peça as cartas
  const [cartasNoFurtivo, setCartasNoFurtivo] = useState(false);
  const [movendo, setMovendo] = useState(null);   // 'cauteloso' | 'correr': o jogador escolhe a casa
  const [fichaSel, setFichaSel] = useState(null);   // mestre: a ficha que vai mover
  const moverRef = useRef(null);
  const mapa = furtivo ? dados.furtivo.mapa : null;
  const mostrarPlanta = Boolean(mapa && !cartasNoFurtivo && !(aba && agindo));
  const corposDaCena = vistos.filter((p) => p.lado === 'ameacas' && p.pos && estaCaido(p));
  const corposPerto = mapa && ator?.lado === 'agentes' ? corposAoLado(mapa, ator, corposDaCena) : [];
  const alcance = mapa && movendo === 'corpo' && corposPerto[0] && naVez
    ? esconderijosParaCorpo(mapa, corposPerto[0], participantes.filter((p) => p.pos).map((p) => p.pos))
    : mapa && movendo && ator?.pos && naVez
    ? alcancavel(mapa, ator.pos, movendo === 'correr' || movendo === 'isca' ? 6 : 3, participantes.filter((p) => p.id !== ator.id && p.pos).map((p) => p.pos))
    : null;
  const mudarMapa = (novo) => salvar({ ...ultimosDados.current, furtivo: { ...ultimosDados.current.furtivo, mapa: novo } });
  const girarGuarda = (id, olhar) => salvar({ ...ultimosDados.current, participantes: ultimosDados.current.participantes.map((p) => (p.id === id ? { ...p, olhar } : p)) });
  // O guarda que chega na casa da isca a apaga
  const levarFicha = (id, x, y) => {
    const atual = ultimosDados.current;
    const isca = atual.furtivo?.isca;
    const chegou = isca && isca.x === x && isca.y === y && participantes.find((p) => p.id === id)?.lado === 'ameacas';
    const furtivoNovo = chegou ? (({ isca: _isca, ...resto }) => resto)(atual.furtivo) : atual.furtivo;
    salvar({ ...atual, ...(furtivoNovo && { furtivo: furtivoNovo }), participantes: atual.participantes.map((p) => (p.id === id ? { ...p, pos: { x, y } } : p)) });
  };
  const limparIsca = () => salvar({ ...ultimosDados.current, furtivo: (({ isca: _isca, ...resto }) => resto)(ultimosDados.current.furtivo) });
  const emboscada = (alvo) => furtivo && ataqueFurtivo(mapa, ator, alvo);
  function tocarCasa(x, y) {
    moverRef.current?.({ x, y });
    setMovendo(null);
  }
  function abrirCombateAberto() {
    salvar(comLog(ligarFurtivo(ultimosDados.current, false), ['O alarme soa! Combate aberto.', 'O alarme soa! Combate aberto.', 'sistema', 'fracasso']));
  }
  // Furtividade: guarda que cai faz barulho (+1 ruído) e deixa os outros em alerta. O mestre registra a queda uma vez só
  const quedasTratadas = useRef(new Set());
  const jaRegistrados = dados.furtivo?.caidos;
  const caidosAgora = furtivo && mestre ? vistos.filter((p) => p.lado === 'ameacas' && estaCaido(p)).map((p) => p.id).join(',') : '';
  useEffect(() => {
    if (!caidosAgora || !andamento) return;
    const registro = new Set(jaRegistrados ?? []);
    const novos = vistos.filter((p) => caidosAgora.split(',').includes(p.id) && !registro.has(p.id) && !quedasTratadas.current.has(p.id));
    if (!novos.length) return;
    novos.forEach((p) => quedasTratadas.current.add(p.id));
    const nomes = novos.map((p) => p.ver.nome).join(' e ');
    const texto = `${nomes} cai${novos.length > 1 ? 'em' : ''} com barulho (+${novos.length} ruído). Os guardas ficam em alerta (+2 em Percepção).`;
    salvar(comLog(registrarQuedas(ultimosDados.current, novos.map((p) => p.id)), [texto, `${nomes} cai${novos.length > 1 ? 'em' : ''} com barulho!`, 'sistema', 'fracasso']));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage só a quem caiu
  }, [caidosAgora, andamento]);
  const limparAlerta = () => salvar({ ...ultimosDados.current, furtivo: (({ alerta: _alerta, ...resto }) => resto)(ultimosDados.current.furtivo) });

  function descobrir(p) {
    const atual = ultimosDados.current;
    const novo = { ...atual, participantes: atual.participantes.map((x) => {
      if (x.id !== p.id) return x;
      const { escondido: _escondido, ...semEsconder } = x;
      return semEsconder;
    }) };
    salvar(comLog(novo, [`${p.ver.nome} foi descoberto.`, `${p.ver.nome} foi descoberto!`, 'acao', 'fracasso']));
  }

  // Jogar uma carta da mão (null recolhe). Cada jogada paga o custo uma vez só (atacar e depois
  // rolar o dano é uma ação)
  function jogarCarta(nova) {
    if (nova && (!agindo || nova.semAcao)) return;
    setCarta(nova && { ...nova, jogada: novoId() });
    setInspecionado(null);
    if (!nova || !ator) return setAlvoIds([]);
    // Alvo inicial: o primeiro inimigo de pé (ataque) ou o próprio (item/condição)
    const lista = mestre ? vistos : visiveis;
    const inimigo = lista.find((p) => p.lado !== ator.lado && p.id !== ator.id && !estaCaido(p));
    if (nova.aba === 'atacar') setAlvoIds(inimigo ? [inimigo.id] : []);
    else if (miraDaCarta(nova) === 'um') setAlvoIds([ator.id]);
    else setAlvoIds([]);
  }

  function agirCom(p) {
    setAtorId(p.id === daVez?.id ? null : p.id);
    setInspecionado(null);
    setCarta(null);
    setAlvoIds([]);
  }

  const mira = miraDaCarta(carta);

  // Clique num retrato: durante uma ação escolhe o alvo; fora dela abre a ficha rápida
  function clicarNoPalco(p) {
    if (mira === 'um') return setAlvoIds([p.id]);
    if (mira === 'varios') return setAlvoIds((ids) => (ids.includes(p.id) ? ids.filter((x) => x !== p.id) : [...ids, p.id]));
    setInspecionado((atual) => (atual === p.id ? null : p.id));
  }

  function fecharAcao() {
    setCarta(null);
    setAlvoIds([]);
  }

  function finalizarTurno() {
    fecharAcao();
    setAtorId(null);
    setInspecionado(null);
    passar(1);
  }

  // Economia de ação: guardada no combate (todos veem) e zerada a cada turno. As cartas gastam
  // sozinhas; clicar na bolinha ainda marca/devolve à mão (corrigir engano)
  const alternarEconomia = (id) => {
    // Trava do turno: o jogador não devolve nem marca à mão; gastou, só passando a vez (o mestre corrige)
    if (!mestre && (dados.economia?.[id] || !naVez)) return;
    salvar({ ...dados, economia: { ...dados.economia, [id]: !dados.economia?.[id] } });
  };

  // Tentativas que exigem teste (esconder, fugir...): o mestre julga depois da rolagem
  const pendentes = mestre && andamento ? (dados.log ?? []).filter((e) => e.dados?.pendente) : [];
  function julgar(id, ok) {
    const e = (dados.log ?? []).find((x) => x.id === id);
    if (!e) return;
    const { quem, acao } = e.dados;
    const linha = `${quem} ${ok ? 'conseguiu' : 'não conseguiu'}: ${acao.replace(/^tenta /, '')}.`;
    const log = (dados.log ?? []).map((x) => (x.id === id
      ? { ...x, texto: x.texto?.replace(' Aguardando o mestre.', ''), textoJogadores: x.textoJogadores?.replace(' Aguardando o mestre.', ''), dados: { ...x.dados, pendente: false } }
      : x));
    salvar(comLog({ ...dados, log }, [linha, linha, 'acao', ok ? 'sucesso' : 'fracasso']));
  }

  // O "aplicar" do painel da carta: na primeira vez que a ação acontece, paga o custo dela
  // (custo: o da carta, ou o que a ação escolheu, como na Ação livre; semGasto: ainda não aconteceu)
  const jogadasPagas = useRef(new Set());
  const ultimoMeu = useRef(null);
  function aplicarDaCarta({ custo, semGasto = false, mudarDados = (d) => d, ...resto }) {
    const valor = custo !== undefined ? custo : carta?.custo;
    const paga = Boolean(!semGasto && carta && naVez && valor && valor !== 'livre' && !jogadasPagas.current.has(carta.jogada));
    if (paga) jogadasPagas.current.add(carta.jogada);
    // O ataque (ou o ritual) aconteceu: a seta da mira sai do campo
    const disparou = (resto.entradas ?? []).some((e) => e && ['ataque', 'ritual'].includes(e[2]));
    // Furtividade: atacar faz barulho (tiro = alarme) e tira o agente do esconderijo
    const ruidoAgora = furtivo && disparou && ator?.lado === 'agentes'
      ? ruidoDoAtaque(carta?.arma, { silenciada: temSilenciador(fichas[ator.fichaId]?.dados?.inventario), escondido: ator.escondido != null })
      : 0;
    const barulho = ruidoAgora
      ? [[`${ator.ver.nome} faz barulho (+${ruidoAgora} ruído).`, `${ator.ver.nome} faz barulho!`, 'sistema', null, { ruido: ruidoAgora }]]
      : [];
    aplicar({
      ...resto,
      entradas: [...(resto.entradas ?? []), ...barulho],
      mudarDados: (d) => {
        let novo = mudarDados(d);
        if (furtivo && disparou && ator?.lado === 'agentes') {
          novo = { ...mudarRuido(novo, ruidoAgora), participantes: novo.participantes.map((p) => {
            if (p.id !== ator.id) return p;
            const { escondido: _escondido, ...semEsconder } = p;
            return semEsconder;
          }) };
        }
        if (disparou && novo.mira) {
          const { mira: _mira, ...semMira } = novo;
          novo = semMira;
        }
        return paga ? { ...novo, economia: pagar(novo.economia, valor) } : novo;
      },
    });
  }

  // Na mira: a ameaça (do mestre) com uma carta de ataque/ritual em jogo mostra a todos quem é o alvo,
  // do momento em que o alvo é escolhido até a ação acontecer
  const miraAgora = mestre && agindo && carta && mira && ator.lado === 'ameacas' && !ator.oculto && alvoIds.length
    && ['atacar', 'ritual'].includes(carta.aba)
    ? `${carta.jogada}|${ator.id}|${alvoIds.join(',')}`
    : null;
  const miraEnviada = useRef(null);
  useEffect(() => {
    if (miraAgora === miraEnviada.current) return;
    miraEnviada.current = miraAgora;
    if (!miraAgora) {
      if (dados.mira) {
        aplicar({ mudarDados: ({ mira: _mira, ...d }) => d });
      }
      return;
    }
    const [, autor, alvos] = miraAgora.split('|');
    aplicar({ mudarDados: (d) => ({ ...d, mira: { autor, alvos: alvos.split(',') } }) });
    // eslint-disable-next-line react-hooks/exhaustive-deps -- reage só à mira mudando
  }, [miraAgora]);

  /* ---------- Desenho ---------- */
  const log = (dados.log ?? [])
    .map((e) => ({ ...e, mostrar: mestre ? e.texto : e.textoJogadores }))
    .filter((e) => e.mostrar)
    .reverse();
  // O ataque mais novo que esta tela pode ver (anima o golpe no campo)
  const ataque = log.find((e) => e.tipo === 'ataque' && e.dados?.autor);
  const ultimoAtaque = ataque ? { id: ataque.id, ...ataque.dados } : null;
  const contaLog = log.filter((e) => e.tipo !== 'rodada' && e.tipo !== 'turno').length;

  // A mira que esta tela pode ver (ninguém vê a seta de quem está oculto, nem para quem está oculto)
  const miraVisivel = andamento && dados.mira && visiveis.some((p) => p.id === dados.mira.autor)
    ? { autor: dados.mira.autor, alvos: (dados.mira.alvos ?? []).filter((id) => visiveis.some((p) => p.id === id)) }
    : null;

  // Lembretes da vez: morrendo / enlouquecendo
  const lembretes = andamento && ator?.ver.contagens
    ? ['pv', 'san'].flatMap((rid) => {
      const r = ator.ver.recursos.find((x) => x.id === rid);
      const c = ator.ver.contagens[rid];
      if (!r || r.atual > 0 || !c || c.valor >= c.limite) return [];
      return [{ rid, c }];
    })
    : [];

  // Minha ficha (jogadores): o agente desta conta; na tela da mesa, o agente da vez (ou o último que jogou)
  const meus = mestre ? [] : visiveis.filter((p) => p.lado === 'agentes' && fichas[p.fichaId]
    && (meuUsuarioId == null || fichas[p.fichaId].dono_id === meuUsuarioId));
  const meu = meus.find((p) => p.id === daVez?.id) ?? meus.find((p) => p.id === ultimoMeu.current) ?? meus[0] ?? null;
  ultimoMeu.current = meu?.id ?? null;

  // Presença: o que esta tela rola vai para as outras; o que as outras rolam aparece aqui
  const remotas = usePresencaNoCampo({
    resolucoes,
    campo: dados.campo,
    publicar: (campo) => salvar({ ...ultimosDados.current, campo }),
    quem: agindo && ator ? { id: ator.id, nome: ator.ver.nome } : { id: null, nome: mestre ? 'o mestre' : (meu?.ver.nome ?? 'Alguém') },
    mestre,
    participantes: vistos,
  });

  const inspecao = vistos.find((p) => p.id === inspecionado && (mestre || !p.oculto));
  const verRelatorio = encerrado && dados.relatorio && !verPalco;
  const rotuloAcao = carta?.nome;

  return (
    <section
      className={`${estilo.arena} ${!mestre ? estilo.telaCheia : ''}`}
      aria-label={`Combate: ${combate.nome}`}
      // Celular: com uma carta em jogo o painel dela toma o lugar da barra do turno
      data-acao={(aba && agindo && !verRelatorio) || undefined}
      // O cenário dá o tom da barra do turno
      data-cenario={cenarioDe(dados.fundo)}
      data-furtivo={(furtivo && !verRelatorio) || undefined}
    >
      {/* O traço "à mão" das molduras (o mesmo das fichas) */}
      <FiltroTraco />
      {/* 1 · Topo: timeline de iniciativa */}
      <header className={estilo.topo}>
        <div className={estilo.topoTitulo}>
          {/* Todos saem da arena (o jogador também: a tela cheia cobre o menu da campanha) */}
          <button type="button" className={estilo.voltar} onClick={onVoltar} aria-label="Sair do combate" title="Sair do combate">←</button>
          <div>
            <small>{sessao ? `Sessão ${sessao.numero}` : 'Combate'} · {combate.nome}</small>
            <b className={estilo.rodada}>
              {preparando && 'Preparando'}
              {andamento && `Rodada ${dados.rodada}`}
              {encerrado && 'Encerrado'}
            </b>
          </div>
        </div>
        <Timeline
          participantes={visiveis}
          vez={andamento ? dados.vez : null}
          mestre={mestre}
          preparando={preparando}
          inspecionado={inspecionado}
          onEscolher={(p) => setInspecionado((atual) => (atual === p.id ? null : p.id))}
        />
        <div className={estilo.topoAcoes}>
          {/* Iniciativa virtual ou física: o mestre ainda troca enquanto prepara */}
          {mestre && preparando && (
            <span className={estilo.iniciativaDados}>
              <small>Iniciativa</small>
              <ChaveDosDados rotulo="Iniciativa" fisico={fisico} onMudar={trocarFisico} titulo="Como os agentes rolam a iniciativa neste combate" />
            </span>
          )}
          {/* Como ESTA tela rola os dados (ataques, dano, testes): cada um escolhe o seu */}
          <ChaveDosDados
            rotulo="Meus dados"
            fisico={meusDadosFisicos}
            onMudar={modoDosDados.escolher}
            titulo="Como você rola: no app (Virtual) ou na mesa de verdade, tocando cada dado (Físico)"
          />
          {chaveVisao}
          {mestre && (
            <button
              type="button"
              className={estilo.textual}
              onClick={() => setLogAberto((v) => !v)}
              aria-expanded={logAberto}
              title="Registro da missão"
            >
              <span className={estilo.soLargo}>Registro</span><span aria-hidden="true" className={estilo.soCelular}>☰</span> <b className={estilo.conta}>{contaLog}</b>
            </button>
          )}
          {mestre && !encerrado && (
            <button
              type="button"
              className={estilo.textual}
              role="switch"
              aria-checked={furtivo}
              onClick={() => salvar(ligarFurtivo(ultimosDados.current, !furtivo))}
              title="Furtividade: medidor de ruído e ações silenciosas"
            >
              Furtividade
            </button>
          )}
          {mestre && !encerrado && (
            <button type="button" className={estilo.icone} onClick={() => setEscolhendoFundo(true)} title="Fundo do combate" aria-label="Fundo do combate">▨</button>
          )}
          {mestre && !encerrado && (
            <button type="button" className={estilo.icone} onClick={() => setAdicionando(true)} title="Pôr participantes na luta" aria-label="Pôr participantes na luta">+</button>
          )}
          {mestre && andamento && (
            <button type="button" className={estilo.icone} onClick={() => setEncerrando(true)} title="Encerrar combate" aria-label="Encerrar combate">■</button>
          )}
          {encerrado && dados.relatorio && (
            <button type="button" className={estilo.textual} onClick={() => setVerPalco((v) => !v)}>{verPalco ? 'Relatório' : 'Palco'}</button>
          )}
          {mestre && encerrado && <button type="button" className={estilo.textual} onClick={reabrir}>Reabrir</button>}
          {mestre && encerrado && <button type="button" className={`${estilo.textual} ${estilo.perigo}`} onClick={onExcluir}>Apagar</button>}
        </div>
      </header>

      {erro && <p className={`erro ${estilo.erro}`}>{erro}</p>}

      {/* Furtividade: o medidor de ruído (todos veem) e, na vez de um agente, os três botões */}
      {furtivo && !verRelatorio && (
        <div className={estilo.faixaFurtiva}>
          {mestre && !mapa && <button type="button" className={estilo.textual} onClick={() => salvar(criarPlanta(ultimosDados.current))}>Criar planta</button>}
          {mapa && <button type="button" className={estilo.textual} onClick={() => setCartasNoFurtivo((v) => !v)}>{cartasNoFurtivo ? 'Ver planta' : 'Ver cartas'}</button>}
          <MedidorDeRuido
            dados={dados}
            participantes={mestre ? vistos : visiveis}
            mestre={mestre}
            onAjustar={(delta) => salvar(mudarRuido(ultimosDados.current, delta))}
            onAbrirCombate={abrirCombateAberto}
            onDescobrir={descobrir}
            onLimparAlerta={limparAlerta}
          />
          {mestre && mapa && andamento && <IscaNoMapa isca={dados.furtivo?.isca} onLimpar={limparIsca} />}
          {mestre && mapa && andamento && (
            <VigiaDosGuardas fisico={meusDadosFisicos} dados={dados} participantes={vistos} fichas={fichas} livro={livro} aplicar={aplicar} caido={(p) => estaCaido(p)} />
          )}
          {andamento && naVez && agindo && ator.lado === 'agentes' && (
            <BarraDoAgente fisico={meusDadosFisicos} dados={dados} ator={ator} fichas={fichas} livro={livro} aplicar={aplicar} temPlanta={Boolean(mapa)} movendo={movendo} onMirar={setMovendo} moverRef={moverRef} corpos={corposPerto} />
          )}
        </div>
      )}

      {/* 2 · Centro: o palco (ou o relatório, depois de encerrar) */}
      <div
        ref={centroRef}
        className={estilo.centro}
        data-acao={(aba && agindo && !verRelatorio) || undefined}
        data-ordem={(mestre && !verRelatorio) || undefined}
      >
        {mestre && !verRelatorio && (
          <OrdemLateral
            participantes={vistos}
            vez={andamento ? dados.vez : null}
            inspecionado={inspecionado}
            onEscolher={(p) => setInspecionado((atual) => (atual === p.id ? null : p.id))}
          />
        )}
        {verRelatorio ? (
          <div className={estilo.rolagemRelatorio}>
            {fechaEm !== null && (
              <div className={estilo.fechando} role="status">
                <span>Fecha sozinho em {fechaEm} s</span>
                <button type="button" onClick={() => setFechaEm(null)}>Manter aberto</button>
              </div>
            )}
            <RelatorioCombate
              relatorio={relatorioPara(dados.relatorio, mestre)}
              mestre={mestre}
              nome={combate.nome}
              sessao={sessao}
              campanhaId={combate.campanha_id}
              combateId={combate.id}
              novoEspolio={mestre && (
                <NovoEspolio
                  campanhaId={combate.campanha_id}
                  agentes={vistos.filter((p) => p.lado === 'agentes' && p.fichaId).map((p) => ({ fichaId: p.fichaId, nome: p.ver.nome }))}
                  onEntregue={(e) => salvar({ ...dados, relatorio: { ...dados.relatorio, espolio: [...(dados.relatorio.espolio ?? []), e] } })}
                />
              )}
              onTirarEspolio={mestre ? (e) => salvar({ ...dados, relatorio: { ...dados.relatorio, espolio: (dados.relatorio.espolio ?? []).filter((x) => x.id !== e.id) } }) : null}
            />
          </div>
        ) : mostrarPlanta ? (
          <Planta
            mapa={mapa}
            participantes={mestre ? vistos : visiveis}
            mestre={mestre}
            selecionado={mestre ? fichaSel : (movendo ? ator?.id : null)}
            alcance={alcance}
            onCelula={tocarCasa}
            onMapa={mudarMapa}
            onMoverFicha={levarFicha}
            isca={dados.furtivo?.isca}
            onGirar={girarGuarda}
            caido={(p) => p.ver != null && p.lado === 'ameacas' && estaCaido(p)}
            onEscolher={(p) => mestre && setFichaSel(p.id)}
          />
        ) : (
          <Palco
            fundo={dados.fundo}
            combateId={combate.id}
            participantes={visiveis}
            vez={andamento ? dados.vez : null}
            mestre={mestre}
            preparando={preparando}
            mirando={Boolean(mira)}
            alvos={alvoIds}
            selecionado={inspecao?.id}
            golpes={golpes}
            avisos={<AvisosDoCombate key={mestre ? 'mestre' : 'jogadores'} log={log} mirando={Boolean(mira)} />}
            ultimoAtaque={ultimoAtaque}
            rodada={dados.rodada || 1}
            mira={miraVisivel}
            resolucoes={resolucoes}
            remotas={remotas}
            onResponder={responderNoCampo}
            onEscolher={clicarNoPalco}
            onIniciativa={mudarIniciativa}
            inspecao={inspecao && !aba && (
              <Inspecao
                key={inspecao.id}
                p={inspecao}
                mestre={mestre}
                preparando={preparando}
                podeAgir={podeAgirCom(inspecao) && inspecao.id !== ator?.id}
                onFechar={() => setInspecionado(null)}
                onAgir={() => agirCom(inspecao)}
                onAjustar={(recursoId, delta) => aplicar(mudarRecursos(inspecao, { [recursoId]: delta }))}
                onTirarCondicao={(c) => tirarCondicao(inspecao, c)}
                onIniciativa={(v) => mudarIniciativa(inspecao, v)}
                onRolarIniciativa={() => rolarDeNovo(inspecao)}
                onMover={(passo) => {
                  const i = participantes.findIndex((x) => x.id === inspecao.id);
                  reordenar(i, i + passo);
                }}
                onRevelar={() => revelar(inspecao)}
                onAbrirFicha={() => abrirFicha(inspecao)}
                defesas={defesasDe(inspecao)}
                rodada={dados.rodada || 1}
                onTirar={() => { setInspecionado(null); tirar(inspecao); }}
              />
            )}
          />
        )}

        {/* Minha ficha: cartão no canto do campo e a gaveta dela */}
        {meu && !verRelatorio && !encerrado && (
          <MinhaFicha
            key={meu.id}
            p={meu}
            fichas={fichas}
            livro={livro}
            naVez={andamento && meu.id === dados.vez}
            escondido={Boolean((aba && agindo) || (ator && meu.id === ator.id && !preparando))}
          />
        )}

        {/* Painel da carta em jogo: o passo a passo, ao lado do campo (o alvo se escolhe clicando na carta) */}
        {aba && agindo && !verRelatorio && (
          <div
            className={estilo.bandeja}
            data-tom={carta.tom}
            data-puxado={alturaPainel ? true : undefined}
            role="dialog"
            aria-label={`${rotuloAcao} com ${ator.ver.nome}`}
            style={alturaPainel ? { '--altura-painel': `${alturaPainel}px` } : undefined}
          >
            {/* Celular: arrastar a alça muda a altura do painel (o campo fica com o resto) */}
            <Puxador alvo={centroRef} onMudar={setAlturaPainel} />
            <header>
              <span className={estilo.bandejaIcone} aria-hidden="true">
                {carta.arma ? <IconeArma id={carta.arma} className={estilo.bandejaArma} /> : carta.icone}
              </span>
              <div>
                <small>{carta.tipo} · {ator.ver.nome}</small>
                <b>{rotuloAcao}</b>
              </div>
              <button type="button" onClick={fecharAcao} aria-label="Recolher carta">✕</button>
            </header>
            <i className={estilo.bandejaDivisor} aria-hidden="true" />
            {mira && <p className={estilo.bandejaDica}>{mira === 'varios' ? 'Clique nas cartas dos alvos no campo.' : 'Clique na carta do alvo no campo.'}</p>}
            <PainelAcao
              key={`${ator.id}-${carta.id}`}
              aba={aba}
              escolha={carta.escolha}
              itemUid={carta.item}
              pedidoReacao={dados.pedidoReacao}
              emboscada={emboscada}
              pedidoResistencia={dados.pedidoResistencia}
              ator={ator}
              mestre={mestre}
              fisico={meusDadosFisicos}
              noCampo={noCampo}
              // Jogadores não miram em quem está oculto
              participantes={mestre ? vistos : visiveis}
              fichas={fichas}
              livro={livro}
              rodada={dados.rodada || 1}
              vez={dados.vez}
              alvoIds={alvoIds}
              setAlvoIds={setAlvoIds}
              aplicar={aplicarDaCarta}
              mudarRecursos={mudarRecursos}
              onMudarFicha={onMudarFicha}
              onFechar={fecharAcao}
            />
          </div>
        )}
      </div>

      {/* 3 · Embaixo: a barra do turno */}
      {!encerrado && (
        <Hud
          ator={ator}
          daVez={daVez}
          mestre={mestre}
          preparando={preparando}
          cartas={cartas}
          soVer={soVer}
          caido={atorCaido}
          cartaId={carta?.id}
          economia={dados.economia}
          turnoEsgotado={turnoEsgotado}
          travaEconomia={!mestre}
          lembretes={lembretes}
          onCarta={jogarCarta}
          onEconomia={alternarEconomia}
          // O jogador só passa a vez do próprio agente (o mestre pode passar qualquer uma)
          onFinalizar={mestre || (daVez && podeControlar(daVez)) ? finalizarTurno : null}
          onVoltarTurno={() => { fecharAcao(); setAtorId(null); passar(-1); }}
          onVoltarParaVez={() => agirCom(daVez)}
          onAvancarContagem={(rid) => avancarContagem(ator, rid)}
          podeRolarAmeacas={participantes.some((p) => p.iniciativa == null)}
          onRolarAmeacas={rolarQuemFalta}
          onOrdenar={() => salvar({ ...dados, participantes: ordenarPorIniciativa(participantes) })}
          onComecar={() => iniciar()}
          podeComecar={participantes.length > 0}
        />
      )}

      {/* O registro da missão, numa gaveta */}
      {pendentes.length > 0 && (
        <div className={estilo.julgamento} role="group" aria-label="Tentativas aguardando você">
          {pendentes.map((e) => (
            <div key={e.id}>
              <span><b>{e.dados.quem}</b> {e.dados.acao} <small>({e.dados.pericia})</small></span>
              <button type="button" onClick={() => julgar(e.id, true)}>Funcionou</button>
              <button type="button" onClick={() => julgar(e.id, false)}>Falhou</button>
            </div>
          ))}
        </div>
      )}

      <LogCombate
        log={log}
        aberto={logAberto}
        onFechar={() => setLogAberto(false)}
        meu={meu ? { id: meu.id, nome: meu.ver.nome } : null}
      />

      {/* Abertura (jogadores): um d20 por participante à vista, na ordem do turno */}
      {verDadosIniciativa && (
        <RolagemIniciativa key={dadosIniciativa.chave} participantes={visiveis} onFim={fimDosDados} />
      )}

      {/* Todas as ameaças caíram (ou todos os agentes): o mestre tem o botão para encerrar à mão */}
      {mestre && andamento && !encerrando && !carimbo && (desfechoId || ameacasDerrotadas(vistos)) && (
        <button type="button" className={estilo.encerrarAgora} onClick={() => setEncerrando(true)}>
          {desfecho?.derrota ? 'Todos caíram · Encerrar combate' : 'Ameaças derrotadas · Encerrar combate'}
        </button>
      )}

      {/* Carimbo de vitória (verde) ou de derrota (vermelho, com a lista de quem caiu e como) */}
      {carimbo && (
        <div
          key={carimbo.id}
          className={`${estilo.vitoria} ${carimbo.derrota ? estilo.derrota : ''}`}
          onAnimationEnd={(e) => e.target === e.currentTarget && setCarimboVisto(carimbo.id)}
          role="status"
        >
          <span>{carimbo.palavra}</span>
          <small>{carimbo.derrota ? 'Todos os agentes caíram' : 'Todas as ameaças caíram'}</small>
          {carimbo.derrota && carimbo.caidos?.length > 0 && (
            <ul className={estilo.caidos}>
              {carimbo.caidos.map((c, i) => (
                <li key={c.id} style={{ '--i': i }}>
                  <b>{c.nome}</b> {textoDaQueda(c, mestre)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Faixa de turno cruzando a tela */}
      {anuncio && (
        <div key={anuncio.chave} className={estilo.anuncio} data-lado={anuncio.lado} onAnimationEnd={(e) => e.target === e.currentTarget && setAnuncio(null)} aria-live="polite">
          {anuncio.titulo && <b>{anuncio.titulo}</b>}
          {anuncio.nome && <span>Vez de {anuncio.nome}</span>}
        </div>
      )}

      <Modal aberto={encerrando} onFechar={() => setEncerrando(false)} largura="520px" sobretitulo={combate.nome} titulo="Encerrar combate">
        {encerrando && <CaixaEncerrar vistos={vistos} onEncerrar={encerrar} onCancelar={() => setEncerrando(false)} />}
      </Modal>

      {queda > 0 && <div key={queda} className={estilo.pulsoQueda} aria-hidden="true" />}

      {escolhendoFundo && mestre && (
        <EscolherFundoDoCombate
          combateId={combate.id}
          fundo={dados.fundo}
          onEscolher={(fundo) => aplicar({ mudarDados: (d) => ({ ...d, fundo }) })}
          onFechar={() => setEscolhendoFundo(false)}
        />
      )}

      {/* Um jogador pediu a resistência de ameaças: o mestre rola (ou digita) */}
      {mestre && andamento && dados.pedidoResistencia && (
        <PedidoDeResistencia
          key={dados.pedidoResistencia.id}
          fisico={meusDadosFisicos}
          noCampo={noCampo}
          pedido={dados.pedidoResistencia}
          participantes={vistos}
          fichas={fichas}
          livro={livro}
          onResponder={responderResistencia}
          onDescartar={() => aplicar({ mudarDados: semPedido(dados.pedidoResistencia.id) })}
        />
      )}

      {reagirAqui && (
        <PedidoDeReacao
          key={pedido.id}
          pedido={pedido}
          atacante={autorDoPedido && !autorDoPedido.oculto ? autorDoPedido.ver.nome : 'Algo'}
          alvo={alvoDoPedido.ver.nome}
          onResponder={responderReacao}
        />
      )}

      {/* Começar! com jogador que rola no físico e ainda não digitou a iniciativa */}
      <Modal aberto={esperandoFisicos && preparando} onFechar={() => setEsperandoFisicos(false)} largura="460px" sobretitulo="Dados físicos" titulo="Iniciativa pendente">
        {esperandoFisicos && (
          <div className={estilo.pendentes}>
            {faltamFisicos.length ? (
              <>
                <p>Ainda não rolaram a iniciativa:</p>
                <ul>{faltamFisicos.map((p) => <li key={p.id}>⌛ {p.ver.nome} <small>{p.ver.formula}</small></li>)}</ul>
                <p className={estilo.pendentesDica}>Você também pode digitar o valor no campo INI da carta.</p>
              </>
            ) : <p>✓ Todos rolaram. Pode começar.</p>}
            <div className={estilo.pendentesBotoes}>
              <button type="button" onClick={() => setEsperandoFisicos(false)}>Esperar</button>
              {faltamFisicos.length ? (
                <button type="button" className={estilo.pendentesPrimario} onClick={rolarFisicosEComecar}>Rolar no virtual por {faltamFisicos.length > 1 ? 'eles' : 'ele'} e começar</button>
              ) : (
                <button type="button" className={estilo.pendentesPrimario} onClick={() => { setEsperandoFisicos(false); iniciar(); }}>Começar!</button>
              )}
            </div>
          </div>
        )}
      </Modal>

      <Modal aberto={adicionando} onFechar={() => setAdicionando(false)} largura="720px" titulo="Participantes" classeCaixa={styles.caixa}>
        {adicionando && (
          <AdicionarParticipantes
            fichas={Object.values(fichas)}
            participantes={participantes}
            onAdicionar={adicionar}
            onCancelar={() => setAdicionando(false)}
          />
        )}
      </Modal>
    </section>
  );
}

/**
 * A lista da derrota: cada agente, como caiu e o último que o feriu (pelo registro).
 * porOculto: quem feriu estava oculto (os jogadores leem "algo que ninguém viu").
 */
function quemCaiuEComo(vistos, historico) {
  return vistos.filter((p) => p.lado === 'agentes' && !p.ver.perdida).map((p) => {
    const como = comoCaiu(p);
    const rid = como === 'enlouqueceu' ? 'san' : 'pv';
    // O último golpe com autor (o dano à mão na ficha rápida não tem autor)
    const golpe = [...historico].reverse()
      .find((e) => e.tipo === 'dano' && e.dados?.alvo === p.id && e.dados.rid === rid && e.dados.autor);
    const autor = golpe?.dados?.autor ? vistos.find((x) => x.id === golpe.dados.autor) : null;
    return {
      id: p.id,
      nome: p.ver.nome,
      como,
      por: autor?.ver.nome ?? null,
      porOculto: Boolean(autor?.oculto),
    };
  });
}

// Fora de combate: não age (a vez dele só passa)
const foraDeCombate = (p) => (p.lado === 'ameacas' ? estaCaido(p) : comoCaiu(p) !== null);

const estaCaido = (p) => {
  const pv = p.ver.recursos.find((r) => r.id === 'pv');
  return (pv?.maximo ?? 0) > 0 && pv.atual === 0;
};
