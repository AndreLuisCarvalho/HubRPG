import { createContext, useContext } from 'react';

/*
 * "Mostrar para todos" da foto de uma ficha. Fora de uma campanha não há contexto (null)
 * e o botão não aparece. Valor: { mestre, mostrar({ id, nome, imagem }), mostrarPino(mapaId, pinoId) }.
 */
export const VitrineContexto = createContext(null);
export const useVitrine = () => useContext(VitrineContexto);
