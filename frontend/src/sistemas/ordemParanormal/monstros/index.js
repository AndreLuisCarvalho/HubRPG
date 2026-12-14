// Catálogo de ameaças oficiais (cap. 7 do livro). Os números vêm das fichas do livro; as descrições
// e habilidades são resumos com as nossas palavras — o texto completo está na página indicada.
// Ao importar, o monstro vira uma ficha da campanha (editável); este catálogo não muda.
//
// Testes no formato do livro: "3d20+10" = rola 3d20, fica com o maior e soma 10.
// elemento: con | ene | mor | san | med | '' (mundano) · tamanho: minusculo … colossal
//
// Um arquivo por grupo: um lote novo entra no fim do arquivo do seu elemento (ou num arquivo novo, somado
// aqui). A ordem abaixo é a ordem do catálogo.
import { SANGUE } from './sangue.js';
import { MORTE } from './morte.js';
import { CONHECIMENTO } from './conhecimento.js';
import { ENERGIA } from './energia.js';
import { MEDO } from './medo.js';
import { MUNDANOS } from './mundanos.js';
import { SAH_CRIATURAS } from './sah-criaturas.js';
import { SAH_REALIDADE } from './sah-realidade.js';

export const MONSTROS = [
  ...SANGUE,
  ...MORTE,
  ...CONHECIMENTO,
  ...ENERGIA,
  ...MEDO,
  ...MUNDANOS,
  ...SAH_CRIATURAS,
  ...SAH_REALIDADE,
];
