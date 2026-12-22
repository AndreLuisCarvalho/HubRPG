import { useCallback, useEffect, useState } from 'react';
import { api } from '../../services/api';
import styles from './Central.module.scss';

const mb = (bytes) => (bytes < 1_048_576 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1_048_576).toFixed(bytes < 10_485_760 ? 1 : 0)} MB`);

// O servidor guarda a hora em UTC ("2026-11-25 14:03:00") ou ISO (backup)
function quando(texto) {
  if (!texto) return 'nunca';
  const iso = texto.includes('T') ? texto : `${texto.replace(' ', 'T')}Z`;
  return new Date(iso).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

/** Central da conta dona: erros do site, backup, segurança e armazenamento, tudo num lugar */
export default function Central({ onMudou }) {
  const [dados, setDados] = useState(null);
  const [erro, setErro] = useState('');
  const [aberto, setAberto] = useState(null);   // id do erro com os detalhes à mostra

  const carregar = useCallback(() => api.central().then((d) => { setDados(d); onMudou?.(); }).catch((e) => setErro(e.message)), [onMudou]);
  useEffect(() => { carregar(); }, [carregar]);

  if (!dados) return <p className={styles.vazio}>{erro || 'Carregando…'}</p>;

  const { backup, seguranca: seg, armazenamento: arm } = dados;
  const resolver = (id) => api.resolverErro(id).then(carregar).catch((e) => setErro(e.message));
  const resolverTodos = () => api.resolverTodosErros().then(carregar).catch((e) => setErro(e.message));

  return (
    <div className={styles.central}>
      {erro && <p className="erro">{erro}</p>}

      <section>
        <h3>Erros do site <b data-alerta={dados.erros > 0 || undefined}>{dados.erros}</b></h3>
        {dados.errosLista.length === 0 ? (
          <p className={styles.vazio}>Nenhum erro por resolver.{dados.resolvidos > 0 && ` (${dados.resolvidos} já marcado${dados.resolvidos === 1 ? '' : 's'} como resolvido)`}</p>
        ) : (
          <>
            <ul className={styles.erros}>
              {dados.errosLista.map((e) => (
                <li key={e.id}>
                  <button type="button" className={styles.linhaErro} aria-expanded={aberto === e.id} onClick={() => setAberto(aberto === e.id ? null : e.id)}>
                    <span className={styles.mensagem}>{e.mensagem}</span>
                    <small>{e.vezes}× · {e.contas} conta{e.contas === 1 ? '' : 's'} · última {quando(e.ultimo_em)}</small>
                  </button>
                  {aberto === e.id && (
                    <div className={styles.detalhe}>
                      <p>Tela: <code>{e.pagina || '—'}</code> · primeira vez {quando(e.primeiro_em)}</p>
                      {e.pilha && <pre>{e.pilha}</pre>}
                      <button type="button" className={styles.botao} onClick={() => resolver(e.id)}>Marcar como resolvido</button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
            <button type="button" className={styles.botao} onClick={resolverTodos}>Marcar todos como resolvidos</button>
          </>
        )}
        <small className={styles.nota}>Erros iguais viram uma linha só. Se um resolvido acontecer de novo, ele volta para a lista.</small>
      </section>

      <section>
        <h3>Backup <b data-alerta={backup.atrasado || undefined}>{backup.atrasado ? 'atrasado' : 'em dia'}</b></h3>
        <p>
          {backup.em
            ? `Último backup: ${quando(backup.em)} (${backup.dias === 0 ? 'hoje' : `há ${backup.dias} dia${backup.dias === 1 ? '' : 's'}`}).`
            : 'Nenhum backup registrado ainda.'}
          {' '}Alerta a partir de {dados.diasBackup} dias. Faça o backup na aba Contas.
        </p>
      </section>

      <section>
        <h3>Segurança</h3>
        <ul className={styles.fatos}>
          <li data-alerta={seg.pendentes > 0 || undefined}><b>{seg.pendentes}</b> conta{seg.pendentes === 1 ? '' : 's'} nova{seg.pendentes === 1 ? '' : 's'} esperando aprovação (aba Contas)</li>
          <li data-alerta={seg.pedidos > 0 || undefined}><b>{seg.pedidos}</b> pedido{seg.pedidos === 1 ? '' : 's'} de senha esperando (aba Contas)</li>
          <li data-alerta={seg.travados > 0 || undefined}><b>{seg.travados}</b> login{seg.travados === 1 ? '' : 's'} travado{seg.travados === 1 ? '' : 's'} por senha ou código errado (15 min)</li>
          {seg.codigosTravados > 0 && (
            <li data-alerta><b>{seg.codigosTravados}</b> código{seg.codigosTravados === 1 ? '' : 's'} de acesso travado{seg.codigosTravados === 1 ? '' : 's'} por muitos erros: renove na aba Contas</li>
          )}
          <li><b>{seg.bloqueadas}</b> conta{seg.bloqueadas === 1 ? '' : 's'} bloqueada{seg.bloqueadas === 1 ? '' : 's'}</li>
          {seg.semDono && <li data-alerta>O e-mail do dono (DONO_EMAIL) não está configurado no servidor.</li>}
        </ul>
      </section>

      <section>
        <h3>Armazenamento <b data-alerta={arm.alerta || undefined}>{mb(arm.total)}</b></h3>
        <div className={styles.barra} role="img" aria-label={`${mb(arm.total)} de ${arm.limiteMb} MB`}>
          <span style={{ width: `${Math.min(100, (arm.total / 1_048_576 / arm.limiteMb) * 100)}%` }} data-alerta={arm.alerta || undefined} />
        </div>
        <small className={styles.nota}>Aviso a partir de 80% de {arm.limiteMb} MB (ajustável com LIMITE_BANCO_MB no servidor). As maiores tabelas:</small>
        <ul className={styles.fatos}>
          {arm.maiores.map((t) => <li key={t.nome}><b>{t.nome}</b> {mb(t.bytes)} · {t.linhas} linha{t.linhas === 1 ? '' : 's'}</li>)}
        </ul>
      </section>
    </div>
  );
}
