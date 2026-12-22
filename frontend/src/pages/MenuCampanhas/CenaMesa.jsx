import { useEffect, useRef } from 'react';
import styles from './MenuCampanhas.module.scss';

/*
 * "Mesa à noite": o fundo do menu enquanto a pessoa não tem campanha. Uma mesa de madeira no escuro,
 * a vela tremendo, fichas espalhadas, um d20 girando devagar e a poeira na luz. Tudo desenhado num
 * <canvas>, sem imagens. Com "reduzir movimento" ligado no aparelho, fica parada.
 */

// O d20: os 12 vértices de um icosaedro e as 20 faces (os trios que se tocam dois a dois)
const F = (1 + Math.sqrt(5)) / 2;
const VERTICES = [-1, 1].flatMap((a) => [-F, F].flatMap((b) => [[0, a, b], [a, b, 0], [b, 0, a]]));
const toca = (i, j) => Math.abs(Math.hypot(...VERTICES[i].map((v, k) => v - VERTICES[j][k])) - 2) < 0.01;
const FACES = [];
VERTICES.forEach((_, i) => VERTICES.forEach((__, j) => VERTICES.forEach((___, k) => {
  if (i < j && j < k && toca(i, j) && toca(j, k) && toca(i, k)) FACES.push([i, j, k]);
})));

function girar([x, y, z], a, b) {
  const x1 = x * Math.cos(a) + z * Math.sin(a);
  const z1 = z * Math.cos(a) - x * Math.sin(a);
  return [x1, y * Math.cos(b) - z1 * Math.sin(b), y * Math.sin(b) + z1 * Math.cos(b)];
}

function dado(ctx, x, y, raio, tempo) {
  const pontos = VERTICES.map((v) => girar(v, tempo * 0.35, 0.45 + Math.sin(tempo * 0.21) * 0.3));
  const escala = raio / Math.hypot(1, F);
  FACES.forEach((face, numero) => {
    const [p, q, r] = face.map((i) => pontos[i]);
    // O centro da face aponta para fora: z negativo é a parte de trás
    const n = [0, 1, 2].map((k) => (p[k] + q[k] + r[k]) / 3);
    const t = Math.hypot(...n);
    if (n[2] <= 0) return;
    const luz = Math.max(0, (-n[0] * 0.75 - n[1] * 0.35 + n[2] * 0.55) / t);
    ctx.beginPath();
    face.forEach((i, k) => ctx[k ? 'lineTo' : 'moveTo'](x + pontos[i][0] * escala, y + pontos[i][1] * escala));
    ctx.closePath();
    ctx.fillStyle = `rgb(${34 + luz * 92}, ${22 + luz * 52}, ${62 + luz * 112})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(214, 190, 255, ${0.2 + luz * 0.45})`;
    ctx.lineWidth = 1.2;
    ctx.stroke();
    const frente = n[2] / t;
    if (frente > 0.45) {
      ctx.fillStyle = `rgba(245, 228, 190, ${(frente - 0.45) * 1.6})`;
      ctx.font = `700 ${raio * 0.17}px sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(String(numero + 1), x + n[0] * escala, y + n[1] * escala);
    }
  });
}

// Uma folha de ficha deitada na mesa (achatada pela perspectiva)
function papel(ctx, x, y, giro) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(1, 0.42);
  ctx.rotate(giro);
  ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.fillRect(-72, -92, 156, 198);
  ctx.fillStyle = '#8d7a5e';
  ctx.fillRect(-78, -100, 156, 198);
  ctx.strokeStyle = 'rgba(40, 24, 14, 0.55)';
  ctx.lineWidth = 3;
  ctx.strokeRect(-62, -84, 52, 52);
  for (let i = 0; i < 9; i += 1) {
    ctx.beginPath();
    ctx.moveTo(i < 3 ? 4 : -62, -76 + i * 19);
    ctx.lineTo(i % 3 === 2 ? 30 : 60, -76 + i * 19);
    ctx.stroke();
  }
  ctx.restore();
}

function brilho(ctx, x, y, raio, cor) {
  const g = ctx.createRadialGradient(x, y, 0, x, y, raio);
  g.addColorStop(0, cor);
  g.addColorStop(1, 'rgba(0, 0, 0, 0)');
  ctx.fillStyle = g;
  ctx.fillRect(x - raio, y - raio, raio * 2, raio * 2);
}

function vela(ctx, x, base, tremor) {
  const topo = base - 130;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
  ctx.beginPath();
  ctx.ellipse(x + 14, base + 4, 52, 13, 0, 0, Math.PI * 2);
  ctx.fill();
  const cera = ctx.createLinearGradient(x - 26, 0, x + 26, 0);
  cera.addColorStop(0, '#7d6a50');
  cera.addColorStop(0.45, '#d8c6a0');
  cera.addColorStop(1, '#5c4c3a');
  ctx.fillStyle = cera;
  // Sem roundRect: navegadores antigos (o do Nintendo Switch) não têm
  ctx.fillRect(x - 26, topo, 52, 130);
  ctx.beginPath();
  ctx.ellipse(x, base, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#efdcae';
  ctx.beginPath();
  ctx.ellipse(x, topo + 2, 26, 7, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2a1a10';
  ctx.fillRect(x - 1.5, topo - 10, 3, 12);
  // A chama: duas gotas, a ponta balança com o tremor
  [[13, 48, '#ff9a2e'], [6, 27, '#fff1b8']].forEach(([largura, altura, cor]) => {
    const pe = topo - 6;
    const ponta = x + tremor * 7;
    ctx.fillStyle = cor;
    ctx.beginPath();
    ctx.moveTo(ponta, pe - altura * (1 + tremor * 0.12));
    ctx.bezierCurveTo(x + largura, pe - altura * 0.45, x + largura, pe + 4, x, pe + 4);
    ctx.bezierCurveTo(x - largura, pe + 4, x - largura, pe - altura * 0.45, ponta, pe - altura * (1 + tremor * 0.12));
    ctx.fill();
  });
}

// A cena é desenhada num palco de 900 × 700, encaixado no espaço que houver
const POEIRA = Array.from({ length: 60 }, () => ({
  x: Math.random() * 900, y: Math.random() * 560, r: 0.6 + Math.random() * 1.6, v: 4 + Math.random() * 9, f: Math.random() * 6,
}));

export function desenharMesa(ctx, largura, altura, tempo) {
  const k = Math.min(largura / 820, altura / 640);
  const tremor = Math.sin(tempo * 11) * 0.5 + Math.sin(tempo * 17.3) * 0.3 + Math.sin(tempo * 4.1) * 0.2;
  const ox = (largura - 900 * k) / 2;
  const oy = (altura - 700 * k) / 2;
  const mesa = oy + 390 * k;

  ctx.fillStyle = '#07060a';
  ctx.fillRect(0, 0, largura, altura);

  // Tampo de madeira: vai até as bordas, com os veios se abrindo na direção de quem olha
  const madeira = ctx.createLinearGradient(0, mesa, 0, altura);
  madeira.addColorStop(0, '#1c100b');
  madeira.addColorStop(0.35, '#3a2115');
  madeira.addColorStop(1, '#120a07');
  ctx.fillStyle = madeira;
  ctx.fillRect(0, mesa, largura, altura - mesa);
  ctx.strokeStyle = 'rgba(0, 0, 0, 0.45)';
  ctx.lineWidth = 2;
  for (let i = -9; i <= 9; i += 1) {
    ctx.beginPath();
    ctx.moveTo(largura / 2 + i * 105 * k, mesa);
    ctx.lineTo(largura / 2 + i * 250 * k, altura);
    ctx.stroke();
  }

  // A luz da vela na parede e na mesa
  brilho(ctx, ox + 290 * k, oy + 290 * k, (430 + tremor * 16) * k, `rgba(255, 150, 60, ${0.24 + tremor * 0.025})`);

  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(k, k);
  papel(ctx, 430, 510, -0.3);
  papel(ctx, 545, 545, 0.45);
  vela(ctx, 280, 475, tremor);
  brilho(ctx, 280, 315, 75 + tremor * 6, 'rgba(255, 190, 90, 0.55)');

  const flutua = Math.sin(tempo * 0.8) * 7;
  ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
  ctx.beginPath();
  ctx.ellipse(640, 505, 82 - flutua, 17 - flutua / 4, 0, 0, Math.PI * 2);
  ctx.fill();
  brilho(ctx, 620, 400 + flutua, 150, 'rgba(140, 90, 255, 0.18)');
  dado(ctx, 620, 405 + flutua, 92, tempo);

  POEIRA.forEach((p) => {
    const y = (p.y - tempo * p.v + 56000) % 560;
    const x = p.x + Math.sin(tempo * 0.4 + p.f) * 14;
    // Só aparece perto da luz
    const perto = Math.max(0, 1 - Math.hypot(x - 290, y - 290) / 420);
    ctx.fillStyle = `rgba(255, 214, 150, ${perto * 0.55})`;
    ctx.beginPath();
    ctx.arc(x, y, p.r, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();
}

export default function CenaMesa() {
  const tela = useRef(null);

  useEffect(() => {
    const canvas = tela.current;
    const ctx = canvas?.getContext('2d');
    if (!ctx) return undefined;
    const parado = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let quadro = 0;
    let largura = 0;
    let altura = 0;

    const desenhar = (ms = 0) => desenharMesa(ctx, largura, altura, parado ? 2 : ms / 1000);
    const animar = (ms) => { desenhar(ms); quadro = requestAnimationFrame(animar); };
    const medir = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      ({ clientWidth: largura, clientHeight: altura } = canvas);
      canvas.width = largura * dpr;
      canvas.height = altura * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      desenhar(performance.now());
    };
    medir();
    window.addEventListener('resize', medir);
    if (!parado) quadro = requestAnimationFrame(animar);
    return () => { cancelAnimationFrame(quadro); window.removeEventListener('resize', medir); };
  }, []);

  return <canvas ref={tela} className={styles.cenaMesa} aria-hidden="true" />;
}
