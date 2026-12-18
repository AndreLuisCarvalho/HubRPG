import { useState } from 'react';
import Contador from '../../../../components/Contador/Contador';
import Seletor from '../../../../components/Seletor/Seletor';
import { reduzirImagem } from '../../../../services/imagem';
import EditorDano from '../../../../sistemas/ordemParanormal/FichaOrdemParanormal/partes/EditorDano/EditorDano';
import { ELEMENTOS } from '../../../../sistemas/ordemParanormal/modelo';
import { TIPOS_DE_ITEM } from '../../../../sistemas/ordemParanormal/itensCampanha';
import { mapasDaSessao } from '../Sessoes/EncerrarMapas';
import CartaItem from './CartaItem';
import styles from './Itens.module.scss';

const ROMANOS = ['0', 'I', 'II', 'III', 'IV'];
const OPCOES_TIPO = Object.entries(TIPOS_DE_ITEM).map(([valor, rotulo]) => ({ valor, rotulo }));
const OPCOES_ELEMENTO = [
  { valor: '', rotulo: 'Nenhum (item comum)' },
  ...Object.entries(ELEMENTOS).map(([valor, e]) => ({ valor, rotulo: e.nome })),
];

/**
 * Criar / editar um item do catálogo. A carta ao lado mostra como fica enquanto você escreve.
 * sessoes: para o "onde foi achado".
 */
export default function FormItem({ inicial, sessoes = [], mapas = [], onSalvar, onCancelar }) {
  const [item, setItem] = useState(() => migrarParaMapa(inicial, sessoes, mapas));
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState('');
  const { dados } = item;
  const paranormal = dados.paranormal ?? {};

  const mudar = (campo, valor) => setItem((i) => ({ ...i, dados: { ...i.dados, [campo]: valor } }));
  const mudarParanormal = (campo, valor) =>
    setItem((i) => ({ ...i, dados: { ...i.dados, paranormal: { ...i.dados.paranormal, [campo]: valor } } }));

  // Dano, Paranormal e "Mais" ficam recolhidos (abrir um fecha o outro): a janela cabe na tela sem rolar
  const [aberta, setAberta] = useState(null);
  const alternar = (id) => setAberta((a) => (a === id ? null : id));
  const sessao = sessoes.find((s) => s.id === dados.sessaoId);
  const resumoDano = [
    (dados.danos ?? []).filter((d) => d.formula).map((d) => `${d.formula}${d.tipo ? ` ${d.tipo}` : ''}`).join(' + '),
    dados.critico, dados.alcance,
  ].filter(Boolean).join(' · ') || 'Não causa dano';
  const resumoParanormal = [
    ELEMENTOS[paranormal.elemento]?.nome, paranormal.amaldicoado && 'amaldiçoado', paranormal.custo && `custo: ${paranormal.custo}`,
  ].filter(Boolean).join(' · ') || 'Item comum';
  const resumoMais = [
    dados.mapaNome || (sessao ? `Sessão ${sessao.numero}` : 'Achado: não registrado'), dados.notaMestre?.trim() && 'com nota do mestre',
  ].filter(Boolean).join(' · ');

  const sessaoDoMapa = (id) => sessoes.find((s) => mapasDaSessao(s).includes(id));
  const opcoesMapa = [
    { valor: '', rotulo: 'Não registrar' },
    ...mapas.map((m) => {
      const s = sessaoDoMapa(m.id);
      return { valor: String(m.id), rotulo: m.nome, detalhe: s ? `Sessão ${s.numero}` : undefined };
    }),
  ];
  function escolherMapa(v) {
    const mapa = mapas.find((m) => String(m.id) === v);
    setItem((i) => ({
      ...i,
      dados: { ...i.dados, mapaId: mapa?.id ?? null, mapaNome: mapa?.nome ?? '', sessaoId: mapa ? (sessaoDoMapa(mapa.id)?.id ?? null) : null },
    }));
  }

  async function escolherImagem(e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      setErro('');
      mudar('imagem', await reduzirImagem(arquivo, 360));
    } catch (falha) {
      setErro(falha.message);
    }
  }

  async function enviar(e) {
    e.preventDefault();
    if (!item.nome.trim()) return setErro('Dê um nome ao item.');
    try {
      setSalvando(true);
      setErro('');
      await onSalvar({ ...item, nome: item.nome.trim(), dados: { ...dados, danos: (dados.danos ?? []).filter((d) => d.formula) } });
    } catch (falha) {
      setErro(falha.message);
      setSalvando(false);
    }
  }

  return (
    <form className={styles.form} onSubmit={enviar}>
      <div className={styles.previa}>
        <CartaItem item={{ ...item, nome: item.nome || 'Nome do item' }} grande />
        <div className={styles.botoesImagem}>
          <label className={styles.secundario}>
            {dados.imagem ? 'Trocar imagem' : 'Escolher imagem'}
            <input type="file" accept="image/*" onChange={escolherImagem} hidden />
          </label>
          {dados.imagem && (
            <button type="button" className={styles.secundario} onClick={() => mudar('imagem', '')}>Tirar</button>
          )}
        </div>
      </div>

      <div className={styles.campos}>
        <label className={styles.campo}>
          <span>Nome</span>
          <input
            value={item.nome}
            onChange={(e) => setItem({ ...item, nome: e.target.value })}
            placeholder="Ex.: Lâmina do ritualista"
            maxLength={60}
            autoFocus
          />
        </label>

        <div className={styles.linha}>
          <div className={styles.campo}>
            <span>Tipo</span>
            <Seletor rotulo="Tipo do item" valor={dados.tipo} opcoes={OPCOES_TIPO} onMudar={(v) => mudar('tipo', v)} />
          </div>
          <div className={styles.campo}>
            <span>Espaços</span>
            <Contador valor={Number(dados.espacos) || 0} onMudar={(v) => mudar('espacos', v)} min={0} max={20} rotulo="Espaços" />
          </div>
        </div>

        <div className={styles.campo}>
          <span>Categoria</span>
          <div className={styles.categorias} role="radiogroup" aria-label="Categoria">
            {ROMANOS.map((r, c) => (
              <button key={r} type="button" role="radio" aria-checked={Number(dados.categoria) === c} onClick={() => mudar('categoria', c)}>
                {r}
              </button>
            ))}
          </div>
        </div>

        <label className={styles.campo}>
          <span>Descrição</span>
          <textarea
            value={dados.descricao}
            onChange={(e) => mudar('descricao', e.target.value)}
            rows={2}
            placeholder="O que o item é e o que ele faz. Aparece na carta."
          />
        </label>

        <Secao id="dano" titulo="Dano" resumo={resumoDano} aberta={aberta} onAlternar={alternar}>
          <EditorDano danos={dados.danos ?? []} onMudar={(danos) => mudar('danos', danos)} />
          <div className={styles.linha}>
            <label className={styles.campo}>
              <span>Crítico</span>
              <input value={dados.critico} onChange={(e) => mudar('critico', e.target.value)} placeholder="19/x3" maxLength={12} />
            </label>
            <label className={styles.campo}>
              <span>Alcance</span>
              <input value={dados.alcance} onChange={(e) => mudar('alcance', e.target.value)} placeholder="Corpo a corpo" maxLength={20} />
            </label>
          </div>
        </Secao>

        <Secao id="paranormal" titulo="Paranormal" resumo={resumoParanormal} aberta={aberta} onAlternar={alternar}>
          <div className={styles.linha}>
            <div className={styles.campo}>
              <span>Elemento</span>
              <Seletor rotulo="Elemento" valor={paranormal.elemento ?? ''} opcoes={OPCOES_ELEMENTO} onMudar={(v) => mudarParanormal('elemento', v)} />
            </div>
            <label className={styles.marcar}>
              <input type="checkbox" checked={Boolean(paranormal.amaldicoado)} onChange={(e) => mudarParanormal('amaldicoado', e.target.checked)} />
              Amaldiçoado
            </label>
          </div>
          <label className={styles.campo}>
            <span>Custo ou efeito colateral</span>
            <input
              value={paranormal.custo ?? ''}
              onChange={(e) => mudarParanormal('custo', e.target.value)}
              placeholder="Ex.: 2 de Sanidade por uso"
              maxLength={80}
            />
          </label>
        </Secao>

        <Secao id="mais" titulo="Mais" resumo={resumoMais} aberta={aberta} onAlternar={alternar}>
          <div className={styles.campo}>
            <span>Onde foi achado</span>
            <Seletor
              rotulo="Mapa em que foi achado"
              valor={dados.mapaId ? String(dados.mapaId) : ''}
              opcoes={opcoesMapa}
              onMudar={escolherMapa}
            />
          </div>
          <label className={styles.campo}>
            <span>Nota do mestre</span>
            <textarea
              value={dados.notaMestre}
              onChange={(e) => mudar('notaMestre', e.target.value)}
              rows={2}
              placeholder="Segredos do item. Fica escondida até você abrir."
            />
          </label>
        </Secao>

        {erro && <p className="erro">{erro}</p>}

        <div className={styles.botoes}>
          <button type="button" className={styles.secundario} onClick={onCancelar}>Cancelar</button>
          <button type="submit" className={styles.primario} disabled={salvando}>{salvando ? 'Salvando…' : 'Salvar item'}</button>
        </div>
      </div>
    </form>
  );
}

/** Item antigo com só a sessão: se ela tem um único mapa, passa a apontar para ele (vale ao salvar) */
function migrarParaMapa(item, sessoes, mapas) {
  const d = item.dados ?? {};
  if (d.mapaId || !d.sessaoId) return item;
  const ids = mapasDaSessao(sessoes.find((s) => s.id === d.sessaoId));
  const mapa = ids.length === 1 ? mapas.find((m) => m.id === ids[0]) : null;
  return mapa ? { ...item, dados: { ...d, mapaId: mapa.id, mapaNome: mapa.nome } } : item;
}

/** Uma parte do formulário que abre e fecha; fechada, mostra o resumo do que já foi preenchido */
function Secao({ id, titulo, resumo, aberta, onAlternar, children }) {
  const estaAberta = aberta === id;
  return (
    <section className={styles.secao} data-aberta={estaAberta || undefined}>
      <button type="button" className={styles.cabecaSecao} onClick={() => onAlternar(id)} aria-expanded={estaAberta}>
        <b>{titulo}</b>
        <small>{resumo}</small>
        <i aria-hidden="true">{estaAberta ? '▴' : '▾'}</i>
      </button>
      {estaAberta && <div className={styles.corpoSecao}>{children}</div>}
    </section>
  );
}
