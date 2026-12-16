/*
 * Efeitos sonoros do combate, sintetizados no navegador (Web Audio): sem arquivos, sem licença.
 * Cada efeito é uma receita curta de osciladores e ruído. O som liga/desliga por aparelho
 * (guardado neste aparelho) e só começa depois do primeiro toque na página, como os navegadores exigem.
 */
const CHAVE = 'hubrpg:som';
const VOLUME = 0.5;

let ctx = null;
let ruidoBuf = null;

export const somLigado = () => {
  try { return localStorage.getItem(CHAVE) !== '0'; } catch { return true; }
};
export const ligarSom = (ligado) => {
  try { localStorage.setItem(CHAVE, ligado ? '1' : '0'); } catch { /* sem armazenamento: vale só nesta tela */ }
};

function contexto() {
  if (!ctx) {
    const Classe = window.AudioContext || window.webkitAudioContext;
    if (!Classe) return null;
    ctx = new Classe();
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
  return ctx;
}

function ruido(c) {
  if (!ruidoBuf) {
    ruidoBuf = c.createBuffer(1, c.sampleRate, c.sampleRate);
    const d = ruidoBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  return ruidoBuf;
}

// Envelope: sobe rápido e cai de forma exponencial
function envelope(c, ganho, t, ataque, duracao, pico) {
  ganho.gain.setValueAtTime(0.0001, t);
  ganho.gain.exponentialRampToValueAtTime(Math.max(pico * VOLUME, 0.0002), t + ataque);
  ganho.gain.exponentialRampToValueAtTime(0.0001, t + duracao);
}

// Tom: oscilador com envelope; "para" desliza a frequência
function tom(c, t, { tipo = 'sine', de, para = de, dur = 0.2, pico = 0.5, ataque = 0.005, filtro = null, atraso = 0 }) {
  const inicio = t + atraso;
  const o = c.createOscillator();
  const g = c.createGain();
  o.type = tipo;
  o.frequency.setValueAtTime(de, inicio);
  if (para !== de) o.frequency.exponentialRampToValueAtTime(para, inicio + dur);
  envelope(c, g, inicio, ataque, dur, pico);
  let saida = o;
  if (filtro) { const f = c.createBiquadFilter(); f.type = filtro.tipo; f.frequency.value = filtro.freq; o.connect(f); saida = f; }
  saida.connect(g).connect(c.destination);
  o.start(inicio);
  o.stop(inicio + dur + 0.05);
}

// Ruído filtrado: "varre" a frequência do filtro de "de" para "para"
function sopro(c, t, { tipo = 'bandpass', de, para = de, q = 1, dur = 0.2, pico = 0.5, ataque = 0.003, atraso = 0 }) {
  const inicio = t + atraso;
  const s = c.createBufferSource();
  s.buffer = ruido(c);
  const f = c.createBiquadFilter();
  f.type = tipo;
  f.Q.value = q;
  f.frequency.setValueAtTime(de, inicio);
  if (para !== de) f.frequency.exponentialRampToValueAtTime(para, inicio + dur);
  const g = c.createGain();
  envelope(c, g, inicio, ataque, dur, pico);
  s.connect(f).connect(g).connect(c.destination);
  s.start(inicio, Math.random() * 0.5);
  s.stop(inicio + dur + 0.05);
}

const EFEITOS = {
  // Soco, pancada: baque grave com um estalo de ruído
  golpe: (c, t) => {
    tom(c, t, { de: 150, para: 45, dur: 0.22, pico: 0.9 });
    sopro(c, t, { tipo: 'lowpass', de: 1400, para: 300, dur: 0.12, pico: 0.6 });
  },
  // Lâmina: chiado agudo que corta e um "ting" metálico
  corte: (c, t) => {
    sopro(c, t, { tipo: 'highpass', de: 2500, para: 7000, dur: 0.16, pico: 0.55 });
    tom(c, t, { tipo: 'triangle', de: 2400, para: 1700, dur: 0.28, pico: 0.22, atraso: 0.03 });
  },
  // Tiro: estouro de ruído largo, baque e eco
  tiro: (c, t) => {
    sopro(c, t, { tipo: 'lowpass', de: 5000, para: 400, dur: 0.28, pico: 0.9 });
    tom(c, t, { de: 110, para: 35, dur: 0.25, pico: 0.8 });
    sopro(c, t, { tipo: 'lowpass', de: 1200, para: 200, dur: 0.5, pico: 0.18, atraso: 0.09 });
  },
  // Errou: o golpe só corta o ar
  erro: (c, t) => {
    sopro(c, t, { de: 500, para: 1800, q: 0.7, dur: 0.28, pico: 0.6, ataque: 0.06 });
  },
  // Crítico: baque forte com brilho
  critico: (c, t) => {
    tom(c, t, { de: 180, para: 40, dur: 0.35, pico: 1 });
    sopro(c, t, { tipo: 'lowpass', de: 3000, para: 200, dur: 0.3, pico: 0.8 });
    [880, 1320, 1760].forEach((f, i) => tom(c, t, { tipo: 'triangle', de: f, dur: 0.5, pico: 0.2, atraso: 0.05 + i * 0.06 }));
  },
  // Ritual: zumbido grave que cresce, com um brilho sobrenatural
  ritual: (c, t) => {
    tom(c, t, { tipo: 'sawtooth', de: 82, dur: 1.5, pico: 0.28, ataque: 0.7, filtro: { tipo: 'lowpass', freq: 500 } });
    tom(c, t, { tipo: 'sawtooth', de: 123, dur: 1.5, pico: 0.2, ataque: 0.8, filtro: { tipo: 'lowpass', freq: 600 } });
    [1480, 1976, 2349].forEach((f, i) => tom(c, t, { de: f, para: f * 1.01, dur: 0.9, pico: 0.07, ataque: 0.3, atraso: 0.5 + i * 0.12 }));
  },
  // Sanidade: dois tons que desafinam e descem
  sanidade: (c, t) => {
    tom(c, t, { tipo: 'triangle', de: 520, para: 260, dur: 1.1, pico: 0.3, ataque: 0.05 });
    tom(c, t, { tipo: 'triangle', de: 551, para: 233, dur: 1.1, pico: 0.3, ataque: 0.05 });
    sopro(c, t, { de: 3000, para: 800, q: 4, dur: 0.9, pico: 0.07 });
  },
  dano: (c, t) => {
    tom(c, t, { de: 120, para: 50, dur: 0.16, pico: 0.55 });
    sopro(c, t, { tipo: 'lowpass', de: 900, para: 200, dur: 0.1, pico: 0.35 });
  },
  cura: (c, t) => {
    [523, 659, 784].forEach((f, i) => tom(c, t, { de: f, dur: 0.55, pico: 0.4, atraso: i * 0.1 }));
  },
  // Queda: o corpo vai ao chão
  queda: (c, t) => {
    tom(c, t, { de: 95, para: 28, dur: 0.6, pico: 1 });
    sopro(c, t, { tipo: 'lowpass', de: 700, para: 120, dur: 0.5, pico: 0.5 });
    sopro(c, t, { tipo: 'lowpass', de: 500, para: 100, dur: 0.25, pico: 0.25, atraso: 0.22 });
  },
  // Sino curto para o começo do turno
  turno: (c, t) => {
    tom(c, t, { de: 660, dur: 0.7, pico: 0.45 });
    tom(c, t, { de: 1320, dur: 0.4, pico: 0.15 });
  },
  // Dados chacoalhando
  dado: (c, t) => {
    for (let i = 0; i < 7; i++) {
      sopro(c, t, { tipo: 'bandpass', de: 1800 + Math.random() * 2200, q: 3, dur: 0.05, pico: 0.5 + Math.random() * 0.3, atraso: i * 0.07 + Math.random() * 0.03 });
    }
  },
  sucesso: (c, t) => {
    [660, 880].forEach((f, i) => tom(c, t, { tipo: 'triangle', de: f, dur: 0.3, pico: 0.4, atraso: i * 0.09 }));
  },
  fracasso: (c, t) => {
    [330, 247].forEach((f, i) => tom(c, t, { tipo: 'triangle', de: f, dur: 0.38, pico: 0.25, atraso: i * 0.12 }));
  },
  alarme: (c, t) => {
    for (let i = 0; i < 4; i++) tom(c, t, { tipo: 'square', de: i % 2 ? 620 : 880, dur: 0.2, pico: 0.22, atraso: i * 0.22, filtro: { tipo: 'lowpass', freq: 2200 } });
  },
  vitoria: (c, t) => {
    [392, 523, 659, 784].forEach((f, i) => tom(c, t, { tipo: 'triangle', de: f, dur: 0.9, pico: 0.4, atraso: i * 0.14 }));
  },
  derrota: (c, t) => {
    [330, 262, 208, 165].forEach((f, i) => tom(c, t, { tipo: 'sawtooth', de: f, dur: 1, pico: 0.3, atraso: i * 0.25, filtro: { tipo: 'lowpass', freq: 700 } }));
  },
};

export const NOMES_DE_EFEITOS = Object.keys(EFEITOS);

/** Toca um efeito (se o som deste aparelho estiver ligado). Nunca lança erro: som é só enfeite. */
export function tocar(nome) {
  if (!somLigado()) return;
  try {
    const c = contexto();
    const receita = EFEITOS[nome];
    if (c && receita) receita(c, c.currentTime + 0.01);
  } catch { /* sem áudio neste navegador */ }
}

/** Qual efeito de ataque combina com a arma (pelo teste e pelo tipo do dano) */
export function somDoAtaque(ataque) {
  if (/pontaria/i.test(ataque?.teste ?? '')) return 'tiro';
  if ((ataque?.danos ?? []).some((d) => /corte|perfura/i.test(d.tipo ?? ''))) return 'corte';
  return 'golpe';
}
