import { api } from '../../../../services/api';
import { comOItem, semOItem } from '../../../../sistemas/ordemParanormal/itensCampanha';

/*
 * Entregar um item do catálogo a um agente: tira de quem estava com ele (se alguém), põe na ficha
 * (inventário e, se causa dano, ataque) e marca o dono no catálogo. Usado na aba Itens e no
 * espólio do relatório de combate.
 */

/** Tira o item da ficha de quem está com ele (se a ficha ainda existir) */
export async function tirarDoDono(dono) {
  try {
    const ficha = await api.buscarFicha(dono.fichaId);
    await api.atualizarFicha(ficha.id, { dados: semOItem(ficha.dados, dono) });
  } catch {
    // ficha apagada: nada a tirar
  }
}

/** Devolve o item salvo, já com o novo dono */
export async function entregarItem(item, fichaId) {
  if (item.dados.dono) await tirarDoDono(item.dados.dono);
  const ficha = await api.buscarFicha(fichaId);
  const { mudancas, dono } = comOItem(ficha.dados, item, ficha);
  await api.atualizarFicha(ficha.id, { dados: mudancas });
  return api.atualizarItem(item.id, { ...item, dados: { ...item.dados, dono } });
}
