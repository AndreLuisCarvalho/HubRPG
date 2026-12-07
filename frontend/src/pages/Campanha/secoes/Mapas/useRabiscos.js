import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../../../../services/api';
import { ouvirCampanha } from '../../../../services/tempoReal';

/*
 * Caneta do mestre nos mapas: traços que aparecem na tela de todos e somem sozinhos.
 * Nada fica salvo: o traço vai do mestre para o servidor, que repassa pelo Ably (PUT /rabisco).
 *
 * Traço: { id, cor, esp (fração da largura do mapa), pontos: [[x, y, pressão]] (frações 0–1), fim }
 * Enquanto a caneta está no mapa, o traço inteiro é reenviado (quem recebe troca pelo id),
 * um pedido por vez: o que juntou enquanto um pedido ia vira um só.
 */

const SOME_EM = 6000;          // ms parado (sem traço novo) até os traços sumirem
const SOME_PRESO = 15000;      // ms: traço que nunca recebeu o "fim" (aviso perdido) some também
const ESMAECER = 900;          // ms da animação de sumir (igual ao CSS)
const MAX_PONTOS = 1200;       // traço comprido vira outro (o aviso do Ably tem tamanho máximo)
const INTERVALO = 70;          // ms entre dois envios do mesmo traço

const arredondar = (n) => Math.round(n * 10000) / 10000;
let contador = 0;
const novoId = () => `${Date.now().toString(36)}${(contador += 1).toString(36)}`;

export default function useRabiscos(campanhaId, mapaId, mestre) {
  const [tracos, setTracos] = useState([]);
  const [sumindo, setSumindo] = useState(false);
  const atual = useRef(null);   // traço sendo desenhado agora (só o mestre)
  const fila = useRef([]);      // [{ chave, corpo }] a enviar, em ordem
  const enviando = useRef(false);
  const mapaRef = useRef(mapaId);

  // Trocou de mapa: os rabiscos do outro mapa não vêm junto
  useEffect(() => {
    mapaRef.current = mapaId;
    atual.current = null;
    fila.current = [];
    setTracos([]);
    setSumindo(false);
  }, [mapaId]);

  /* ---------- Enviar (mestre) ---------- */
  const bombear = useCallback(async () => {
    if (enviando.current) return;
    enviando.current = true;
    while (fila.current.length) {
      const { corpo } = fila.current.shift();
      await api.rabisco(campanhaId, corpo).catch(() => {});
      if (corpo.acao === 'traco') await new Promise((r) => { setTimeout(r, INTERVALO); });
    }
    enviando.current = false;
  }, [campanhaId]);

  const enviar = useCallback((corpo, chave = null) => {
    if (!mapaRef.current) return;
    const item = { chave, corpo: { mapaId: mapaRef.current, ...corpo } };
    const i = chave ? fila.current.findIndex((x) => x.chave === chave) : -1;
    if (i >= 0) fila.current[i] = item;
    else fila.current.push(item);
    bombear();
  }, [bombear]);

  const publicarTraco = useCallback((t) => {
    enviar({ acao: 'traco', traco: { ...t, pontos: t.pontos.map(([x, y, p]) => [arredondar(x), arredondar(y), arredondar(p)]) } }, t.id);
  }, [enviar]);

  const trocar = (t) => setTracos((lista) => {
    const i = lista.findIndex((x) => x.id === t.id);
    if (i < 0) return [...lista, t];
    const copia = [...lista];
    copia[i] = t;
    return copia;
  });

  /** Caneta encostou no mapa (ponto em frações do mapa) */
  const comecar = useCallback((ponto, cor, esp) => {
    const t = { id: novoId(), cor, esp, pontos: [ponto], fim: false };
    atual.current = t;
    setSumindo(false);
    trocar(t);
    publicarTraco(t);
  }, [publicarTraco]);

  // Pontos novos do traço (vários de uma vez: a caneta manda mais pontos que quadros na tela)
  const continuar = useCallback((pontos) => {
    let t = atual.current;
    if (!t || !pontos.length) return;
    // Muito comprido: fecha este e segue num novo, a partir do último ponto
    if (t.pontos.length >= MAX_PONTOS) {
      const fechado = { ...t, fim: true };
      trocar(fechado);
      publicarTraco(fechado);
      t = { id: novoId(), cor: t.cor, esp: t.esp, pontos: [t.pontos.at(-1)], fim: false };
    }
    t = { ...t, pontos: [...t.pontos, ...pontos] };
    atual.current = t;
    trocar(t);
    publicarTraco(t);
  }, [publicarTraco]);

  // A caneta subiu. Devolve o traço (quem chamou pode desistir dele, ex.: virou pinça)
  const terminar = useCallback(() => {
    const t = atual.current;
    if (!t) return null;
    atual.current = null;
    const fechado = { ...t, fim: true };
    trocar(fechado);
    publicarTraco(fechado);
    return fechado;
  }, [publicarTraco]);

  const apagar = useCallback((id) => {
    setTracos((lista) => lista.filter((x) => x.id !== id));
    fila.current = fila.current.filter((x) => x.chave !== id);
    enviar({ acao: 'apagar', alvo: id });
  }, [enviar]);

  // Desfazer: tira o último traço (o mais novo)
  const desfazer = useCallback(() => {
    const ultimo = tracos.at(-1);
    if (ultimo) apagar(ultimo.id);
  }, [tracos, apagar]);

  const limpar = useCallback(() => {
    atual.current = null;
    setTracos([]);
    fila.current = [];
    enviar({ acao: 'limpar' });
  }, [enviar]);

  /* ---------- Receber (todos menos a própria aba) ---------- */
  useEffect(() => {
    if (!campanhaId) return undefined;
    return ouvirCampanha(campanhaId, (evento) => {
      if (evento.tabela !== 'rabisco' || evento.id !== mapaRef.current) return;
      if (evento.acao === 'traco' && evento.traco) {
        setSumindo(false);
        trocar(evento.traco);
      }
      if (evento.acao === 'apagar') setTracos((lista) => lista.filter((x) => x.id !== evento.alvo));
      if (evento.acao === 'limpar') setTracos([]);
    });
  }, [campanhaId]);

  /* ---------- Sumir sozinho ---------- */
  // Cada mudança reinicia o relógio: parado por SOME_EM (com todos os traços terminados), esmaecem e somem
  useEffect(() => {
    if (!tracos.length) return undefined;
    const desenhando = tracos.some((t) => !t.fim);
    const relogio = setTimeout(() => setSumindo(true), desenhando ? SOME_PRESO : SOME_EM);
    return () => clearTimeout(relogio);
  }, [tracos]);

  useEffect(() => {
    if (!sumindo) return undefined;
    const relogio = setTimeout(() => {
      atual.current = null;
      setTracos([]);
      setSumindo(false);
    }, ESMAECER);
    return () => clearTimeout(relogio);
  }, [sumindo]);

  return { tracos, sumindo, podeDesenhar: mestre, comecar, continuar, terminar, apagar, desfazer, limpar };
}
