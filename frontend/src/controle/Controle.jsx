import { useEffect, useRef, useState } from 'react';
import styles from './Controle.module.scss';

/*
 * Controle de videogame no site (ex.: Switch com Android + Chrome), pela Gamepad API do navegador.
 * - Direcional ou analógico: o contorno pula para o botão/campo mais perto naquela direção
 * - A: aperta (num campo de texto, abre o teclado) · B: fecha a janela aberta, sai do campo ou volta
 * - L / R: aba anterior / seguinte do menu da campanha
 * - X / Y: atalhos da tela (no combate: X o botão principal do painel, que rola os dados; Y a minha ficha)
 *   Qualquer elemento com data-atalho="x" ou "y" vira o alvo do botão.
 * - +: mostra a ajuda · −: troca A/B (cada sistema numera os botões de um jeito)
 * Só liga quando um controle aparece; sem controle, nada disso roda.
 */

// Números dos botões no mapa "standard" da Gamepad API
const DIRECIONAL = { cima: 12, baixo: 13, esquerda: 14, direita: 15 };
const L = 4;
const R = 5;
const MENOS = 8;
const MAIS = 9;
// Nintendo pela posição (A à direita, B embaixo) ou pelo nome (A embaixo, como o Android costuma mandar)
const LAYOUTS = {
  nintendo: { a: 1, b: 0, x: 3, y: 2 },
  nome: { a: 0, b: 1, x: 2, y: 3 },
};
const CHAVE_LAYOUT = 'hubrpg:controle-layout';
const ZONA_MORTA = 0.5;
const PRIMEIRA_REPETICAO = 380;
const REPETICAO = 120;

const FOCAVEIS = [
  'a[href]', 'button:not([disabled])', 'input:not([disabled]):not([type="hidden"])', 'select:not([disabled])',
  'textarea:not([disabled])', '[tabindex]:not([tabindex="-1"])', '[role="button"]', '[role="option"]', 'summary',
  'label:has(> input[type="file"])',
].join(',');
const DE_DIGITAR = /^(text|search|email|password|number|tel|url|)$/;

const ehDeDigitar = (el) => el && (el.tagName === 'TEXTAREA' || el.isContentEditable
  || (el.tagName === 'INPUT' && DE_DIGITAR.test(el.type)));

// Gavetas que abrem por cima da tela (registro, minha ficha)
const GAVETA_ABERTA = 'aside[data-aberto], aside[data-aberta]';

// O contorno anda só dentro do que está por cima: a janela aberta, senão a gaveta aberta, senão a página
function escopo() {
  const abertas = [...document.querySelectorAll('dialog[open]')];
  return abertas[abertas.length - 1] ?? document.querySelector(GAVETA_ABERTA) ?? document.body;
}

function visivel(el) {
  if (el.closest('[aria-hidden="true"], [inert]')) return false;
  const r = el.getBoundingClientRect();
  if (r.width < 2 || r.height < 2) return false;   // fora da tela numa área que rola ainda vale (ela rola até ele)
  const s = getComputedStyle(el);
  return s.visibility !== 'hidden' && s.opacity !== '0' && s.pointerEvents !== 'none';
}

const candidatos = () => [...escopo().querySelectorAll(FOCAVEIS)]
  .filter((el) => !(el.tagName === 'INPUT' && el.type === 'file'))   // o rótulo da foto é que conta
  .filter(visivel);

const centro = (r) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

// O mais perto na direção: primeiro só os que estão "na frente" (num cone de ~55°);
// se não houver nenhum, qualquer um para aquele lado
function proximo(atual, direcao, lista) {
  return melhorNaDirecao(atual, direcao, lista, true) ?? melhorNaDirecao(atual, direcao, lista, false);
}

// Anda no eixo da direção e penaliza o desvio para o lado
function melhorNaDirecao(atual, direcao, lista, soNaFrente) {
  const a = atual.getBoundingClientRect();
  const c = centro(a);
  let melhor = null;
  let nota = Infinity;
  for (const el of lista) {
    if (el === atual || el.contains(atual) || atual.contains(el)) continue;
    const r = el.getBoundingClientRect();
    const p = centro(r);
    const dx = p.x - c.x;
    const dy = p.y - c.y;
    let frente;
    let lado;
    if (direcao === 'direita') { frente = r.left - a.right + a.width / 2; lado = Math.abs(dy); if (dx <= 2) continue; }
    else if (direcao === 'esquerda') { frente = a.left - r.right + a.width / 2; lado = Math.abs(dy); if (dx >= -2) continue; }
    else if (direcao === 'baixo') { frente = r.top - a.bottom + a.height / 2; lado = Math.abs(dx); if (dy <= 2) continue; }
    else { frente = a.top - r.bottom + a.height / 2; lado = Math.abs(dx); if (dy >= -2) continue; }
    const eixo = direcao === 'direita' || direcao === 'esquerda' ? Math.abs(dx) : Math.abs(dy);
    if (soNaFrente) {
      if (lado > eixo * 1.4) continue;
      // O centro do outro precisa passar da borda do atual (senão um vizinho colado "por cima" ganha)
      const passou = { direita: p.x > a.right - 4, esquerda: p.x < a.left + 4, baixo: p.y > a.bottom - 4, cima: p.y < a.top + 4 }[direcao];
      if (!passou) continue;
    }
    const n = Math.max(0, frente) + lado * 2.2;
    if (n < nota) { nota = n; melhor = el; }
  }
  return melhor;
}

export default function Controle() {
  const [conectado, setConectado] = useState(false);
  const [aviso, setAviso] = useState(null);       // texto curto que some sozinho
  const [ajuda, setAjuda] = useState(false);
  const [layout, setLayout] = useState(() => localStorage.getItem(CHAVE_LAYOUT) ?? 'nintendo');
  const foco = useRef(null);
  const estado = useRef({ apertados: new Set(), direcao: null, desde: 0, ultima: 0 });
  const layoutRef = useRef(layout);
  layoutRef.current = layout;

  // Aparece/some um controle
  useEffect(() => {
    const ver = () => setConectado([...(navigator.getGamepads?.() ?? [])].some(Boolean));
    const ligou = () => { ver(); setAviso('Controle conectado · A confirma · B volta · + ajuda'); };
    window.addEventListener('gamepadconnected', ligou);
    window.addEventListener('gamepaddisconnected', ver);
    ver();
    return () => {
      window.removeEventListener('gamepadconnected', ligou);
      window.removeEventListener('gamepaddisconnected', ver);
    };
  }, []);

  useEffect(() => {
    if (!aviso) return undefined;
    const t = setTimeout(() => setAviso(null), 3500);
    return () => clearTimeout(t);
  }, [aviso]);

  // O contorno some quando a pessoa usa o toque ou o mouse (e volta no próximo toque do controle)
  useEffect(() => {
    if (!conectado) return undefined;
    document.documentElement.dataset.controle = '';
    const tirar = () => marcar(null);
    window.addEventListener('pointerdown', tirar, true);
    return () => {
      window.removeEventListener('pointerdown', tirar, true);
      delete document.documentElement.dataset.controle;
      marcar(null);
    };
  }, [conectado]);

  function marcar(el) {
    foco.current?.removeAttribute('data-controle-foco');
    foco.current = el;
    if (!el) return;
    el.setAttribute('data-controle-foco', '');
    el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    if (!ehDeDigitar(el)) el.focus({ preventScroll: true });   // campo de texto só ao apertar A (senão o teclado abre)
  }

  function andar(direcao) {
    const lista = candidatos();
    if (!lista.length) return;
    const atual = foco.current?.isConnected && lista.includes(foco.current) ? foco.current : null;
    if (!atual) {
      // Começa pelo que já tem o foco ou pelo primeiro de cima para baixo
      const ativo = lista.find((el) => el === document.activeElement);
      marcar(ativo ?? lista.sort((p, q) => p.getBoundingClientRect().top - q.getBoundingClientRect().top)[0]);
      return;
    }
    const alvo = proximo(atual, direcao, lista);
    if (alvo) marcar(alvo);
  }

  function confirmar() {
    const el = foco.current?.isConnected ? foco.current : null;
    if (!el) return andar('baixo');
    if (ehDeDigitar(el)) { el.focus(); return undefined; }
    if (el.tagName === 'SELECT') { el.focus(); el.showPicker?.(); return undefined; }
    el.click();
    return undefined;
  }

  function voltar() {
    if (ajuda) return setAjuda(false);
    const ativo = document.activeElement;
    if (ehDeDigitar(ativo)) { ativo.blur(); return marcar(ativo); }
    const janelas = [...document.querySelectorAll('dialog[open]')];
    const janela = janelas[janelas.length - 1];
    if (janela) {
      if (janela.requestClose) janela.requestClose();
      else if (janela.dispatchEvent(new Event('cancel', { cancelable: true }))) janela.close();
      return marcar(null);
    }
    // Gaveta aberta (registro, minha ficha): elas fecham com Esc
    // Gaveta aberta: aperta o "Fechar" dela (um Esc de mentira também voltaria ao menu da campanha)
    const gaveta = document.querySelector(GAVETA_ABERTA);
    const fechar = gaveta?.querySelector('button[aria-label^="Fechar"]');
    if (fechar) {
      fechar.click();
      return marcar(null);
    }
    window.history.back();
    return marcar(null);
  }

  function trocarAba(passo) {
    const links = [...document.querySelectorAll('nav a[href]')].filter(visivel);
    if (!links.length) return;
    const i = links.findIndex((a) => a.getAttribute('aria-current') === 'page');
    const alvo = links[(Math.max(i, 0) + passo + links.length) % links.length];
    alvo.click();
    marcar(null);
  }

  function atalho(qual) {
    const achar = (onde) => [...onde.querySelectorAll(`[data-atalho="${qual}"]`)].find((x) => visivel(x) && !x.disabled);
    // Primeiro no que está por cima; com uma gaveta aberta, o botão dela (fora) também vale
    const el = achar(escopo()) ?? (document.querySelector('dialog[open]') ? null : achar(document.body));
    if (el) { marcar(el); el.click(); }
  }

  // Lê o controle a cada quadro enquanto houver um conectado
  useEffect(() => {
    if (!conectado) return undefined;
    let quadro;
    const s = estado.current;

    function ler() {
      quadro = requestAnimationFrame(ler);
      const pad = [...(navigator.getGamepads?.() ?? [])].find(Boolean);
      if (!pad) return;
      const apertado = (i) => Boolean(pad.buttons[i]?.pressed);
      const lay = LAYOUTS[layoutRef.current] ?? LAYOUTS.nintendo;

      // Botões: age só na hora em que desce (segurar não repete)
      const agora = new Set();
      [lay.a, lay.b, lay.x, lay.y, L, R, MENOS, MAIS].forEach((i) => apertado(i) && agora.add(i));
      for (const i of agora) {
        if (s.apertados.has(i)) continue;
        if (i === lay.a) confirmar();
        else if (i === lay.b) voltar();
        else if (i === lay.x) atalho('x');
        else if (i === lay.y) atalho('y');
        else if (i === L) trocarAba(-1);
        else if (i === R) trocarAba(1);
        else if (i === MAIS) setAjuda((v) => !v);
        else if (i === MENOS) {
          const novo = layoutRef.current === 'nintendo' ? 'nome' : 'nintendo';
          localStorage.setItem(CHAVE_LAYOUT, novo);
          setLayout(novo);
          setAviso(novo === 'nintendo' ? 'A à direita, B embaixo' : 'A embaixo, B à direita');
        }
      }
      s.apertados = agora;

      // Direção: direcional ou analógico esquerdo; segurar repete
      const [ax = 0, ay = 0] = pad.axes;
      let direcao = null;
      if (apertado(DIRECIONAL.cima) || ay < -ZONA_MORTA) direcao = 'cima';
      else if (apertado(DIRECIONAL.baixo) || ay > ZONA_MORTA) direcao = 'baixo';
      else if (apertado(DIRECIONAL.esquerda) || ax < -ZONA_MORTA) direcao = 'esquerda';
      else if (apertado(DIRECIONAL.direita) || ax > ZONA_MORTA) direcao = 'direita';

      const t = performance.now();
      if (!direcao) { s.direcao = null; return; }
      if (direcao !== s.direcao) {
        s.direcao = direcao;
        s.desde = t;
        s.ultima = t;
        andar(direcao);
      } else if (t - s.desde > PRIMEIRA_REPETICAO && t - s.ultima > REPETICAO) {
        s.ultima = t;
        andar(direcao);
      }
    }
    quadro = requestAnimationFrame(ler);
    return () => cancelAnimationFrame(quadro);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- as ações leem o DOM na hora
  }, [conectado, ajuda]);

  if (!conectado) return null;
  return (
    <>
      {aviso && <div className={styles.aviso} role="status">{aviso}</div>}
      {ajuda && (
        <div className={styles.ajuda} role="dialog" aria-label="Botões do controle">
          <h2>Controle</h2>
          <dl>
            <dt>Direcional / analógico</dt><dd>anda entre os botões</dd>
            <dt>A</dt><dd>aperta · num campo, abre o teclado</dd>
            <dt>B</dt><dd>fecha a janela, sai do campo ou volta</dd>
            <dt>L / R</dt><dd>aba anterior / seguinte do menu</dd>
            <dt>X</dt><dd>no combate: o botão principal (rolar)</dd>
            <dt>Y</dt><dd>no combate: minha ficha</dd>
            <dt>−</dt><dd>troca A e B ({layout === 'nintendo' ? 'agora: A à direita' : 'agora: A embaixo'})</dd>
            <dt>+</dt><dd>mostra / esconde esta ajuda</dd>
          </dl>
        </div>
      )}
    </>
  );
}
