import Contador from '../../../../components/Contador/Contador';
import { reduzirImagem } from '../../../../services/imagem';
import { cifrar, ehUnidade, limpar, METODOS, montarCifra, sortearChave, unidadesDe } from './cifra';
import { Sigilo, TextoCifrado } from './MesaCifra';
import styles from './Puzzles.module.scss';

/*
 * O formulário guarda a cifra "por letra" (reveladas e imagens): assim trocar o deslocamento ou
 * sortear os símbolos de novo não embaralha o que o mestre escolheu. Ao salvar, vira por pedaço.
 */
export function cifraDoFormulario(dados) {
  const c = dados.tipo === 'cifra' ? dados.cifra : null;
  const metodo = c?.metodo ?? 'cesar';
  const chave = c?.segredo?.chave ?? sortearChave();
  const letraDe = (pedaco) => Object.entries(chave).find(([, s]) => s === pedaco)?.[0];
  const deslocamento = c?.segredo?.deslocamento ?? 3;
  return {
    metodo,
    mensagem: c ? dados.resposta ?? '' : '',
    cifradoLivre: metodo === 'livre' ? (c?.cifrado ?? []).join('') : '',
    deslocamento,
    chave,
    // Letras reveladas (César/Símbolos/Morse) ou pedaço → letra (Livre)
    reveladasLetras: metodo === 'livre' ? [] : Object.values(c?.reveladas ?? {}),
    reveladasLivre: metodo === 'livre' ? (c?.reveladas ?? {}) : {},
    imagensLetra: Object.fromEntries(Object.entries(c?.imagens ?? {}).map(([p, img]) => [letraDe(p), img]).filter(([l]) => l)),
  };
}

/** A cifra pronta para salvar (null + erro quando falta algo) */
export function cifraParaSalvar(cf) {
  if (!limpar(cf.mensagem).replace(/[^A-Z0-9]/g, '')) return { erro: 'Escreva a mensagem (a resposta)' };
  if (cf.metodo === 'livre' && !cf.cifradoLivre.trim()) return { erro: 'Escreva o texto cifrado' };
  const segredo = { deslocamento: cf.deslocamento, chave: cf.chave };
  const pedacoDaLetra = (l) => cifrar(cf.metodo, l, segredo)[0];
  const reveladas = cf.metodo === 'livre'
    ? cf.reveladasLivre
    : Object.fromEntries(cf.reveladasLetras.map((l) => [pedacoDaLetra(l), l]));
  const imagens = Object.fromEntries(Object.entries(cf.imagensLetra).map(([l, img]) => [pedacoDaLetra(l), img]));
  return { cifra: montarCifra({ metodo: cf.metodo, mensagem: cf.mensagem, cifradoLivre: cf.cifradoLivre, segredo, reveladas, imagens }) };
}

/** Os campos da cifra: método, mensagem, segredo, prévia e letras de graça */
export default function FormCifra({ cf, onMudar, Escolha, onErro }) {
  const mudar = (campo, valor) => onMudar({ ...cf, [campo]: valor });
  const previa = cifraParaSalvar(cf).cifra;
  const letrasUsadas = [...new Set([...limpar(cf.mensagem)].filter((c) => c >= 'A' && c <= 'Z'))].sort();

  async function imagemDaLetra(letra, e) {
    const arquivo = e.target.files?.[0];
    e.target.value = '';
    if (!arquivo) return;
    try {
      mudar('imagensLetra', { ...cf.imagensLetra, [letra]: await reduzirImagem(arquivo, 96) });
    } catch {
      onErro('Não foi possível ler essa imagem');
    }
  }

  const alternarRevelada = (l) => mudar('reveladasLetras', cf.reveladasLetras.includes(l)
    ? cf.reveladasLetras.filter((x) => x !== l)
    : [...cf.reveladasLetras, l]);

  return (
    <fieldset className={styles.grupo}>
      <legend>Cifra</legend>
      <div className={styles.campo}>
        <span>Código</span>
        <Escolha
          rotulo="Código"
          valor={cf.metodo}
          onMudar={(v) => mudar('metodo', v)}
          opcoes={Object.entries(METODOS).map(([id, m]) => ({ id, nome: m.nome, titulo: m.descricao }))}
        />
        <small className={styles.ajuda}>{METODOS[cf.metodo].descricao}</small>
      </div>

      <label className={styles.campo}>
        <span>{cf.metodo === 'livre' ? 'Resposta (a mensagem decifrada)' : 'Mensagem (é a resposta; o site cifra)'}</span>
        <textarea rows={2} value={cf.mensagem} onChange={(e) => mudar('mensagem', e.target.value)} placeholder="Ex.: A chave está no porão" />
      </label>

      {cf.metodo === 'livre' && (
        <label className={styles.campo}>
          <span>Texto cifrado (o que os jogadores veem)</span>
          <textarea rows={2} value={cf.cifradoLivre} onChange={(e) => mudar('cifradoLivre', e.target.value)} placeholder="Ex.: Ꮭ ᏟᏂᎪᏙᎬ ᎬᏚᎢᎪ ᏁᎾ ᏢᎾᏒᎪᎾ" />
        </label>
      )}

      {cf.metodo === 'cesar' && (
        <div className={styles.campo}>
          <span>Quantas casas cada letra anda</span>
          <Contador rotulo="Deslocamento" valor={Number(cf.deslocamento) || 1} min={1} max={25} onMudar={(v) => mudar('deslocamento', v)} />
        </div>
      )}

      {cf.metodo === 'simbolos' && letrasUsadas.length > 0 && (
        <div className={styles.campo}>
          <span>Símbolo de cada letra (toque para trocar pela sua imagem)</span>
          <ul className={styles.alfabetoSimbolos}>
            {letrasUsadas.map((l) => (
              <li key={l}>
                <b>{l}</b>
                <label title="Trocar pela sua imagem">
                  {cf.imagensLetra[l]
                    ? <img src={cf.imagensLetra[l]} alt="" width={26} height={26} />
                    : <Sigilo pedaco={cf.chave[l]} />}
                  <input type="file" accept="image/*" onChange={(e) => imagemDaLetra(l, e)} hidden />
                </label>
                {cf.imagensLetra[l] && (
                  <button type="button" onClick={() => { const { [l]: _, ...resto } = cf.imagensLetra; mudar('imagensLetra', resto); }} aria-label={`Voltar ao símbolo do site na letra ${l}`}>×</button>
                )}
              </li>
            ))}
          </ul>
          <button type="button" className={`${styles.secundario} ${styles.botaoPequeno}`} style={{ justifySelf: 'start' }} onClick={() => mudar('chave', sortearChave())}>
            Sortear outros símbolos
          </button>
        </div>
      )}

      {previa && previa.cifrado.length > 0 && (
        <div className={styles.campo}>
          <span>Como os jogadores veem</span>
          <TextoCifrado cifra={previa} tabela={{}} selecionada={null} onSelecionar={() => {}} onAnotar={() => {}} desativado />
        </div>
      )}

      {cf.metodo !== 'livre' && letrasUsadas.length > 0 && (
        <div className={styles.campo}>
          <span>Letras de graça (já aparecem traduzidas)</span>
          <div className={styles.chipsLetras}>
            {letrasUsadas.map((l) => (
              <button key={l} type="button" aria-pressed={cf.reveladasLetras.includes(l)} onClick={() => alternarRevelada(l)}>{l}</button>
            ))}
          </div>
        </div>
      )}

      {cf.metodo === 'livre' && previa && (
        <div className={styles.campo}>
          <span>Letras de graça (escreva a letra de cada pedaço que quer revelar)</span>
          <ul className={styles.tabelaCifra}>
            {unidadesDe(previa).map((u) => (
              <li key={u}>
                <span className={styles.unidadeTabela}>{u}</span>
                <input
                  value={cf.reveladasLivre[u] ?? ''}
                  maxLength={1}
                  onChange={(e) => {
                    const l = e.target.value.slice(-1).toUpperCase();
                    if (l && !/^[A-Z0-9]$/.test(l)) return;
                    const { [u]: _, ...resto } = cf.reveladasLivre;
                    mudar('reveladasLivre', l ? { ...resto, [u]: l } : resto);
                  }}
                  aria-label={`Revelar ${u}`}
                />
              </li>
            ))}
          </ul>
        </div>
      )}
      {cf.metodo !== 'livre' && previa && previa.cifrado.some((p) => !ehUnidade(cf.metodo, p) && /[0-9]/.test(p)) && (
        <small className={styles.ajuda}>Números aparecem como estão (não são cifrados).</small>
      )}
    </fieldset>
  );
}
