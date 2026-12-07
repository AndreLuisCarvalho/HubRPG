import { useEffect, useRef, useState } from 'react';
import Modal from '../Modal/Modal';
import styles from './AjustarFoto.module.scss';

const JANELA = 260;   // lado do círculo de enquadramento, em px
const SAIDA = 320;    // lado da foto salva (como reduzirImagem)
const ZOOM_MAX = 4;

/**
 * Enquadrar a foto no círculo: arrastar move, a barra (ou a rodinha do mouse) aproxima.
 * "fonte" é um data URL ou link da mesma origem. onSalvar recebe o recorte quadrado em JPEG.
 */
export default function AjustarFoto({ fonte, onSalvar, onFechar }) {
  const [img, setImg] = useState(null);           // { el, w, h }
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 }); // centro da foto em relação ao centro do círculo
  const [erro, setErro] = useState('');
  const arrasto = useRef(null);

  useEffect(() => {
    const el = new Image();
    el.onload = () => setImg({ el, w: el.naturalWidth, h: el.naturalHeight });
    el.onerror = () => setErro('Não foi possível abrir essa imagem');
    el.src = fonte;
  }, [fonte]);

  const escala = img ? (JANELA / Math.min(img.w, img.h)) * zoom : 1;

  // A foto sempre cobre o círculo inteiro: não dá para arrastar além da borda
  function prender({ x, y }, s = escala) {
    if (!img) return { x, y };
    const folgaX = Math.max(0, (img.w * s - JANELA) / 2);
    const folgaY = Math.max(0, (img.h * s - JANELA) / 2);
    return { x: Math.min(folgaX, Math.max(-folgaX, x)), y: Math.min(folgaY, Math.max(-folgaY, y)) };
  }

  function mudarZoom(novo) {
    const z = Math.min(ZOOM_MAX, Math.max(1, novo));
    setZoom(z);
    if (img) setPos((p) => prender(p, (JANELA / Math.min(img.w, img.h)) * z));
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

  function salvar() {
    if (!img) return;
    const canvas = document.createElement('canvas');
    canvas.width = SAIDA;
    canvas.height = SAIDA;
    const lado = JANELA / escala;
    const sx = (img.w * escala / 2 - pos.x - JANELA / 2) / escala;
    const sy = (img.h * escala / 2 - pos.y - JANELA / 2) / escala;
    canvas.getContext('2d').drawImage(img.el, sx, sy, lado, lado, 0, 0, SAIDA, SAIDA);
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
          onPointerDown={comecar}
          onPointerMove={mover}
          onPointerUp={soltar}
          onPointerCancel={soltar}
          onWheel={(e) => mudarZoom(zoom - Math.sign(e.deltaY) * 0.15)}
        >
          {img && (
            <img
              src={fonte}
              alt=""
              draggable={false}
              style={{
                width: img.w * escala,
                height: img.h * escala,
                left: JANELA / 2 - (img.w * escala) / 2 + pos.x,
                top: JANELA / 2 - (img.h * escala) / 2 + pos.y,
              }}
            />
          )}
        </div>
        <p className={styles.dica}>Arraste para enquadrar</p>
        <label className={styles.zoom}>
          <span aria-hidden="true">−</span>
          <input
            type="range"
            min="1"
            max={ZOOM_MAX}
            step="0.01"
            value={zoom}
            onChange={(e) => mudarZoom(Number(e.target.value))}
            aria-label="Aproximar"
          />
          <span aria-hidden="true">+</span>
        </label>
        {erro && <p className="erro">{erro}</p>}
        <div className={styles.botoes}>
          <button type="button" className={styles.cancelar} onClick={onFechar}>Cancelar</button>
          <button type="button" className={styles.salvar} onClick={salvar} disabled={!img}>Salvar</button>
        </div>
      </div>
    </Modal>
  );
}
