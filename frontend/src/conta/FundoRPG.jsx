import { useEffect, useRef } from 'react';
import styles from './Login.module.scss';

/*
 * Fundo da tela de login: símbolos em linha fina de vários gêneros de RPG flutuando devagar, cada
 * gênero com a sua cor (fantasia dourada, horror vermelho, ficção científica ciano, paranormal
 * roxo e os dados brancos). Passar o dedo (ou o mouse) empurra
 * os que estão perto, que voltam devagar para o lugar. Desenhado num <canvas>, sem imagens.
 * Com "reduzir movimento" ligado no aparelho, fica parado.
 */

// A cor de cada gênero (suaves, no escuro do site)
const CORES = {
  dados: '#e8e6f0',        // branco
  fantasia: '#d9a441',     // dourado
  horror: '#d2453f',       // vermelho
  scifi: '#3fc6d9',        // ciano
  paranormal: '#a46bff',   // roxo
};

// Desenhos num quadrado de 24×24 (traço, sem preenchimento), com o gênero de cada um
const SIMBOLOS = [
  // Dados: d20 (hexágono com o triângulo de dentro) e d6
  ['dados', 'M12 2 21 7v10l-9 5-9-5V7z M12 2 7.5 15h9z M3 7l4.5 8 M21 7l-4.5 8 M7.5 15 12 22l4.5-7'],
  ['dados', 'M4 7l8-4 8 4v10l-8 4-8-4z M4 7l8 4 8-4 M12 11v10 M8 9.5h.01 M12 6h.01 M16 9.5h.01'],
  // Fantasia: espada, escudo, poção, pergaminho, coroa
  ['fantasia', 'M14.5 3H21v6.5L10 20.5l-3-3z M5 16l3 3 M3.5 20.5l3-3 M6 15l3 3'],
  ['fantasia', 'M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5z M12 6v12 M7 10h10'],
  ['fantasia', 'M9 2h6 M10 2v5L5.5 15a4.5 4.5 0 0 0 4 6.5h5a4.5 4.5 0 0 0 4-6.5L14 7V2 M7 14h10'],
  ['fantasia', 'M6 4h11a2 2 0 0 1 2 2v12a2 2 0 0 0 2 2H8a2 2 0 0 1-2-2V4z M6 4a2 2 0 0 0-2 2v2h2 M9 9h7 M9 13h7'],
  ['fantasia', 'M3 18h18 M3 18 2 7l6 4 4-7 4 7 6-4-1 11'],
  // Horror: olho, tentáculo, caveira, lua
  ['horror', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  ['horror', 'M6 21c0-6 6-6 6-11a4 4 0 0 0-8 0 M12 10c0 5 6 5 6 9a2 2 0 0 1-4 0 M8 13h.01 M14 18h.01'],
  ['horror', 'M12 2a8 8 0 0 0-8 8c0 3 1.5 5 3 6v4h10v-4c1.5-1 3-3 3-6a8 8 0 0 0-8-8z M9 11h.01 M15 11h.01 M10 20v-3 M14 20v-3'],
  ['horror', 'M20 14.5A8.5 8.5 0 1 1 9.5 4a7 7 0 0 0 10.5 10.5z'],
  // Ficção científica: foguete, engrenagem, planeta
  ['scifi', 'M12 2c3 2 5 6 5 11l-2 3H9l-2-3c0-5 2-9 5-11z M12 7a2 2 0 1 0 0 4 2 2 0 0 0 0-4z M9 16l-3 4 M15 16l3 4 M12 16v5'],
  ['scifi', 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2v3 M12 19v3 M2 12h3 M19 12h3 M4.9 4.9l2.1 2.1 M17 17l2.1 2.1 M4.9 19.1 7 17 M17 7l2.1-2.1'],
  ['scifi', 'M12 6a6 6 0 1 0 0 12 6 6 0 0 0 0-12z M2.5 15.5C1 13 6 9.5 12 8s11-1.5 11.5 1 -4.5 6-10.5 7.5S3.5 18 2.5 15.5z'],
  // Paranormal: círculo de ritual, sigilo, vela
  ['paranormal', 'M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20z M12 4l6.5 13H5.5z M12 20 5.5 7h13z'],
  ['paranormal', 'M12 3v18 M5 8l14 8 M19 8 5 16 M12 3l-3 3 M12 3l3 3 M9 21h6'],
  ['paranormal', 'M10 9h4v12h-4z M12 9V6 M12 2c1.5 1.5 1.5 3 0 4-1.5-1-1.5-2.5 0-4z M8 21h8'],
]
  .map(([genero, d]) => ({ caminho: new Path2D(d), cor: CORES[genero] }));

const RAIO = 130;          // até onde o dedo empurra (px)
const FORCA = 1.6;
const MOLA = 0.012;         // volta para o lugar
const ATRITO = 0.9;

export default function FundoRPG() {
  const tela = useRef(null);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return undefined;
    const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let itens = [];
    let largura = 0;
    let altura = 0;
    let quadro = 0;
    const dedo = { x: -9999, y: -9999, ate: 0 };

    function montar() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      largura = window.innerWidth;
      altura = window.innerHeight;
      canvas.width = largura * dpr;
      canvas.height = altura * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      // Uma grade com sorteio dentro de cada casa: espalhados sem amontoar
      const lado = largura < 600 ? 92 : 120;
      itens = [];
      let i = 0;
      for (let y = lado / 2; y < altura + lado / 2; y += lado) {
        for (let x = lado / 2; x < largura + lado / 2; x += lado) {
          const hx = x + (Math.random() - 0.5) * lado * 0.7;
          const hy = y + (Math.random() - 0.5) * lado * 0.7;
          itens.push({
            simbolo: SIMBOLOS[i++ % SIMBOLOS.length],
            hx, hy, x: hx, y: hy, vx: 0, vy: 0,
            tamanho: 20 + Math.random() * 20,
            angulo: (Math.random() - 0.5) * 0.8,
            giro: (Math.random() - 0.5) * 0.004,
            fase: Math.random() * Math.PI * 2,
            alfa: 0.14 + Math.random() * 0.2,
          });
        }
      }
      // A ordem dos símbolos não fica em fileiras: embaralha
      for (let k = itens.length - 1; k > 0; k -= 1) {
        const j = Math.floor(Math.random() * (k + 1));
        [itens[k].simbolo, itens[j].simbolo] = [itens[j].simbolo, itens[k].simbolo];
      }
    }

    function desenhar(t) {
      ctx.clearRect(0, 0, largura, altura);
      const ativo = performance.now() < dedo.ate;
      for (const it of itens) {
        if (!parado) {
          // Flutua em volta do lugar
          const alvoX = it.hx + Math.sin(t / 2600 + it.fase) * 10;
          const alvoY = it.hy + Math.cos(t / 3100 + it.fase) * 12;
          if (ativo) {
            const dx = it.x - dedo.x;
            const dy = it.y - dedo.y;
            const d = Math.hypot(dx, dy) || 1;
            if (d < RAIO) {
              const empurrao = (1 - d / RAIO) * FORCA;
              it.vx += (dx / d) * empurrao * 6;
              it.vy += (dy / d) * empurrao * 6;
              it.giro += (Math.random() - 0.5) * 0.004;
            }
          }
          it.vx = (it.vx + (alvoX - it.x) * MOLA) * ATRITO;
          it.vy = (it.vy + (alvoY - it.y) * MOLA) * ATRITO;
          it.x += it.vx;
          it.y += it.vy;
          it.giro *= 0.995;
          it.angulo += it.giro + Math.sin(t / 4000 + it.fase) * 0.0008;
        }
        // Mais perto do dedo, mais aceso
        const perto = ativo ? Math.max(0, 1 - Math.hypot(it.x - dedo.x, it.y - dedo.y) / (RAIO * 1.6)) : 0;
        ctx.save();
        ctx.translate(it.x, it.y);
        ctx.rotate(it.angulo);
        const escala = it.tamanho / 24;
        ctx.scale(escala, escala);
        ctx.translate(-12, -12);
        ctx.globalAlpha = Math.min(0.75, it.alfa + perto * 0.45);
        ctx.strokeStyle = it.simbolo.cor;
        ctx.lineWidth = 1.4 / escala * 1.2;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.stroke(it.simbolo.caminho);
        ctx.restore();
      }
      if (!parado) quadro = requestAnimationFrame(desenhar);
    }

    // O dedo (ou o mouse) passando: vale por um instante depois do último movimento
    const mover = (x, y) => { dedo.x = x; dedo.y = y; dedo.ate = performance.now() + 220; };
    const noPonteiro = (e) => mover(e.clientX, e.clientY);
    // No celular o toque também rola a página; ouvindo sem bloquear, a página continua rolando
    const noToque = (e) => { const t = e.touches[0]; if (t) mover(t.clientX, t.clientY); };

    montar();
    quadro = requestAnimationFrame(desenhar);
    window.addEventListener('resize', montar);
    window.addEventListener('pointermove', noPonteiro, { passive: true });
    window.addEventListener('pointerdown', noPonteiro, { passive: true });
    window.addEventListener('touchmove', noToque, { passive: true });
    window.addEventListener('touchstart', noToque, { passive: true });
    return () => {
      cancelAnimationFrame(quadro);
      window.removeEventListener('resize', montar);
      window.removeEventListener('pointermove', noPonteiro);
      window.removeEventListener('pointerdown', noPonteiro);
      window.removeEventListener('touchmove', noToque);
      window.removeEventListener('touchstart', noToque);
    };
  }, []);

  return <canvas ref={tela} className={styles.fundo} aria-hidden="true" />;
}
