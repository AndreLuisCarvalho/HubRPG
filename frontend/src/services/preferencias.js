import { api } from './api';

/*
 * Preferências da CONTA (visão mestre/jogadores, seções recolhidas da ficha, passo dos vitais…):
 * ficam salvas no e-mail, então valem em qualquer aparelho. Também ficam neste navegador, que serve
 * de reserva (e de "migração": o que já estava salvo aqui continua valendo até mudar).
 * As mudanças vão para o servidor juntas, um pouco depois da última (não a cada clique).
 */
let daConta = {};
let pendentes = {};
let relogio = null;

/** A conta entrou (ou trocou): passa a usar as preferências dela */
export function carregarPreferencias(preferencias) {
  daConta = preferencias && typeof preferencias === 'object' ? { ...preferencias } : {};
  pendentes = {};
  clearTimeout(relogio);
}

function doNavegador(chave) {
  try {
    const t = localStorage.getItem(chave);
    return t === null ? undefined : t;
  } catch {
    return undefined;
  }
}

/** O valor salvo (texto), ou "padrao" */
export function lerPreferencia(chave, padrao = null) {
  if (chave in daConta) return daConta[chave];
  return doNavegador(chave) ?? padrao;
}

/** Guarda na conta (e neste navegador). Valor em texto. */
export function gravarPreferencia(chave, valor) {
  const texto = String(valor);
  daConta[chave] = texto;
  try { localStorage.setItem(chave, texto); } catch { /* sem armazenamento: fica só na conta */ }
  pendentes[chave] = texto;
  clearTimeout(relogio);
  relogio = setTimeout(() => {
    const mudancas = pendentes;
    pendentes = {};
    api.salvarPreferencias(mudancas).catch(() => {
      // Falhou (sem internet?): tenta de novo junto com a próxima mudança
      pendentes = { ...mudancas, ...pendentes };
    });
  }, 800);
}
