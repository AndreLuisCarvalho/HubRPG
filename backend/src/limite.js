import { db } from './db.js';

/*
 * Limite de senhas erradas (login e arquivo trancado): depois de 5 seguidas, a chave fica parada
 * por 15 minutos. A contagem mora no banco, porque na Vercel cada pedido pode cair numa instância.
 */
const MAXIMO = 5;
const PAUSA = 15 * 60 * 1000;

export const MUITAS_TENTATIVAS = 'Muitas senhas erradas. Espere 15 minutos e tente de novo.';

/**
 * Conta a tentativa ANTES de conferir a senha (pedidos ao mesmo tempo não passam juntos) e diz
 * se o limite estourou. Quem acerta chama limparTentativas.
 */
export async function passouDoLimite(chave) {
  const agora = Date.now();
  const { erros } = await db.get(
    `INSERT INTO tentativas (chave, erros, ate) VALUES (?, 1, ?)
     ON CONFLICT(chave) DO UPDATE SET
       erros = CASE WHEN ate < ? THEN 1 ELSE erros + 1 END,
       ate = CASE WHEN ate >= ? AND erros >= ? THEN ate ELSE excluded.ate END
     RETURNING erros`,
    chave, agora + PAUSA, agora, agora, MAXIMO,
  );
  return erros > MAXIMO;
}

/** Zera a contagem da chave (e joga fora as que já venceram) */
export const limparTentativas = (chave) => db.run('DELETE FROM tentativas WHERE chave = ? OR ate < ?', chave, Date.now());
