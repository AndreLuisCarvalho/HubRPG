import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { api, EVENTO_SAIU, guardarToken, lerToken } from '../services/api';
import { carregarPreferencias } from '../services/preferencias';
import { ContextoConta } from './conta';
import Login from './Login';
import MusicaDoMenu from '../components/MusicaDoMenu/MusicaDoMenu';

/**
 * Guarda a conta logada. Sem conta, mostra a tela de login no lugar do site.
 * O token fica no navegador (services/api); ao abrir, confere com o servidor quem é.
 */
export default function ContaProvider({ children }) {
  // undefined = conferindo; null = sem conta
  const [usuario, setUsuario] = useState(() => (lerToken() ? undefined : null));

  useEffect(() => {
    if (usuario !== undefined) return;
    api.eu().then((r) => {
      carregarPreferencias(r.usuario.preferencias);
      setUsuario(r.usuario);
    }).catch(() => {
      guardarToken('');
      setUsuario(null);
    });
  }, [usuario]);

  // O servidor recusou o token no meio do uso: volta para o login
  useEffect(() => {
    const saiu = () => setUsuario(null);
    window.addEventListener(EVENTO_SAIU, saiu);
    return () => window.removeEventListener(EVENTO_SAIU, saiu);
  }, []);

  const entrou = useCallback(({ token, usuario: u }) => {
    guardarToken(token);
    carregarPreferencias(u.preferencias);
    setUsuario(u);
  }, []);

  const valor = useMemo(() => ({
    usuario,
    entrarComGoogle: async (credencial) => entrou(await api.entrarComGoogle(credencial)),
    entrarComCodigo: async (dados) => entrou(await api.entrarComCodigo(dados)),
    // Minha conta mudou (apelido, foto, senha): a tela inteira passa a usar o novo
    atualizarUsuario: (u) => setUsuario(u),
    sair: () => {
      guardarToken('');
      carregarPreferencias({});
      window.google?.accounts?.id?.disableAutoSelect?.();
      setUsuario(null);
    },
  }), [usuario, entrou]);

  const { pathname } = useLocation();

  if (usuario === undefined) return null;
  return (
    <ContextoConta.Provider value={valor}>
      {usuario ? children : <Login />}
      {/* Fora do que troca: a música segue do login para o menu sem recomeçar */}
      <MusicaDoMenu ativa={!usuario || pathname === '/'} />
    </ContextoConta.Provider>
  );
}
