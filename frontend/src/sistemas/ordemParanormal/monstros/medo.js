// Ameaças de Medo (cap. 7 do livro).
import { atq, acao, hab, attr } from './helpers.js';

export const MEDO = [
  /* ======================= Medo ======================= */
  {
    id: 'degolificada', nome: 'Degolificada', pagina: 280, vd: 320,
    elemento: 'med', descritores: ['ene', 'con', 'san', 'mor'], tipo: 'Criatura', tamanho: 'medio',
    descricao: 'Uma das criaturas mais temidas, feita de todos os elementos: figura de pele cinzenta que flutua rente ao chão, com um cabelo preto enorme que se move sozinho e esconde um rosto de boca costurada. Ligada a jovens mortos em rituais. "Se você vir longos cabelos pretos flutuando em sua direção… CORRA."',
    presenca: { dt: 40, dano: '9d6', nex: '95%' },
    sentidos: { percepcao: '4d20+15', iniciativa: '3d20', extra: 'Percepção às cegas' },
    defesa: 45, fortitude: '4d20+20', reflexos: '3d20+15', vontade: '4d20+25',
    pv: 850, resistencias: '', vulnerabilidades: '', imunidades: 'Dano',
    atributos: attr(3, 5, 3, 4, 4), pericias: '', deslocamento: '6m (4q)',
    habilidades: [
      hab('Criatura de Medo', 'Imune a dano até que se resolva o mistério da sua origem.'),
      hab('Metamorfose (Sangue)', 'Se matar um alvo e mantê-lo agarrado até o próximo turno, absorve o corpo e vira a Degolificada Devoradora: forma de Sangue maior e mais agressiva, com uma mordida extra (5d20+35, 10d10+20 de Sangue) e resistência a Sangue 20.'),
      hab('Metamorfose (Morte)', 'Após 3 erros seguidos de ataques contra ela, vira a Degolificada Decrépita: esquelética e retorcida, com Lodo; deslocamento 12m, resistência a Morte 20, e com uma ação de movimento os cabelos de Lodo agarram uma criatura em alcance curto (Reflexos DT 35 evita).'),
      hab('Metamorfose (Energia)', 'Se enlouquecer um alvo, vira a Degolificada Conturbada: espectro de chamas, atravessa paredes, ignora coberturas, seus ataques causam dano de Energia e ganha resistência a Energia 20.'),
      hab('Metamorfose (Conhecimento)', 'Se receber uma resposta errada a seu enigma, vira a Degolificada Gnóstica: no fim de cada turno, o alvo visível mais próximo sofre 4d8 mental e fica atordoado até o fim do próximo turno, vendo uma ilusão ligada ao enigma (Vontade DT 35 reduz à metade e evita).'),
    ],
    ataques: [atq('Pancada', 'Corpo a corpo ×2', '5d20+35', '8d8+20 impacto')],
    acoes: [
      acao('Livre', 'Agarrar e estrangular', 'Ao acertar a pancada num ser Médio ou menor, pode agarrá-lo (teste 5d20+35); o agarrado também fica asfixiado. Segura até dois.'),
      acao('Livre', 'Grito rasgado', 'Uma vez por cena, rompe a costura da boca: todos em alcance médio sofrem 4d10+10 mental e rolam 1d4 (Vontade DT 35 reduz à metade e evita o efeito): 1, surdo dos dois ouvidos para sempre; 2, surdo de um ouvido para sempre; 3, surdo dos dois até o fim da cena; 4, surdo de um até o fim da cena.'),
      acao('Movimento', 'Desfiguramento capilar', 'Os cabelos entram pelos orifícios dos agarrados: 10d6+20 de perfuração (Fortitude DT 35 reduz à metade) e 6d10 mental (Vontade DT 35 reduz à metade).'),
    ],
    enigma: 'É preciso investigar e descobrir a causa da sua morte, para que ela não possa fugir desse confronto. Confrontada com a verdade, perde a imunidade a dano.',
  },
];
