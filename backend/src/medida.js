import { AsyncLocalStorage } from 'node:async_hooks';

/*
 * Mede onde o tempo de cada pedido vai e devolve no cabeçalho Server-Timing (aparece na aba Rede →
 * Tempo do navegador). Não muda nada na resposta, só acrescenta números:
 *   total      tudo, do pedido chegar até a resposta sair
 *   espera     esperando o banco ficar pronto (a criação das tabelas, que cada instância nova refaz)
 *   banco      soma do tempo das consultas ao banco
 *   consultas  quantas consultas o pedido fez
 *   fria       aparece só no primeiro pedido de uma instância que acabou de acordar
 */
const armazem = new AsyncLocalStorage();
let instanciaNova = true;

export function medirPedido(req, res, next) {
  const medidas = { inicio: performance.now(), espera: 0, banco: 0, consultas: 0, fria: instanciaNova };
  instanciaNova = false;
  const escreverCabecalho = res.writeHead;
  res.writeHead = function writeHead(...args) {
    if (!res.headersSent) {
      const ms = (n) => n.toFixed(1);
      res.setHeader('Server-Timing', [
        `total;dur=${ms(performance.now() - medidas.inicio)}`,
        `espera;dur=${ms(medidas.espera)}`,
        `banco;dur=${ms(medidas.banco)}`,
        `consultas;desc="${medidas.consultas}"`,
        ...(medidas.fria ? ['fria;desc="instancia nova"'] : []),
      ].join(', '));
      // Sem isto o navegador esconde os números quando o site e a API têm endereços diferentes
      res.setHeader('Timing-Allow-Origin', '*');
    }
    return escreverCabecalho.apply(this, args);
  };
  armazem.run(medidas, next);
}

/** Soma o tempo de uma consulta ao banco no pedido que está rodando */
export async function cronometrarConsulta(consulta) {
  const medidas = armazem.getStore();
  if (!medidas) return consulta();
  const comeco = performance.now();
  try {
    return await consulta();
  } finally {
    medidas.banco += performance.now() - comeco;
    medidas.consultas += 1;
  }
}

/** Soma o tempo esperando o banco ficar pronto */
export async function cronometrarEspera(espera) {
  const medidas = armazem.getStore();
  const comeco = performance.now();
  await espera;
  if (medidas) medidas.espera += performance.now() - comeco;
}
