import { createContext, useContext } from 'react';

/** A conta logada: { usuario, entrarComGoogle, entrarComSenha, cadastrar, atualizarUsuario, sair } */
export const ContextoConta = createContext(null);

export const useConta = () => useContext(ContextoConta);
