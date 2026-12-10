import { useEffect, useState } from 'react';
import { api } from '../../../../services/api';
import { TIPOS_RECOMPENSA } from './puzzle';
import styles from './Puzzles.module.scss';

const curto = (t, n = 50) => { const s = String(t ?? '').trim(); return s.length > n ? `${s.slice(0, n - 1)}…` : s; };

/** O que a campanha tem para ligar ao puzzle (arquivos, itens, mapas com pinos, missões com cenas e pistas) */
export function useCatalogoDoPuzzle(campanhaId) {
  const [catalogo, setCatalogo] = useState(null);
  useEffect(() => {
    const efeito = { ativo: true };
    const ou = (pedido) => pedido.catch(() => []);
    Promise.all([ou(api.listarArquivos(campanhaId)), ou(api.listarItens(campanhaId)), ou(api.listarMapas(campanhaId)), ou(api.listarMissoes(campanhaId))])
      .then(([arquivos, itens, mapas, missoes]) => efeito.ativo && setCatalogo({ arquivos, itens, mapas, missoes }));
    return () => { efeito.ativo = false; };
  }, [campanhaId]);
  return catalogo;
}

/** Opções do seletor de cada tipo: [{ grupo?, valor, rotulo }] (valor de pino e pista: "pai:id") */
function opcoesDe(tipo, c) {
  if (tipo === 'arquivo') return c.arquivos.map((a) => ({ valor: String(a.id), rotulo: `${a.titulo}${a.dados.liberado ? '' : ' (rascunho)'}` }));
  if (tipo === 'item') return c.itens.map((i) => ({ valor: String(i.id), rotulo: `${i.nome}${i.dados.dono ? ` (com ${i.dados.dono.nome})` : i.dados.liberado ? '' : ' (no cofre)'}` }));
  if (tipo === 'mapa') return c.mapas.map((m) => ({ valor: String(m.id), rotulo: `${m.nome}${m.dados.oculto ? ' (oculto)' : ''}` }));
  if (tipo === 'pino') {
    return c.mapas.flatMap((m) => (m.dados.pinos ?? []).map((p) => ({
      grupo: m.nome, valor: `${m.id}:${p.id}`, rotulo: `${p.nome || 'Pino sem nome'}${p.oculto ? ' (oculto)' : ''}`,
    })));
  }
  if (tipo === 'pista') {
    return c.missoes.flatMap((m) => (m.dados.pistas ?? []).filter((p) => String(p.texto ?? '').trim()).map((p) => ({
      grupo: m.nome, valor: `${m.id}:${p.id}`, rotulo: curto(p.texto),
    })));
  }
  return [];
}

const valorDe = (r) => (r.tipo === 'pino' ? `${r.mapaId}:${r.id}` : r.tipo === 'pista' ? `${r.missaoId}:${r.id}` : r.id ? String(r.id) : '');

function lerValor(tipo, valor) {
  if (tipo === 'pino' || tipo === 'pista') {
    const [pai, ...resto] = valor.split(':');
    return { [tipo === 'pino' ? 'mapaId' : 'missaoId']: Number(pai), id: resto.join(':') };
  }
  return { id: Number(valor) || null };
}

// Um <select> com grupos (optgroup) quando as opções têm "grupo"
function Seletor({ valor, opcoes, onMudar, rotulo, vazio }) {
  const grupos = [...new Set(opcoes.map((o) => o.grupo).filter(Boolean))];
  return (
    <select className={styles.seletorLigacao} value={valor} onChange={(e) => onMudar(e.target.value)} aria-label={rotulo}>
      <option value="">{vazio}</option>
      {grupos.length
        ? grupos.map((g) => (
          <optgroup key={g} label={g}>
            {opcoes.filter((o) => o.grupo === g).map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
          </optgroup>
        ))
        : opcoes.map((o) => <option key={o.valor} value={o.valor}>{o.rotulo}</option>)}
    </select>
  );
}

/**
 * Recompensas (o que sai na hora em que resolvem, várias) e a cena do Roteiro em que o puzzle aparece.
 */
export default function FormLigacoes({ campanhaId, dados, onMudar, Escolha }) {
  const catalogo = useCatalogoDoPuzzle(campanhaId);
  const recompensas = dados.recompensas ?? [];
  const mudarRecompensa = (i, nova) => onMudar('recompensas', recompensas.map((r, j) => (j === i ? nova : r)));
  const ligacao = dados.ligacao ?? null;

  const cenas = (catalogo?.missoes ?? []).flatMap((m) => (m.dados.cenas ?? []).map((c, n) => ({
    grupo: m.nome, valor: `${m.id}:${c.id}`, rotulo: c.nome || `Cena ${n + 1}`,
  })));

  return (
    <fieldset className={styles.grupo}>
      <legend>Ao resolver, libera</legend>
      {!catalogo && <small className={styles.ajuda}>Carregando o que a campanha tem…</small>}
      {catalogo && (
        <>
          {recompensas.length === 0 && <small className={styles.ajuda}>Nada além do carimbo. Adicione um arquivo, item, mapa, pino ou pista: sai na hora em que resolverem.</small>}
          <ul className={styles.listaRecompensas}>
            {recompensas.map((r, i) => {
              const opcoes = opcoesDe(r.tipo, catalogo);
              return (
                <li key={i}>
                  <select
                    className={styles.seletorLigacao}
                    value={r.tipo}
                    onChange={(e) => mudarRecompensa(i, { tipo: e.target.value, id: null })}
                    aria-label={`Tipo da recompensa ${i + 1}`}
                  >
                    {Object.entries(TIPOS_RECOMPENSA).map(([id, t]) => <option key={id} value={id}>{t.nome}</option>)}
                  </select>
                  <Seletor
                    valor={valorDe(r)}
                    opcoes={opcoes}
                    rotulo={`Qual ${TIPOS_RECOMPENSA[r.tipo]?.nome.toLowerCase()}`}
                    vazio={opcoes.length ? 'Escolha…' : `Nenhum ${TIPOS_RECOMPENSA[r.tipo]?.nome.toLowerCase()} na campanha`}
                    onMudar={(v) => mudarRecompensa(i, { tipo: r.tipo, ...(r.tipo === 'item' && { para: r.para ?? 'grupo' }), ...lerValor(r.tipo, v) })}
                  />
                  <button type="button" className={`${styles.perigo} ${styles.botaoPequeno}`} onClick={() => onMudar('recompensas', recompensas.filter((_, j) => j !== i))} aria-label={`Tirar a recompensa ${i + 1}`}>Tirar</button>
                  {r.tipo === 'item' && (
                    <div className={styles.paraItem}>
                      <Escolha
                        rotulo="O item vai para"
                        valor={r.para ?? 'grupo'}
                        onMudar={(v) => mudarRecompensa(i, { ...r, para: v })}
                        opcoes={[{ id: 'grupo', nome: 'Liberar para o grupo' }, { id: 'quem', nome: 'Agente de quem resolveu' }]}
                      />
                    </div>
                  )}
                  {r.tipo === 'pino' && r.mapaId && catalogo.mapas.find((m) => m.id === r.mapaId)?.dados.oculto && (
                    <small className={styles.ajuda}>Esse mapa está oculto: o pino só aparece quando o mapa for revelado.</small>
                  )}
                </li>
              );
            })}
          </ul>
          <button
            type="button"
            className={styles.secundario}
            style={{ justifySelf: 'start' }}
            onClick={() => onMudar('recompensas', [...recompensas, { tipo: 'arquivo', id: null }])}
          >
            + Recompensa
          </button>

          <div className={styles.campo}>
            <span>Cena do Roteiro (opcional)</span>
            <Seletor
              valor={ligacao ? `${ligacao.missaoId}:${ligacao.cenaId}` : ''}
              opcoes={cenas}
              rotulo="Cena do Roteiro"
              vazio={cenas.length ? 'Nenhuma' : 'Nenhuma cena no Roteiro'}
              onMudar={(v) => {
                if (!v) return onMudar('ligacao', null);
                const [missaoId, ...resto] = v.split(':');
                return onMudar('ligacao', { missaoId: Number(missaoId), cenaId: resto.join(':') });
              }}
            />
            <small className={styles.ajuda}>No modo mesa, a cena mostra o puzzle para abrir e liberar.</small>
          </div>
        </>
      )}
    </fieldset>
  );
}
