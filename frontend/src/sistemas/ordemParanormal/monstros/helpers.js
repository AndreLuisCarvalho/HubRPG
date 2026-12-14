// Atalhos para escrever as fichas do catálogo de monstros.

export const atq = (nome, alcance, teste, dano) => ({ nome, alcance, teste, dano });
export const acao = (tipo, nome, texto) => ({ tipo, nome, texto });
export const hab = (nome, texto) => ({ nome, texto });
export const attr = (agi, forca, int, pre, vig) => ({ agi, for: forca, int, pre, vig });

// Ameaças da Realidade (pessoas e animais): sem elemento e sem Presença Perturbadora
export const SEM_PRESENCA = { dt: 0, dano: '', nex: '' };
export const mundano = (dados) => ({
  elemento: '', descritores: [], tipo: 'Pessoa', tamanho: 'medio', presenca: SEM_PRESENCA,
  resistencias: '', vulnerabilidades: '', imunidades: '', pericias: '', habilidades: [], acoes: [], enigma: '',
  ...dados,
});
// Conjuradores (cultistas): rituais à escolha, sem pagar PE até um limite por conjuração
export const conjurador = (rituais, limite, dt) => hab('Conjurador', `Escolha ${rituais}. Conjura esses rituais sem pagar o custo em PE, até ${limite} PE por conjuração, usando a ação de cada ritual. DT para resistir: ${dt}.`);

/* ======================= Sobrevivendo ao Horror (cap. 3, p. 124–165) =======================
   livro: 'sah' mostra "Sobrevivendo ao Horror p. X" na ficha. Regras novas do capítulo:
   Invisibilidade (camuflagem total, +15 em Furtividade contra ouvir, alvos desprevenidos; +2 dados
   em ataques contra quem não está cego) e Recarga (depois de usar, precisa da ação/condição indicada). */
export const sah = (dados) => ({ ...dados, livro: 'sah' });
