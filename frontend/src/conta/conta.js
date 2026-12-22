import { createContext, useContext } from 'react';

/** A conta logada: { usuario, entrarComGoogle, entrarComCodigo, atualizarUsuario, sair } */
export const ContextoConta = createContext(null);

export const useConta = () => useContext(ContextoConta);
