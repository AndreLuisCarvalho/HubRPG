import { useEffect, useRef, useState } from 'react';
import { ORIGEM } from '../../../../services/api';
import { novoId } from './regrasCombate';

/*
 * Presença no campo: o que uma tela rola aparece nas outras (cerca de 1 s depois).
 * Quem rola grava no combate "campo" = { id, origem, autor, nome, marcas, esperando, em }:
 *  - marcas: o que está em cima de cada carta (dados, total, carimbo, texto), sem o teclado;
 *  - esperando: a carta cujo teste ainda está sendo tocado nos dados físicos (os outros veem "Aguarde…").
 * O tempo real avisa as outras telas, que buscam o combate e desenham as marcas (com a animação).
 * Jogadores nunca veem números de ameaças (só o carimbo) nem o que vem de quem está oculto.
 */

const JUNTAR = 200;          // mudanças seguidas viram uma gravação só
const VALIDADE = 15000;      // ao abrir/recarregar, um campo mais velho que isso não aparece
const SOME = 5000;           // as marcas de fora somem sozinhas (como as daqui)
const SOME_ESPERANDO = 120000;

// O que vai para as outras telas: as marcas sem o pedido dos dados físicos (o teclado é só daqui)
function paraEnviar(resolucoes) {
  const marcas = {};
  let esperando = null;
  for (const [id, { pedido, ...r }] of Object.entries(resolucoes)) {
    if (pedido) esperando = id;
    if (r.teste || r.dano || r.carimbo || r.texto) marcas[id] = r;
  }
  return { marcas, esperando };
}

// O que esta tela pode ver do campo que chegou
function paraEstaTela(campo, mestre, participantes) {
  const achar = (id) => participantes.find((p) => p.id === id);
  const autor = achar(campo.autor);
  if (!mestre && autor?.oculto) return {};
  const ve = (carta) => carta && (mestre || !carta.oculto);
  const marcas = {};
  for (const [id, r] of Object.entries(campo.marcas ?? {})) {
    const carta = achar(id);
    if (!ve(carta)) continue;
    // Teste de ameaça (ou feito por uma): para os jogadores, só o carimbo
    const segredo = !mestre && (carta.lado === 'ameacas' || autor?.lado === 'ameacas');
    marcas[id] = segredo ? { ...r, segredo: true, texto: carta.lado === 'ameacas' ? null : r.texto } : r;
  }
  const carta = achar(campo.esperando);
  if (ve(carta)) marcas[carta.id] = { ...(marcas[carta.id] ?? { chave: campo.id }), aguardando: campo.nome };
  return marcas;
}

/**
 * resolucoes: as marcas desta tela; campo: o que está gravado no combate; publicar(campo): grava;
 * quem: { id, nome } de quem rola nesta tela. Devolve as marcas que vieram das outras telas.
 */
export function usePresencaNoCampo({ resolucoes, campo, publicar, quem, mestre, participantes }) {
  const atual = useRef({ publicar, quem, mestre, participantes });
  atual.current = { publicar, quem, mestre, participantes };

  // Enviar: cada mudança daqui (juntando as seguidas)
  const enviado = useRef(JSON.stringify({ marcas: {}, esperando: null }));
  useEffect(() => {
    const { marcas, esperando } = paraEnviar(resolucoes);
    const texto = JSON.stringify({ marcas, esperando });
    if (texto === enviado.current) return undefined;
    // Sumiu tudo sozinho (o tempo passou): as outras telas também apagam sozinhas. Só avisa se
    // alguém lá ainda via o "Aguarde…" (desistiu dos dados físicos)
    const vazio = !Object.keys(marcas).length && !esperando;
    if (vazio && !JSON.parse(enviado.current).esperando) {
      enviado.current = texto;
      return undefined;
    }
    const t = setTimeout(() => {
      enviado.current = texto;
      const { quem: q } = atual.current;
      atual.current.publicar({ id: novoId(), origem: ORIGEM, autor: q.id, nome: q.nome, marcas, esperando, em: Date.now() });
    }, JUNTAR);
    return () => clearTimeout(t);
  }, [resolucoes]);

  // Receber: um campo novo de outra tela (o que já estava ao abrir não volta)
  const [remotas, setRemotas] = useState({});
  const visto = useRef(campo?.id ?? null);
  useEffect(() => {
    if (!campo || campo.id === visto.current) return;
    visto.current = campo.id;
    if (campo.origem === ORIGEM || Date.now() - (campo.em ?? 0) > VALIDADE) return;
    setRemotas(paraEstaTela(campo, atual.current.mestre, atual.current.participantes));
  }, [campo]);

  // As de fora somem sozinhas (o "Aguarde…" espera mais: a pessoa pode demorar para rolar)
  useEffect(() => {
    const lista = Object.values(remotas);
    if (!lista.length) return undefined;
    const t = setTimeout(() => setRemotas({}), lista.some((r) => r.aguardando) ? SOME_ESPERANDO : SOME);
    return () => clearTimeout(t);
  }, [remotas]);

  return remotas;
}
