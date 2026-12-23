import { db } from './db.js';

/*
 * Um personagem de "Meus personagens" está em campanha enquanto existir o agente que nasceu dele, do
 * mesmo dono, numa campanha em que a conta ainda é jogadora. Nada é marcado no personagem: apagar o
 * agente ou a campanha, ou sair dela, já o deixa livre de novo.
 * Entra numa consulta em que meus_personagens se chama "p".
 */
export const AGENTE_DO_PERSONAGEM = `FROM fichas f
  JOIN membros m ON m.campanha_id = f.campanha_id AND m.usuario_id = f.dono_id AND m.papel = 'jogador'
  JOIN campanhas c ON c.id = f.campanha_id
  WHERE f.personagem_id = p.id AND f.tipo = 'jogador' AND f.dono_id = p.usuario_id`;

/** Onde está cada personagem da conta: Map id do personagem → { id, nome, cor, endereco, fichaId } */
export async function campanhasDosPersonagens(usuarioId) {
  const linhas = await db.all(
    `SELECT p.id AS personagem, c.id, c.nome, c.cor, c.endereco, f.id AS "fichaId"
     FROM meus_personagens p
     JOIN fichas f ON f.personagem_id = p.id AND f.tipo = 'jogador' AND f.dono_id = p.usuario_id
     JOIN membros m ON m.campanha_id = f.campanha_id AND m.usuario_id = f.dono_id AND m.papel = 'jogador'
     JOIN campanhas c ON c.id = f.campanha_id
     WHERE p.usuario_id = ?`,
    usuarioId,
  );
  return new Map(linhas.map(({ personagem, ...campanha }) => [personagem, campanha]));
}

export const emCampanha = async (personagemId) => Boolean(personagemId && await db.get(
  `SELECT 1 FROM meus_personagens p WHERE p.id = ? AND EXISTS (SELECT 1 ${AGENTE_DO_PERSONAGEM})`, personagemId,
));
