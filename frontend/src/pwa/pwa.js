import { useEffect, useState } from 'react';

/*
 * App instalável, avisos e tela acesa.
 * - registrarApp(): registra o service worker (só no site publicado; no dev ele atrapalha o Vite).
 * - avisar(): notificação do sistema, SÓ quando o app não está à vista (se está, os avisos do próprio
 *   site já aparecem na tela) e só se a pessoa ligou os avisos. Não chega com o app fechado.
 * - useTelaAcesa(): impede a tela de apagar enquanto o componente está em uso.
 */

const CHAVE_AVISOS = 'hubrpg:avisos';

export function registrarApp() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return;
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js').catch(() => {});
  });
}

export const avisosSuportados = () => typeof Notification !== 'undefined' && 'serviceWorker' in navigator;
export const avisosLigados = () => avisosSuportados()
  && Notification.permission === 'granted' && localStorage.getItem(CHAVE_AVISOS) !== 'off';

/** Liga (pede a permissão, a partir de um toque) ou desliga os avisos. Devolve se ficaram ligados. */
export async function alternarAvisos(ligar) {
  if (!ligar) { localStorage.setItem(CHAVE_AVISOS, 'off'); return false; }
  if (!avisosSuportados()) return false;
  const permissao = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (permissao !== 'granted') return false;
  localStorage.removeItem(CHAVE_AVISOS);
  return true;
}

/** Mostra o aviso do sistema (se ligado e o app estiver em segundo plano). url: para onde o toque leva. */
export async function avisar(titulo, corpo, url = '/', tag = undefined) {
  if (!avisosLigados() || document.visibilityState === 'visible') return;
  try {
    const registro = await navigator.serviceWorker.getRegistration();
    const opcoes = { body: corpo, icon: '/icone-192.png', badge: '/icone-192.png', tag, data: { url }, vibrate: [200, 100, 200] };
    if (registro) await registro.showNotification(titulo, opcoes);
    else new Notification(titulo, opcoes);
  } catch { /* o aviso nunca atrapalha o site */ }
}

/** Instalar na tela inicial: o navegador oferece o evento; guardamos para o botão da Minha conta */
let pedidoDeInstalar = null;
const ouvintes = new Set();
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pedidoDeInstalar = e;
    ouvintes.forEach((f) => f());
  });
  window.addEventListener('appinstalled', () => { pedidoDeInstalar = null; ouvintes.forEach((f) => f()); });
}

export const jaInstalado = () => window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;

export function useInstalar() {
  const [, forcar] = useState(0);
  useEffect(() => {
    const f = () => forcar((n) => n + 1);
    ouvintes.add(f);
    return () => ouvintes.delete(f);
  }, []);
  return {
    instalado: jaInstalado(),
    podeInstalar: Boolean(pedidoDeInstalar),
    instalar: async () => {
      if (!pedidoDeInstalar) return;
      pedidoDeInstalar.prompt();
      await pedidoDeInstalar.userChoice.catch(() => {});
      pedidoDeInstalar = null;
      ouvintes.forEach((g) => g());
    },
  };
}

/** Tela acesa enquanto "ativo" (volta a pedir quando a aba volta à vista: o sistema solta ao esconder) */
export function useTelaAcesa(ativo) {
  useEffect(() => {
    if (!ativo || !('wakeLock' in navigator)) return undefined;
    let trava = null;
    let fim = false;
    const pedir = async () => {
      try {
        if (document.visibilityState !== 'visible' || fim) return;
        trava = await navigator.wakeLock.request('screen');
      } catch { /* sem permissão (economia de bateria): segue sem */ }
    };
    pedir();
    document.addEventListener('visibilitychange', pedir);
    return () => {
      fim = true;
      document.removeEventListener('visibilitychange', pedir);
      trava?.release().catch(() => {});
    };
  }, [ativo]);
}
