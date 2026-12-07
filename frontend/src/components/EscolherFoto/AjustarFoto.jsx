import { useEffect, useRef, useState } from 'react';
import Modal from '../Modal/Modal';
import styles from './AjustarFoto.module.scss';

const JANELA = 260;   // lado do círculo de enquadramento, em px
const SAIDA = 320;    // lado da foto salva (como reduzirImagem)
const ZOOM_MIN = 0.4; // afastar: a foto inteira cabe no círculo, com fundo escuro em volta
const ZOOM_MAX = 5;
const SOBRA = 30;     // quanto da foto fica sempre dentro do círculo ao arrastar (px)

/**
 * Enquadrar a foto no círculo: arrastar move para qualquer lado; a barra, a rodinha do mouse
 * ou os botões − / + aproximam e afastam. "fonte" é um data URL ou o link de uma foto já salva.
 * onSalvar recebe o recorte quadrado em JPEG.
 */
export default function AjustarFoto({ fonte, onSalvar, onFechar }) {
  const [img, setImg] = useState(null);           // { el, w, h, src }
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // centro da foto em relação ao centro do círculo
  const [erro, setErro] = useState('');
  const arrasto = useRef(null);

  // Foto já salva (link da API, às vezes em outro endereço): baixa antes, para o recorte não ser barrado
  useEffect(() => {
    let cancelado = false;
    let urlLocal = null;
    (async () => {
      try {
        let src = fonte;
        if (!fonte.startsWith('data:')) {
          const blob = await fetch(fonte).then((r) => (r.ok ? r.blob() : Promise.reject(new Error())));
          urlLocal = URL.createObjectURL(blob);
          src = urlLocal;
        }
        const el = new Image();
        el.onload = () => !cancelado && setImg({ el, w: el.naturalWidth, h: el.naturalHeight, src });
        el.onerror = () => !cancelado && setErro('Não foi possível abrir essa imagem');
        el.src = src;
      } catch {
        if (!cancelado) setErro('Não foi possível abrir essa imagem');
      }
    })();
    return () => {
      cancelado = true;
      if (urlLocal) URL.revokeObjectURL(urlLocal);
    };
  }, [fonte]);

  // Zoom 1: a foto cobre o círculo (o lado menor encosta na borda)
  const escalaDe = (z) => (img ? (JANELA / Math.min(img.w, img.h)) * z : 1);
  const escala = escalaDe(zoom);

  // Arrasta para qualquer lado; só não deixa a foto sair inteira do círculo
  function prender({ x, y }, s = escala) {
    if (!img) return { x, y };
    const limiteX = Math.max(0, (img.w * s + JANELA) / 2 - SOBRA);
    const limiteY = Math.max(0, (img.h * s + JANELA) / 2 - SOBRA);
    return { x: Math.min(limiteX, Math.max(-limiteX, x)), y: Math.min(limiteY, Math.max(-limiteY, y)) };
  }

  function mudarZoom(novo) {
    const z = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, novo));
    setZoom(z);
    // O ponto do centro do círculo continua no centro (aproxima "onde você está olhando")
    setPos((p) => prender({ x: (p.x * z) / zoom, y: (p.y * z) / zoom }, escalaDe(z)));
  }

  function comecar(e) {
    e.currentTarget.setPointerCapture(e.pointerId);
    arrasto.current = { x: e.clientX, y: e.clientY, inicio: pos };
  }
  function mover(e) {
    const a = arrasto.current;
    if (!a) return;
    setPos(prender({ x: a.inicio.x + e.clientX - a.x, y: a.inicio.y + e.clientY - a.y }));
  }
  const soltar = () => { arrasto.current = null; };

  // Setas do teclado também movem (Shift: passo maior)
  function tecla(e) {
    const passo = e.shiftKey ? 20 : 5;
    const d = { ArrowLeft: [-passo, 0], ArrowRight: [passo, 0], ArrowUp: [0, -passo], ArrowDown: [0, passo] }[e.key];
    if (!d) return;
    e.preventDefault();
    setPos((p) => prender({ x: p.x + d[0], y: p.y + d[1] }));
  }

  // Onde a foto está desenhada dentro do círculo
  const largura = img ? img.w * escala : 0;
  const altura = img ? img.h * escala : 0;
  const esquerda = JANELA / 2 - largura / 2 + pos.x;
  const topo = JANELA / 2 - altura / 2 + pos.y;

  function salvar() {
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = SAIDA;
    canvas.height = SAIDA;
    const ctx = canvas.getContext('2d');
    const k = SAIDA / JANELA;
    ctx.fillStyle = '#0d0e10';   // afastada, o que sobra em volta fica escuro (como no círculo)
    ctx.fillRect(0, 0, SAIDA, SAIDA);
    ctx.drawImage(img.el, esquerda * k, topo * k, largura * k, altura * k);
    try {
      onSalvar(canvas.toDataURL('image/jpeg', 0.85));
    } catch {
      setErro('Não foi possível ajustar essa imagem');
    }
  }

  return (
    <Modal aberto onFechar={onFechar} titulo="Ajustar foto" largura="340px">
      <div className={styles.ajuste}>
        <div
          className={styles.janela}
          style={{ '--janela': `${JANELA}px` }}
          tabIndex={0}
          aria-label="Área de enquadramento: arraste ou use as setas"
          onPointerDown={comecar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
          onKeyDown={tecla}
          onWheel={(e) => mudarZoom(zoom * (e.deltaY > 0 ? 0.92 : 1.08))}
        >
          {img && (
            <img
              src={img.src}
              alt=""
              draggable={false}
              style={{ width: largura, height: altura, left: esquerda, top: topo }}
            />
          )}
        </div>
        <p className={styles.dica}>Arraste para qualquer lado · role ou use a barra para o zoom</p>
        <div className={styles.zoom}>
          <button type="button" onClick={() => mudarZoom(zoom / 1.2)} aria-label="Afastar">−</button>
          <input
            type="range"
            min={ZOOM_MIN}
            max={ZOOM_MAX}
            step="0.01"
            value={zoom}
            onChange={(e) => mudarZoom(Number(e.target.value))}
            aria-label="Zoom"
          />
          <button type="button" onClick={() => mudarZoom(zoom * 1.2)} aria-label="Aproximar">+</button>
          <button type="button" className={styles.centralizar} onClick={() => { setZoom(1); setPos({ x: 0, y: 0 }); }}>Centralizar</button>
        </div>
        {erro && <p className="erro">{erro}</p>}
        <div className={styles.botoes}>
          <button type="button" className={styles.cancelar} onClick={onFechar}>Cancelar</button>
          <button type="button" className={styles.salvar} onClick={salvar} disabled={!img}>Salvar</button>
        </div>
      </div>
    </Modal>
  );
}
